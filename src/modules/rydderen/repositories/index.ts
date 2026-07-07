import "server-only";

import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { createAdminClient, ensureBucketExists } from "@/lib/supabase-admin";
import { CLEANUP_BUCKET } from "@/src/modules/rydderen/utils";

const admin = () => createAdminClient();
const CLEANUP_SIGNED_URL_TTL_SECONDS = 3600;
const CLEANUP_SIGNED_URL_CACHE_MS = 45 * 60 * 1000;
const cleanupSignedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function isMissingCleanupAccountingSchemaError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message || "";
  return (
    message.includes("cleanup_audit_logs") ||
    message.includes("cleanup_companies") ||
    message.includes("cleanup_people") ||
    message.includes("cleanup_categories") ||
    message.includes("entry_kind") ||
    message.includes("status") ||
    message.includes("quantity") ||
    message.includes("unit_label") ||
    message.includes("start_time") ||
    message.includes("end_time") ||
    message.includes("break_minutes") ||
    message.includes("hours_worked") ||
    message.includes("hourly_rate") ||
    message.includes("person_id") ||
    message.includes("company_id") ||
    message.includes("category_id") ||
    message.includes("documentation_entry_id")
  );
}

function withOptionalTenantScope(where: Record<string, unknown>, tenantId?: string | null) {
  if (tenantId) {
    where.tenantId = tenantId;
  }
  return where;
}

export async function listCleanupProjectsByTenant(params: {
  tenantId?: string | null;
  contextType?: string | null;
  contextId?: string | null;
}) {
  const where: Record<string, unknown> = withOptionalTenantScope({}, params.tenantId);
  if (params.contextType) where.contextType = params.contextType;
  if (params.contextId) where.contextId = params.contextId;

  try {
    return await (prisma as any).cleanupProject.findMany({
      where,
      include: {
        items: { select: { id: true, action: true, value: true } },
        costs: { select: { id: true, amount: true, entryKind: true } },
        links: true,
      },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return await (prisma as any).cleanupProject.findMany({
      where,
      include: {
        items: { select: { id: true, action: true, value: true } },
        costs: { select: { id: true, amount: true } },
        links: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
}

export async function getCleanupProjectByIdForTenant(cleanupProjectId: string, tenantId?: string | null) {
  try {
    return await (prisma as any).cleanupProject.findFirst({
      where: withOptionalTenantScope({ id: cleanupProjectId }, tenantId),
      include: {
        items: { orderBy: { itemNumber: "asc" } },
        costs: {
          include: {
            person: true,
            company: true,
            category: true,
          },
          orderBy: { incurredAt: "desc" },
        },
        links: true,
        auditLogs: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return await (prisma as any).cleanupProject.findFirst({
      where: withOptionalTenantScope({ id: cleanupProjectId }, tenantId),
      include: {
        items: { orderBy: { itemNumber: "asc" } },
        costs: {
          select: {
            id: true,
            tenantId: true,
            cleanupProjectId: true,
            costType: true,
            amount: true,
            description: true,
            incurredAt: true,
            createdBy: true,
            updatedBy: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { incurredAt: "desc" },
        },
        links: true,
      },
    });
  }
}

export async function createCleanupProjectRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupProject.create({ data });
}

export async function updateCleanupProjectRecord(cleanupProjectId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupProject.updateMany({
    where: withOptionalTenantScope({ id: cleanupProjectId }, tenantId),
    data,
  });
}

export async function deleteCleanupProjectRecord(cleanupProjectId: string, tenantId: string | null | undefined) {
  return (prisma as any).cleanupProject.deleteMany({
    where: withOptionalTenantScope({ id: cleanupProjectId }, tenantId),
  });
}

export async function findCleanupProjectBySlug(tenantId: string, slug: string) {
  return (prisma as any).cleanupProject.findFirst({
    where: { tenantId, slug },
    select: { id: true },
  });
}

export async function createCleanupProjectLinkRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupProjectLink.create({ data });
}

export async function listCleanupEvidenceEntriesForTenant(cleanupProjectId: string, tenantId?: string | null) {
  return (prisma as any).cleanupEvidenceEntry.findMany({
    where: withOptionalTenantScope({ cleanupProjectId }, tenantId),
    include: {
      images: {
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: [{ createdAt: "desc" }, { sequence: "desc" }],
  });
}

export async function getCleanupEvidenceEntryByIdForTenant(cleanupProjectId: string, entryId: string, tenantId?: string | null) {
  return (prisma as any).cleanupEvidenceEntry.findFirst({
    where: withOptionalTenantScope({ id: entryId, cleanupProjectId }, tenantId),
    include: {
      images: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });
}

export async function getNextCleanupEvidenceSequence(cleanupProjectId: string, entryType: string) {
  const result = await (prisma as any).cleanupEvidenceEntry.aggregate({
    where: { cleanupProjectId, entryType },
    _max: { sequence: true },
  });
  return (result?._max?.sequence || 0) + 1;
}

export async function createCleanupEvidenceEntryRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupEvidenceEntry.create({ data });
}

export async function updateCleanupEvidenceEntryRecord(entryId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupEvidenceEntry.updateMany({
    where: withOptionalTenantScope({ id: entryId }, tenantId),
    data,
  });
}

export async function createCleanupEvidenceEntryImageRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupEvidenceEntryImage.create({ data });
}

export async function countCleanupEvidenceEntryImages(entryId: string, tenantId?: string | null) {
  return (prisma as any).cleanupEvidenceEntryImage.count({
    where: withOptionalTenantScope({ cleanupEvidenceEntryId: entryId }, tenantId),
  });
}

export async function updateCleanupEvidenceEntryImageRecord(imageId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupEvidenceEntryImage.updateMany({
    where: withOptionalTenantScope({ id: imageId }, tenantId),
    data,
  });
}

export async function findCleanupEvidenceImageByHashForTenant(params: {
  cleanupProjectId: string;
  tenantId: string;
  imageHash: string;
}) {
  return (prisma as any).cleanupEvidenceEntryImage.findFirst({
    where: {
      tenantId: params.tenantId,
      imageHash: params.imageHash,
      cleanupEvidenceEntry: {
        cleanupProjectId: params.cleanupProjectId,
      },
    },
    select: {
      id: true,
      cleanupEvidenceEntryId: true,
    },
  });
}

export async function getCleanupEvidenceMapByProjectIdForTenant(cleanupProjectId: string, tenantId?: string | null) {
  return (prisma as any).cleanupEvidenceMap.findFirst({
    where: withOptionalTenantScope({ cleanupProjectId }, tenantId),
  });
}

export async function upsertCleanupEvidenceMapRecord(params: {
  cleanupProjectId: string;
  tenantId: string;
  create: Record<string, unknown>;
  update: Record<string, unknown>;
}) {
  return (prisma as any).cleanupEvidenceMap.upsert({
    where: {
      cleanupProjectId: params.cleanupProjectId,
    },
    create: params.create,
    update: params.update,
  });
}

export async function listCleanupItemsForTenant(params: {
  tenantId?: string | null;
  cleanupProjectId: string;
  action?: string | null;
}) {
  const where: Record<string, unknown> = withOptionalTenantScope(
    {
      cleanupProjectId: params.cleanupProjectId,
    },
    params.tenantId
  );
  if (params.action) where.action = params.action;

  return (prisma as any).cleanupItem.findMany({
    where,
    include: {
      cleanupProject: {
        select: { id: true, name: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getCleanupItemByIdForTenant(cleanupProjectId: string, itemId: string, tenantId?: string | null) {
  return (prisma as any).cleanupItem.findFirst({
    where: withOptionalTenantScope({ id: itemId, cleanupProjectId }, tenantId),
    include: {
      cleanupProject: {
        select: { id: true, name: true },
      },
    },
  });
}

export async function getNextCleanupItemNumber(cleanupProjectId: string) {
  const result = await (prisma as any).cleanupItem.aggregate({
    where: { cleanupProjectId },
    _max: { itemNumber: true },
  });
  return (result?._max?.itemNumber || 0) + 1;
}

export async function findCleanupItemByImageHashForTenant(params: {
  cleanupProjectId: string;
  tenantId: string;
  imageHash: string;
}) {
  return (prisma as any).cleanupItem.findFirst({
    where: {
      cleanupProjectId: params.cleanupProjectId,
      tenantId: params.tenantId,
      imageHash: params.imageHash,
    },
    select: {
      id: true,
      itemNumber: true,
    },
  });
}

export async function createCleanupItemRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupItem.create({ data });
}

export async function updateCleanupItemRecord(cleanupProjectId: string, itemId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  await (prisma as any).cleanupItem.updateMany({
    where: withOptionalTenantScope({ id: itemId, cleanupProjectId }, tenantId),
    data,
  });

  return getCleanupItemByIdForTenant(cleanupProjectId, itemId, tenantId);
}

export async function listCleanupCostsForTenant(cleanupProjectId: string, tenantId?: string | null) {
  try {
    return await (prisma as any).cleanupProjectCost.findMany({
      where: withOptionalTenantScope({ cleanupProjectId }, tenantId),
      include: {
        person: true,
        company: true,
        category: true,
      },
      orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return await (prisma as any).cleanupProjectCost.findMany({
      where: withOptionalTenantScope({ cleanupProjectId }, tenantId),
      select: {
        id: true,
        tenantId: true,
        cleanupProjectId: true,
        costType: true,
        amount: true,
        description: true,
        incurredAt: true,
        createdBy: true,
        updatedBy: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
    });
  }
}

export async function createCleanupCostRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupProjectCost.create({ data });
}

export async function updateCleanupCostRecord(costId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupProjectCost.updateMany({
    where: withOptionalTenantScope({ id: costId }, tenantId),
    data,
  });
}

export async function getCleanupCostByIdForTenant(costId: string, tenantId?: string | null) {
  try {
    return await (prisma as any).cleanupProjectCost.findFirst({
      where: withOptionalTenantScope({ id: costId }, tenantId),
      include: {
        person: true,
        company: true,
        category: true,
      },
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return await (prisma as any).cleanupProjectCost.findFirst({
      where: withOptionalTenantScope({ id: costId }, tenantId),
      select: {
        id: true,
        tenantId: true,
        cleanupProjectId: true,
        costType: true,
        amount: true,
        description: true,
        incurredAt: true,
        createdBy: true,
        updatedBy: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}

export async function listCleanupContextOptionsFromDb() {
  const [properties, projects] = await Promise.all([
    prisma.property.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, address: true },
      take: 200,
    }),
    prisma.project.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, description: true },
      take: 200,
    }),
  ]);

  return { properties, projects };
}

export async function listCleanupCompaniesForTenant(tenantId?: string | null) {
  return (prisma as any).cleanupCompany.findMany({
    where: withOptionalTenantScope({}, tenantId),
    orderBy: [{ isSupplier: "desc" }, { name: "asc" }],
  });
}

export async function getCleanupCompanyByIdForTenant(companyId: string, tenantId?: string | null) {
  return (prisma as any).cleanupCompany.findFirst({
    where: withOptionalTenantScope({ id: companyId }, tenantId),
  });
}

export async function createCleanupCompanyRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupCompany.create({ data });
}

export async function updateCleanupCompanyRecord(companyId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupCompany.updateMany({
    where: withOptionalTenantScope({ id: companyId }, tenantId),
    data,
  });
}

export async function listCleanupPeopleForTenant(tenantId?: string | null) {
  return (prisma as any).cleanupPersonRegistry.findMany({
    where: withOptionalTenantScope({}, tenantId),
    include: {
      company: true,
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
}

export async function getCleanupPersonByIdForTenant(personId: string, tenantId?: string | null) {
  return (prisma as any).cleanupPersonRegistry.findFirst({
    where: withOptionalTenantScope({ id: personId }, tenantId),
    include: {
      company: true,
    },
  });
}

export async function createCleanupPersonRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupPersonRegistry.create({ data });
}

export async function updateCleanupPersonRecord(personId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupPersonRegistry.updateMany({
    where: withOptionalTenantScope({ id: personId }, tenantId),
    data,
  });
}

export async function listCleanupCategoriesForTenant(params: {
  tenantId?: string | null;
  scope?: string | null;
  includeHidden?: boolean;
}) {
  const where: Record<string, unknown> = withOptionalTenantScope({}, params.tenantId);
  if (params.scope) {
    where.scope = params.scope;
  }
  if (!params.includeHidden) {
    where.isHidden = false;
  }
  return (prisma as any).cleanupCategory.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export async function getCleanupCategoryByIdForTenant(categoryId: string, tenantId?: string | null) {
  return (prisma as any).cleanupCategory.findFirst({
    where: withOptionalTenantScope({ id: categoryId }, tenantId),
  });
}

export async function createCleanupCategoryRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupCategory.create({ data });
}

export async function createCleanupCategoryRecords(data: Array<Record<string, unknown>>) {
  return (prisma as any).cleanupCategory.createMany({
    data,
    skipDuplicates: true,
  });
}

export async function updateCleanupCategoryRecord(categoryId: string, tenantId: string | null | undefined, data: Record<string, unknown>) {
  return (prisma as any).cleanupCategory.updateMany({
    where: withOptionalTenantScope({ id: categoryId }, tenantId),
    data,
  });
}

export async function createCleanupAuditLogRecord(data: Record<string, unknown>) {
  return (prisma as any).cleanupAuditLog.create({ data });
}

export async function listCleanupAuditLogsForTenant(cleanupProjectId: string, tenantId?: string | null) {
  return (prisma as any).cleanupAuditLog.findMany({
    where: withOptionalTenantScope({ cleanupProjectId }, tenantId),
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function resolveCleanupContextReference(contextType: string | null | undefined, contextId: string | null | undefined) {
  if (!contextType || !contextId) return null;

  if (contextType === "property") {
    const property = await prisma.property.findUnique({
      where: { id: contextId },
      select: { id: true, name: true, address: true },
    });
    if (!property) return null;
    return { type: "property", id: property.id, label: property.name, description: property.address };
  }

  if (contextType === "project") {
    const project = await prisma.project.findUnique({
      where: { id: contextId },
      select: { id: true, title: true, description: true },
    });
    if (!project) return null;
    return { type: "project", id: project.id, label: project.title, description: project.description };
  }

  if (contextType === "case") {
    return { type: "case", id: contextId, label: `Sak ${contextId.slice(0, 8)}`, description: "Manuell saksreferanse" };
  }

  return null;
}

function resolveFileExtension(contentType: string) {
  if (contentType === "image/png") return "png";
  if (contentType === "image/webp") return "webp";
  return "jpg";
}

export async function ensureCleanupStorageBucket() {
  await ensureBucketExists(CLEANUP_BUCKET, {
    public: false,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  });
}

export async function uploadCleanupItemImages(params: {
  cleanupProjectId: string;
  itemId: string;
  fileBuffer: Buffer;
  contentType: string;
}) {
  await ensureCleanupStorageBucket();

  const ext = resolveFileExtension(params.contentType);
  const originalPath = `cleanup-projects/${params.cleanupProjectId}/items/${params.itemId}/original.${ext}`;
  const thumbPath = `cleanup-projects/${params.cleanupProjectId}/items/${params.itemId}/thumb.jpg`;

  const thumbBuffer = await sharp(params.fileBuffer)
    .rotate()
    .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  const { error: originalError } = await admin().storage.from(CLEANUP_BUCKET).upload(originalPath, params.fileBuffer, {
    contentType: params.contentType,
    upsert: true,
  });
  if (originalError) throw new Error(originalError.message);

  const { error: thumbError } = await admin().storage.from(CLEANUP_BUCKET).upload(thumbPath, thumbBuffer, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (thumbError) throw new Error(thumbError.message);

  return { originalPath, thumbPath };
}

export async function uploadCleanupEvidenceImage(params: {
  cleanupProjectId: string;
  entryId: string;
  imageId: string;
  fileBuffer: Buffer;
  contentType: string;
}) {
  await ensureCleanupStorageBucket();

  const ext = resolveFileExtension(params.contentType);
  const originalPath = `cleanup-projects/${params.cleanupProjectId}/documentation/${params.entryId}/${params.imageId}/original.${ext}`;
  const thumbPath = `cleanup-projects/${params.cleanupProjectId}/documentation/${params.entryId}/${params.imageId}/thumb.jpg`;

  const thumbBufferPromise = sharp(params.fileBuffer)
    .rotate()
    .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();
  const originalUploadPromise = admin().storage.from(CLEANUP_BUCKET).upload(originalPath, params.fileBuffer, {
    contentType: params.contentType,
    upsert: true,
  });

  const [thumbBuffer, { error: originalError }] = await Promise.all([thumbBufferPromise, originalUploadPromise]);
  if (originalError) throw new Error(originalError.message);

  const { error: thumbError } = await admin().storage.from(CLEANUP_BUCKET).upload(thumbPath, thumbBuffer, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (thumbError) throw new Error(thumbError.message);

  return { originalPath, thumbPath };
}

export async function uploadCleanupImageDataUrl(params: {
  cleanupProjectId: string;
  itemId: string;
  dataUrl: string;
}) {
  const match = params.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Ugyldig bildeformat for import");
  }

  const [, contentType, base64Data] = match;
  return uploadCleanupItemImages({
    cleanupProjectId: params.cleanupProjectId,
    itemId: params.itemId,
    fileBuffer: Buffer.from(base64Data, "base64"),
    contentType,
  });
}

export async function createCleanupSignedUrl(path: string | null | undefined) {
  if (!path) return null;
  const cached = cleanupSignedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const { data, error } = await admin().storage.from(CLEANUP_BUCKET).createSignedUrl(path, CLEANUP_SIGNED_URL_TTL_SECONDS);
  if (error) return null;
  const signedUrl = data?.signedUrl || null;
  if (signedUrl) {
    cleanupSignedUrlCache.set(path, {
      url: signedUrl,
      expiresAt: Date.now() + CLEANUP_SIGNED_URL_CACHE_MS,
    });
  }
  return signedUrl;
}
