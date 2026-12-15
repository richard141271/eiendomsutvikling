"use server";

import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase-server";
import { RoomType } from "@prisma/client";
import { revalidatePath } from "next/cache";

async function requireUser() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function saveRoomData(
  unitId: string,
  roomName: string,
  images: string[],
  description: string
) {
  try {
    await requireUser();
    // Find or create the room
    // Note: In a real app we might want to be more specific than just name matching
    // but for this wizard flow, name matching per unit is sufficient
    
    // Determine room type based on name
    let type: RoomType = "OTHER";
    const lowerName = roomName.toLowerCase();
    if (lowerName.includes("stue")) type = "LIVING_ROOM";
    else if (lowerName.includes("kjøkken")) type = "KITCHEN";
    else if (lowerName.includes("bad")) type = "BATHROOM";
    else if (lowerName.includes("soverom")) type = "BEDROOM";
    else if (lowerName.includes("gang") || lowerName.includes("entré")) type = "HALLWAY";
    
    // Find existing room by name and unitId to avoid duplicates
    // Since there is no unique constraint on (unitId, name), we can't use upsert directly
    const existingRoom = await prisma.room.findFirst({
      where: {
        unitId,
        name: roomName
      }
    });

    let roomId;

    if (existingRoom) {
      const updated = await prisma.room.update({
        where: { id: existingRoom.id },
        data: {
          description,
          type
        }
      });
      roomId = updated.id;
    } else {
      const created = await prisma.room.create({
        data: {
          unitId,
          name: roomName,
          type,
          description
        }
      });
      roomId = created.id;
    }

    // Handle images
    // First, remove existing images for this room to sync with the wizard state
    await prisma.roomImage.deleteMany({
      where: { roomId }
    });

    if (images.length > 0) {
      await prisma.roomImage.createMany({
        data: images.map(url => ({
          roomId,
          url
        }))
      });
    }

    revalidatePath(`/dashboard/units/${unitId}`);
    return { success: true, roomId };
  } catch (error) {
    console.error("Error saving room data:", error);
    return { success: false, error: "Failed to save room data" };
  }
}

import { generateShowcasePDF } from "@/lib/showcase-pdf-generator";
import { createAdminClient, ensureBucketExists } from "@/lib/supabase-admin";

async function getSignedImageUrl(
  adminSupabase: ReturnType<typeof createAdminClient>,
  originalUrl: string
): Promise<string> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) return originalUrl;

    const publicPrefix = `${supabaseUrl}/storage/v1/object/public/`;
    const genericPrefix = `${supabaseUrl}/storage/v1/object/`;

    let rest: string | null = null;

    if (originalUrl.startsWith(publicPrefix)) {
      rest = originalUrl.substring(publicPrefix.length);
    } else if (originalUrl.startsWith(genericPrefix)) {
      rest = originalUrl.substring(genericPrefix.length);
    } else {
      return originalUrl;
    }

    const pathPart = rest.split("?")[0];
    const [bucketName, ...objectParts] = pathPart.split("/");
    const objectPath = objectParts.join("/");

    if (!bucketName || !objectPath) {
      return originalUrl;
    }

    const { data, error } = await adminSupabase.storage
      .from(bucketName)
      .createSignedUrl(objectPath, 60 * 60);

    if (error || !data?.signedUrl) {
      console.error("Failed to create signed URL for showcase image", { error, bucketName, objectPath });
      return originalUrl;
    }

    return data.signedUrl;
  } catch (error) {
    console.error("Error while creating signed URL for showcase image", error);
    return originalUrl;
  }
}

export async function generateShowcaseReport(
  unitId: string, 
  type: string,
  details: Record<string, string> = {}
) {
  try {
    await requireUser();
    const unit = await prisma.unit.findUnique({
      where: { id: unitId },
      include: {
        property: true,
        roomDetails: {
          include: {
            images: true
          },
          orderBy: {
             // Order by name or something deterministic if possible
             // For now just insertion order or createdAt
             createdAt: 'asc'
          }
        }
      }
    });

    if (!unit) throw new Error("Unit not found");

    const adminSupabase = createAdminClient();

    const roomsWithSignedUrls = await Promise.all(
      unit.roomDetails.map(async (room) => {
        const signedImages = await Promise.all(
          room.images.map(async (img) => await getSignedImageUrl(adminSupabase, img.url))
        );

        return {
          name: room.name,
          description: room.description || undefined,
          images: signedImages,
        };
      })
    );

    const totalImages = roomsWithSignedUrls.reduce(
      (sum, room) => sum + room.images.length,
      0
    );

    // Map to ShowcaseData
    const data = {
      type,
      address: `${unit.property.address}, ${unit.name}`,
      unitName: unit.name,
      size: unit.sizeSqm,
      details,
      rooms: roomsWithSignedUrls,
    };

    // Generate PDF
    console.log("Generating PDF for type:", type);
    console.log("Showcase PDF images count:", totalImages);
    const { pdfBuffer, fileName } = await generateShowcasePDF(data);
    console.log("PDF generated successfully, size:", pdfBuffer.length);

    // Upload to Supabase using Admin Client (preferred)
    console.log("Uploading to Supabase (Admin)...");
    let publicUrl: string | null = null;
    try {
      // Ensure bucket exists
      try {
          await ensureBucketExists('reports');
      } catch (bucketError) {
          console.warn("Could not ensure bucket exists (likely missing Service Role Key), proceeding with upload attempt:", bucketError);
      }
  
      const adminSupabase = createAdminClient();
      const { data: uploadData, error: uploadError } = await adminSupabase.storage
        .from('reports') 
        .upload(`reports/${fileName}`, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true
        });
  
      if (uploadError) {
          console.error("Upload error details (admin):", JSON.stringify(uploadError));
          throw new Error(`Upload failed (admin): ${uploadError.message}`);
      }
      console.log("Upload successful (admin):", uploadData);
  
      const { data: { publicUrl: adminUrl } } = adminSupabase.storage
        .from('reports')
        .getPublicUrl(`reports/${fileName}`);
      publicUrl = adminUrl;
    } catch (adminErr) {
      console.warn("Admin upload failed, attempting user client fallback:", adminErr);
      // Fallback to regular client (works if bucket policy allows)
      const { createClient } = await import("@/lib/supabase-server");
      const userSupabase = createClient();
      const { data: uploadData, error: uploadError } = await userSupabase.storage
        .from('reports') 
        .upload(`reports/${fileName}`, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true
        });
      if (uploadError) {
        console.error("Upload error details (user):", JSON.stringify(uploadError));
        throw new Error(`Upload failed (user): ${uploadError.message}`);
      }
      const { data: { publicUrl: userUrl } } = userSupabase.storage
        .from('reports')
        .getPublicUrl(`reports/${fileName}`);
      publicUrl = userUrl;
    }

    console.log("Public URL:", publicUrl);
    return { success: true, url: publicUrl! };

  } catch (error) {
    console.error("Error generating report:", error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Failed to generate report" 
    };
  }
}
