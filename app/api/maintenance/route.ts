import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({ where: { authId: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { title, description, unitId, tenantId } = body;

    if (!title || !description || !unitId) {
      return NextResponse.json(
        { error: "Mangler påkrevde felt" },
        { status: 400 }
      );
    }

    const unit = await prisma.unit.findUnique({
      where: { id: unitId },
      include: { property: true },
    });

    if (!unit) {
      return NextResponse.json({ error: "Enhet ikke funnet" }, { status: 404 });
    }

    const isOwner = unit.property.ownerId === dbUser.id;
    const isAdmin = dbUser.role === "ADMIN";

    // Leietaker kan kun melde sak på seg selv; utleier/admin må oppgi gyldig leietaker.
    let resolvedTenantId: string;

    if (dbUser.role === "TENANT") {
      resolvedTenantId = dbUser.id;
    } else if (isOwner || isAdmin) {
      if (!tenantId) {
        return NextResponse.json(
          { error: "Mangler leietaker" },
          { status: 400 }
        );
      }
      resolvedTenantId = tenantId;
    } else {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const maintenanceRequest = await prisma.maintenanceRequest.create({
      data: {
        title,
        description,
        unitId,
        tenantId: resolvedTenantId,
        status: "REPORTED",
      },
    });

    return NextResponse.json(maintenanceRequest);
  } catch (error) {
    console.error("Create maintenance error:", error);
    return NextResponse.json(
      { error: "Intern serverfeil" },
      { status: 500 }
    );
  }
}
