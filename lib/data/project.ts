
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase-server";

// Safe data fetching functions for Server Components
// NOT Server Actions (no "use server") - direct DB access

// --- Prosjekt-tilgang (eierskap) ---
// ownerId != null -> kun eieren (+ ADMIN) har tilgang.
// ownerId == null -> "eldre" prosjekt; kun OWNER-rollen (+ ADMIN) har tilgang.

export type ProjectAccessUser = { id: string; role: string };

export function canAccessProject(
  project: { ownerId?: string | null } | null | undefined,
  user: ProjectAccessUser | null | undefined
): boolean {
  if (!project || !user) return false;
  if (user.role === "ADMIN") return true;
  if (project.ownerId === user.id) return true;
  if (project.ownerId == null && user.role === "OWNER") return true;
  return false;
}

export function projectAccessWhere(user: ProjectAccessUser): Record<string, unknown> {
  if (user.role === "ADMIN") return {};
  if (user.role === "OWNER") {
    return { OR: [{ ownerId: user.id }, { ownerId: null }] };
  }
  return { ownerId: user.id };
}

export async function getCurrentDbUser(): Promise<ProjectAccessUser | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  return prisma.user.findUnique({
    where: { authId: user.id },
    select: { id: true, role: true },
  });
}

// Kaster hvis innlogget bruker ikke har tilgang til prosjektet.
export async function assertProjectAccess(projectId: string): Promise<ProjectAccessUser> {
  const user = await getCurrentDbUser();
  if (!user) throw new Error("Unauthorized");
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (!canAccessProject(project, user)) throw new Error("Forbidden");
  return user;
}


async function enrichEvidenceWithUrls(evidenceItems: any[]) {
  const supabase = createClient();
  const bucketName = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "project-assets";
  
  return await Promise.all(evidenceItems.map(async (item) => {
    if (item.file?.storagePath) {
      // If storagePath is already a full URL, use it directly
      if (item.file.storagePath.startsWith("http") || item.file.storagePath.startsWith("blob:")) {
        item.file.url = item.file.storagePath;
        return item;
      }

      try {
        const { data } = await supabase.storage
          .from(bucketName)
          .createSignedUrl(item.file.storagePath, 3600); // 1 hour expiry
          
        if (data?.signedUrl) {
          // Add url to the file object (runtime addition)
          item.file.url = data.signedUrl;
        }
      } catch (error) {
        console.error("Error creating signed URL:", error);
      }
    }
    return item;
  }));
}

export async function getProject(id: string) {
  const user = await getCurrentDbUser();
  if (!user) return null;

  const project = await (prisma as any).project.findUnique({
    where: { id },
    include: {
      property: true,
      unit: true,
      entries: { orderBy: { createdAt: "desc" } },
      tasks: { orderBy: { createdAt: "asc" } },
      reports: { orderBy: { createdAt: "desc" } },
      evidenceItems: {
        where: { deletedAt: null },
        select: {
           id: true,
           evidenceNumber: true,
           originalEntryId: true,
           title: true,
           description: true,
           legalDate: true,
           originalDate: true,
           createdAt: true,
           sourceType: true,
           reliabilityLevel: true,
           file: {
               select: {
                 storagePath: true,
                 fileType: true,
                 originalName: true,
                 extractedText: true
               }
             },
           missingLink: true,
           missingLinkNote: true,
           missingLinkResolved: true,
           linkedEvidenceId: true,
           relatedEventId: true,
           category: true,
           legalPriority: true
        }
      },
    },
  });

  if (!project) return null;
  if (!canAccessProject(project, user)) return null;

  // Enrich with signed URLs
  if (project.evidenceItems && project.evidenceItems.length > 0) {
    project.evidenceItems = await enrichEvidenceWithUrls(project.evidenceItems);
  }

  // Fetch report instances manually to avoid type issues or if they are not included in the main query correctly
  // (Though they are included above as 'reports', sometimes 'reportInstances' is the relation name depending on schema)
  // Checking schema.prisma would be good, but assuming the action logic was correct:
  // The action had 'reports' in include, but then fetched 'reportInstances' separately.
  // Likely 'reports' is the relation to ProjectReport (legacy) and 'reportInstances' is the new one.
  
  const reportInstances = await (prisma as any).reportInstance.findMany({
    where: { projectId: id },
    orderBy: { createdAt: "desc" },
  });

  return { ...project, reportInstances };
}

export async function getProjectWithEvidence(projectId: string) {
  const user = await getCurrentDbUser();
  if (!user) return null;

  const project = await (prisma as any).project.findUnique({
    where: { id: projectId },
    include: {
      evidenceItems: {
        where: { deletedAt: null },
        orderBy: [
            { legalPriority: 'asc' }, 
            { evidenceNumber: 'asc' }
        ],
        include: {
            file: true
        }
      } as any, // Cast to avoid strict type checks on include
      legalReportDraft: true,
      damageReportDraft: true,
      sequence: true,
      events: {
        orderBy: { date: "asc" },
        include: {
          evidenceItems: {
            include: {
              evidence: {
                include: {
                  file: true
                }
              }
            }
          },
          witnessObservations: {
            include: {
              person: true
            }
          }
        }
      } as any,
      reportInstances: {
        orderBy: { versionNumber: 'desc' },
        include: { snapshots: true }
      } as any
    }
  });

  if (!project) return null;
  if (!canAccessProject(project, user)) return null;

  // Enrich with signed URLs
  if (project.evidenceItems && project.evidenceItems.length > 0) {
    project.evidenceItems = await enrichEvidenceWithUrls(project.evidenceItems);
  }

  return project;
}
