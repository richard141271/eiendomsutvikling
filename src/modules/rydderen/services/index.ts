import "server-only";

import { createClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  createCleanupAuditLogRecord,
  createCleanupCategoryRecord,
  createCleanupCategoryRecords,
  createCleanupCompanyRecord,
  createCleanupCostRecord,
  createCleanupEvidenceEntryImageRecord,
  createCleanupEvidenceEntryRecord,
  createCleanupItemRecord,
  createCleanupPersonRecord,
  createCleanupProjectLinkRecord,
  createCleanupProjectRecord,
  countCleanupEvidenceEntryImages,
  createCleanupSignedUrl,
  deleteCleanupProjectRecord,
  getCleanupCategoryByIdForTenant,
  getCleanupCompanyByIdForTenant,
  ensureCleanupStorageBucket,
  getCleanupCostByIdForTenant,
  findCleanupEvidenceImageByHashForTenant,
  findCleanupProjectBySlug,
  findCleanupItemByImageHashForTenant,
  getCleanupEvidenceEntryByIdForTenant,
  getCleanupEvidenceMapByProjectIdForTenant,
  getCleanupItemByIdForTenant,
  getNextCleanupEvidenceSequence,
  getCleanupPersonByIdForTenant,
  getCleanupProjectByIdForTenant,
  getNextCleanupItemNumber,
  listCleanupAuditLogsForTenant,
  listCleanupCategoriesForTenant,
  listCleanupCompaniesForTenant,
  listCleanupContextOptionsFromDb,
  listCleanupCostsForTenant,
  listCleanupEvidenceEntriesForTenant,
  listCleanupItemsForTenant,
  listCleanupPeopleForTenant,
  listCleanupProjectsByTenant,
  resolveCleanupContextReference,
  upsertCleanupEvidenceMapRecord,
  updateCleanupCategoryRecord,
  updateCleanupCompanyRecord,
  updateCleanupCostRecord,
  updateCleanupEvidenceEntryRecord,
  updateCleanupItemRecord,
  updateCleanupPersonRecord,
  updateCleanupProjectRecord,
  uploadCleanupImageDataUrl,
  uploadCleanupEvidenceImage,
  uploadCleanupItemImages,
  updateCleanupEvidenceEntryImageRecord,
} from "@/src/modules/rydderen/repositories";
import type {
  CleanupAuditLog,
  CleanupCategory,
  CleanupCategoryCreateInput,
  CleanupCategoryUpdateInput,
  CleanupCompany,
  CleanupCompanyCreateInput,
  CleanupCompanyUpdateInput,
  CleanupContextOptions,
  CleanupCost,
  CleanupCostCreateInput,
  CleanupCostUpdateInput,
  CleanupEvidenceEntry,
  CleanupEvidenceEntryCreateInput,
  CleanupEvidenceEntryImage,
  CleanupEvidenceEntryUpdateInput,
  CleanupEvidenceMap,
  CleanupEvidenceMapUpsertInput,
  CleanupImportResult,
  CleanupItem,
  CleanupItemCreateInput,
  CleanupItemUpdateInput,
  CleanupPersonCreateInput,
  CleanupPersonRegistry,
  CleanupPersonUpdateInput,
  CleanupProject,
  CleanupProjectCreateInput,
  CleanupProjectUpdateInput,
  CleanupReportSummary,
  LegacyCleanupImportPayload,
} from "@/src/modules/rydderen/types";
import {
  CLEANUP_CATEGORY_DEFAULTS,
  calculateCleanupSummary,
  createCleanupProjectCaseNumber,
  formatCleanupFinanceEntryKindLabel,
  formatCleanupPaymentStatusLabel,
  slugify,
  toNumber,
} from "@/src/modules/rydderen/utils";

type CleanupActor = {
  authUserId: string;
  tenantId: string;
  canAccessAll: boolean;
};

const PRIVILEGED_CLEANUP_ROLES = new Set(["OWNER", "ADMIN", "MANAGER"]);

function normalizeOptionalText(value: string | null | undefined) {
  const trimmed = String(value || "").trim();
  return trimmed ? trimmed : null;
}

function normalizeOptionalNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}

function normalizeOptionalInteger(value: number | string | null | undefined) {
  const parsed = normalizeOptionalNumber(value);
  if (parsed === null) {
    return null;
  }
  return Math.max(0, Math.round(parsed));
}

function requireText(value: string | null | undefined, label: string) {
  const normalized = normalizeOptionalText(value);
  if (!normalized) {
    throw new Error(`${label} må fylles ut`);
  }
  return normalized;
}

function normalizeDocumentationImageSortOrder(value: number | null | undefined, fallback: number) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647) {
    return value;
  }

  return Math.max(0, Math.min(2147483647, fallback));
}

function isMissingDocumentationTableError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message || "";
  return (
    message.includes("cleanup_evidence_maps") ||
    message.includes("cleanup_evidence_entries") ||
    message.includes("cleanup_evidence_entry_images")
  );
}

function createDocumentationUnavailableError() {
  return new Error("Dokumentasjon & Bevis er ikke aktivert i databasen ennå. Kjør nyeste dokumentasjonsmigrasjon først.");
}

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

async function createCleanupAuditLog(actor: CleanupActor, input: {
  cleanupProjectId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  details?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await createCleanupAuditLogRecord({
      tenantId: actor.tenantId,
      cleanupProjectId: input.cleanupProjectId ?? null,
      userId: actor.authUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      details: input.details ?? null,
      metadata: input.metadata || {},
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
  }
}

async function requireCleanupActor(): Promise<CleanupActor> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  let dbUser = await prisma.user.findUnique({
    where: { authId: user.id },
    select: { id: true, role: true, authId: true, email: true },
  });

  if (!dbUser && user.email) {
    const existingByEmail = await prisma.user.findUnique({
      where: { email: user.email },
      select: { id: true, role: true, authId: true, email: true },
    });

    if (existingByEmail) {
      dbUser = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: existingByEmail.authId ? {} : { authId: user.id },
        select: { id: true, role: true, authId: true, email: true },
      });
    }
  }

  return {
    authUserId: user.id,
    tenantId: user.id,
    canAccessAll: PRIVILEGED_CLEANUP_ROLES.has(dbUser?.role || ""),
  };
}

function getCleanupTenantScope(actor: CleanupActor) {
  return actor.canAccessAll ? null : actor.tenantId;
}

async function getCleanupProjectRecordForActor(actor: CleanupActor, cleanupProjectId: string) {
  return getCleanupProjectByIdForTenant(cleanupProjectId, getCleanupTenantScope(actor));
}

function serializeProject(project: any, contextLabel: string | null, coverImageUrl: string | null): CleanupProject {
  const summary = calculateCleanupSummary(project.items || [], project.costs || []);
  return {
    id: project.id,
    tenantId: project.tenantId,
    name: project.name,
    slug: project.slug,
    caseNumber: project.caseNumber ?? null,
    responsiblePerson: project.responsiblePerson ?? null,
    moduleType: project.moduleType,
    contextType: project.contextType,
    contextId: project.contextId,
    context: {
      type: project.contextType || null,
      id: project.contextId || null,
      label: contextLabel,
    },
    description: project.description ?? null,
    status: project.status,
    coverImagePath: project.coverImagePath ?? null,
    coverImageUrl,
    createdBy: project.createdBy,
    updatedBy: project.updatedBy ?? null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    itemCount: summary.totalItems,
    unvaluedCount: summary.unvaluedItems,
    totalValue: summary.totalValue,
    costsTotal: summary.projectCosts,
    links: (project.links || []).map((link: any) => ({
      id: link.id,
      cleanupProjectId: link.cleanupProjectId,
      linkedEntityType: link.linkedEntityType,
      linkedEntityId: link.linkedEntityId,
      createdAt: link.createdAt.toISOString(),
    })),
  };
}

async function serializeItem(item: any): Promise<CleanupItem> {
  const imageUrl = await createCleanupSignedUrl(item.imagePath);
  const imageThumbnailUrl = await createCleanupSignedUrl(item.imageThumbnailPath);
  return {
    id: item.id,
    tenantId: item.tenantId,
    cleanupProjectId: item.cleanupProjectId,
    itemNumber: item.itemNumber,
    imageHash: item.imageHash ?? null,
    category: item.category,
    action: item.action,
    value: item.value === null || item.value === undefined ? null : toNumber(item.value),
    comment: item.comment ?? null,
    condition: item.condition ?? null,
    note: item.note ?? null,
    imagePath: item.imagePath ?? null,
    imageThumbnailPath: item.imageThumbnailPath ?? null,
    imageUrl,
    imageThumbnailUrl,
    capturedAt: item.capturedAt.toISOString(),
    valuedAt: item.valuedAt ? item.valuedAt.toISOString() : null,
    createdBy: item.createdBy,
    updatedBy: item.updatedBy ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    metadata: (item.metadata || {}) as Record<string, unknown>,
    projectName: item.cleanupProject?.name,
  };
}

function serializeCost(cost: any): CleanupCost {
  return {
    id: cost.id,
    tenantId: cost.tenantId,
    cleanupProjectId: cost.cleanupProjectId,
    costType: cost.costType,
    entryKind: cost.entryKind || "cost",
    amount: toNumber(cost.amount),
    description: cost.description ?? null,
    status: cost.status ?? null,
    quantity: cost.quantity === null || cost.quantity === undefined ? null : toNumber(cost.quantity),
    unitLabel: cost.unitLabel ?? null,
    startTime: cost.startTime ? cost.startTime.toISOString() : null,
    endTime: cost.endTime ? cost.endTime.toISOString() : null,
    breakMinutes: cost.breakMinutes ?? null,
    hoursWorked: cost.hoursWorked === null || cost.hoursWorked === undefined ? null : toNumber(cost.hoursWorked),
    hourlyRate: cost.hourlyRate === null || cost.hourlyRate === undefined ? null : toNumber(cost.hourlyRate),
    personId: cost.personId ?? null,
    personName: cost.person?.name ?? null,
    companyId: cost.companyId ?? null,
    companyName: cost.company?.name ?? null,
    categoryId: cost.categoryId ?? null,
    categoryName: cost.category?.name ?? null,
    documentationEntryId: cost.documentationEntryId ?? null,
    incurredAt: cost.incurredAt.toISOString(),
    createdBy: cost.createdBy,
    updatedBy: cost.updatedBy ?? null,
    createdAt: cost.createdAt.toISOString(),
    updatedAt: cost.updatedAt.toISOString(),
    metadata: (cost.metadata || {}) as Record<string, unknown>,
  };
}

function serializeCompany(company: any): CleanupCompany {
  return {
    id: company.id,
    tenantId: company.tenantId,
    name: company.name,
    isSupplier: company.isSupplier === true,
    isActive: company.isActive !== false,
    phone: company.phone ?? null,
    email: company.email ?? null,
    comment: company.comment ?? null,
    createdBy: company.createdBy,
    updatedBy: company.updatedBy ?? null,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
  };
}

function serializePerson(person: any): CleanupPersonRegistry {
  return {
    id: person.id,
    tenantId: person.tenantId,
    companyId: person.companyId ?? null,
    companyName: person.company?.name ?? null,
    name: person.name,
    role: person.role ?? null,
    phone: person.phone ?? null,
    email: person.email ?? null,
    standardHourlyRate: person.standardHourlyRate === null || person.standardHourlyRate === undefined ? null : toNumber(person.standardHourlyRate),
    isActive: person.isActive !== false,
    comment: person.comment ?? null,
    createdBy: person.createdBy,
    updatedBy: person.updatedBy ?? null,
    createdAt: person.createdAt.toISOString(),
    updatedAt: person.updatedAt.toISOString(),
  };
}

function serializeCategory(category: any): CleanupCategory {
  return {
    id: category.id,
    tenantId: category.tenantId,
    scope: category.scope,
    name: category.name,
    sortOrder: category.sortOrder,
    isHidden: category.isHidden === true,
    isActive: category.isActive !== false,
    createdBy: category.createdBy,
    updatedBy: category.updatedBy ?? null,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

function serializeAuditLog(log: any): CleanupAuditLog {
  return {
    id: log.id,
    tenantId: log.tenantId,
    cleanupProjectId: log.cleanupProjectId ?? null,
    userId: log.userId,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId ?? null,
    details: log.details ?? null,
    metadata: (log.metadata || {}) as Record<string, unknown>,
    createdAt: log.createdAt.toISOString(),
  };
}

async function serializeEvidenceImage(image: any): Promise<CleanupEvidenceEntryImage> {
  const imageUrl = await createCleanupSignedUrl(image.storagePath);
  const thumbnailUrl = await createCleanupSignedUrl(image.thumbnailPath);
  return {
    id: image.id,
    tenantId: image.tenantId,
    cleanupEvidenceEntryId: image.cleanupEvidenceEntryId,
    storagePath: image.storagePath,
    thumbnailPath: image.thumbnailPath ?? null,
    imageHash: image.imageHash ?? null,
    originalName: image.originalName ?? null,
    sortOrder: image.sortOrder,
    imageUrl,
    thumbnailUrl,
    createdAt: image.createdAt.toISOString(),
    updatedAt: image.updatedAt.toISOString(),
  };
}

async function serializeEvidenceEntry(entry: any): Promise<CleanupEvidenceEntry> {
  return {
    id: entry.id,
    tenantId: entry.tenantId,
    cleanupProjectId: entry.cleanupProjectId,
    entryType: entry.entryType,
    sequence: entry.sequence,
    entryNumber: entry.entryNumber,
    category: entry.category ?? null,
    description: entry.description ?? null,
    comment: entry.comment ?? null,
    zone: entry.zone ?? null,
    count: entry.count ?? 1,
    risk: entry.risk ?? null,
    gps: entry.gps ? (entry.gps as { lat: number; lon: number }) : null,
    createdDate: entry.createdDate ?? null,
    createdTime: entry.createdTime ?? null,
    imageCount: entry.imageCount ?? entry.images?.length ?? 0,
    createdBy: entry.createdBy,
    updatedBy: entry.updatedBy ?? null,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    metadata: (entry.metadata || {}) as Record<string, unknown>,
    images: await Promise.all((entry.images || []).map(serializeEvidenceImage)),
  };
}

function serializeEvidenceMap(map: any): CleanupEvidenceMap {
  return {
    id: map.id,
    tenantId: map.tenantId,
    cleanupProjectId: map.cleanupProjectId,
    rows: map.rows,
    columns: map.columns,
    zones: Array.isArray(map.zones) ? map.zones.map((zone: unknown) => String(zone)) : [],
    sketch: map.sketch ?? null,
    caseName: map.caseName ?? null,
    address: map.address ?? null,
    createdBy: map.createdBy,
    updatedBy: map.updatedBy ?? null,
    createdAt: map.createdAt.toISOString(),
    updatedAt: map.updatedAt.toISOString(),
  };
}

function createEvidenceNumber(entryType: string, sequence: number) {
  const prefixes: Record<string, string> = {
    finding: "FUNN",
    observation: "OBS",
    damage: "SKADE",
    measurement: "MAL",
    sample: "SP",
  };
  const prefix = prefixes[entryType] || entryType.toUpperCase();
  return `${prefix}-${String(sequence).padStart(3, "0")}`;
}

function calculateHoursWorkedFromTimes(input: {
  startTime?: string | null;
  endTime?: string | null;
  breakMinutes?: number | null;
  hoursWorked?: number | null;
}) {
  if (input.hoursWorked !== undefined && input.hoursWorked !== null) {
    return Math.max(0, input.hoursWorked);
  }
  if (!input.startTime || !input.endTime) {
    return null;
  }
  const start = new Date(input.startTime);
  const end = new Date(input.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return null;
  }
  const diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  const breakHours = Math.max(0, (input.breakMinutes || 0) / 60);
  return Math.max(0, Number((diffHours - breakHours).toFixed(2)));
}

async function resolveUniqueSlug(tenantId: string, preferred: string) {
  let attempt = preferred;
  let counter = 2;
  while (attempt) {
    const existing = await findCleanupProjectBySlug(tenantId, attempt);
    if (!existing) return attempt;
    attempt = `${preferred}-${counter}`;
    counter += 1;
  }
  return null;
}

async function ensureCleanupDefaultCategories(actor: CleanupActor, scope: "item" | "documentation" | "finance") {
  const existing = await listCleanupCategoriesForTenant({
    tenantId: actor.tenantId,
    scope,
    includeHidden: true,
  });
  if (existing.length > 0) {
    return existing;
  }

  const defaults = CLEANUP_CATEGORY_DEFAULTS[scope] || [];
  if (defaults.length > 0) {
    await createCleanupCategoryRecords(
      defaults.map((name, index) => ({
        tenantId: actor.tenantId,
        scope,
        name,
        sortOrder: index,
        isHidden: false,
        isActive: true,
        createdBy: actor.authUserId,
        updatedBy: actor.authUserId,
      }))
    );
  }

  return listCleanupCategoriesForTenant({
    tenantId: actor.tenantId,
    scope,
    includeHidden: true,
  });
}

export async function listCleanupProjects(filters?: { contextType?: string | null; contextId?: string | null }) {
  const actor = await requireCleanupActor();
  const records = await listCleanupProjectsByTenant({
    tenantId: getCleanupTenantScope(actor),
    contextType: filters?.contextType,
    contextId: filters?.contextId,
  });

  return Promise.all(
    records.map(async (project: any) => {
      const contextRef = await resolveCleanupContextReference(project.contextType, project.contextId);
      const coverImageUrl = await createCleanupSignedUrl(project.coverImagePath);
      return serializeProject(project, contextRef?.label || null, coverImageUrl);
    })
  );
}

export async function getCleanupProject(cleanupProjectId: string) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  const contextRef = await resolveCleanupContextReference(project.contextType, project.contextId);
  const coverImageUrl = await createCleanupSignedUrl(project.coverImagePath);
  return serializeProject(project, contextRef?.label || null, coverImageUrl);
}

export async function getCleanupContextOptions(): Promise<CleanupContextOptions> {
  await requireCleanupActor();
  const result = await listCleanupContextOptionsFromDb();

  return {
    properties: result.properties.map((property) => ({
      id: property.id,
      type: "property",
      label: property.name,
      description: property.address,
    })),
    projects: result.projects.map((project) => ({
      id: project.id,
      type: "project",
      label: project.title,
      description: project.description,
    })),
    cases: [],
  };
}

export async function listCleanupCompanies() {
  const actor = await requireCleanupActor();
  try {
    const companies = await listCleanupCompaniesForTenant(getCleanupTenantScope(actor));
    return companies.map(serializeCompany);
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return [];
  }
}

export async function createCleanupCompany(input: CleanupCompanyCreateInput) {
  const actor = await requireCleanupActor();
  const company = await createCleanupCompanyRecord({
    tenantId: actor.tenantId,
    name: requireText(input.name, "Firmanavn"),
    isSupplier: input.isSupplier === true,
    isActive: input.isActive !== false,
    phone: normalizeOptionalText(input.phone),
    email: normalizeOptionalText(input.email),
    comment: normalizeOptionalText(input.comment),
    createdBy: actor.authUserId,
    updatedBy: actor.authUserId,
  });
  await createCleanupAuditLog(actor, {
    entityType: "company",
    entityId: company.id,
    action: "CREATE",
    details: `Opprettet firma ${company.name}`,
  });
  return serializeCompany(company);
}

export async function updateCleanupCompany(companyId: string, input: CleanupCompanyUpdateInput) {
  const actor = await requireCleanupActor();
  const company = await getCleanupCompanyByIdForTenant(companyId, getCleanupTenantScope(actor));
  if (!company) {
    throw new Error("Fant ikke firma");
  }
  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };
  if (input.name !== undefined) data.name = requireText(input.name, "Firmanavn");
  if (input.isSupplier !== undefined) data.isSupplier = input.isSupplier === true;
  if (input.isActive !== undefined) data.isActive = input.isActive !== false;
  if (input.phone !== undefined) data.phone = normalizeOptionalText(input.phone);
  if (input.email !== undefined) data.email = normalizeOptionalText(input.email);
  if (input.comment !== undefined) data.comment = normalizeOptionalText(input.comment);
  await updateCleanupCompanyRecord(companyId, company.tenantId, data);
  const updated = await getCleanupCompanyByIdForTenant(companyId, company.tenantId);
  await createCleanupAuditLog(actor, {
    entityType: "company",
    entityId: companyId,
    action: "UPDATE",
    details: `Oppdatert firma ${updated?.name || company.name}`,
  });
  return serializeCompany(updated);
}

export async function listCleanupPeople() {
  const actor = await requireCleanupActor();
  try {
    const people = await listCleanupPeopleForTenant(getCleanupTenantScope(actor));
    return people.map(serializePerson);
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return [];
  }
}

export async function createCleanupPerson(input: CleanupPersonCreateInput) {
  const actor = await requireCleanupActor();
  const person = await createCleanupPersonRecord({
    tenantId: actor.tenantId,
    companyId: normalizeOptionalText(input.companyId),
    name: requireText(input.name, "Navn"),
    role: normalizeOptionalText(input.role),
    phone: normalizeOptionalText(input.phone),
    email: normalizeOptionalText(input.email),
    standardHourlyRate: normalizeOptionalNumber(input.standardHourlyRate),
    isActive: input.isActive !== false,
    comment: normalizeOptionalText(input.comment),
    createdBy: actor.authUserId,
    updatedBy: actor.authUserId,
  });
  const created = await getCleanupPersonByIdForTenant(person.id, actor.tenantId);
  await createCleanupAuditLog(actor, {
    entityType: "person",
    entityId: person.id,
    action: "CREATE",
    details: `Opprettet person ${person.name}`,
  });
  return serializePerson(created);
}

export async function updateCleanupPerson(personId: string, input: CleanupPersonUpdateInput) {
  const actor = await requireCleanupActor();
  const person = await getCleanupPersonByIdForTenant(personId, getCleanupTenantScope(actor));
  if (!person) {
    throw new Error("Fant ikke person");
  }
  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };
  if (input.name !== undefined) data.name = requireText(input.name, "Navn");
  if (input.companyId !== undefined) data.companyId = normalizeOptionalText(input.companyId);
  if (input.role !== undefined) data.role = normalizeOptionalText(input.role);
  if (input.phone !== undefined) data.phone = normalizeOptionalText(input.phone);
  if (input.email !== undefined) data.email = normalizeOptionalText(input.email);
  if (input.standardHourlyRate !== undefined) data.standardHourlyRate = normalizeOptionalNumber(input.standardHourlyRate);
  if (input.isActive !== undefined) data.isActive = input.isActive !== false;
  if (input.comment !== undefined) data.comment = normalizeOptionalText(input.comment);
  await updateCleanupPersonRecord(personId, person.tenantId, data);
  const updated = await getCleanupPersonByIdForTenant(personId, person.tenantId);
  await createCleanupAuditLog(actor, {
    entityType: "person",
    entityId: personId,
    action: "UPDATE",
    details: `Oppdatert person ${updated?.name || person.name}`,
  });
  return serializePerson(updated);
}

export async function listCleanupCategories(options?: { scope?: string | null; includeHidden?: boolean }) {
  const actor = await requireCleanupActor();
  try {
    if (options?.scope === "item" || options?.scope === "documentation" || options?.scope === "finance") {
      await ensureCleanupDefaultCategories(actor, options.scope);
    }
    const categories = await listCleanupCategoriesForTenant({
      tenantId: getCleanupTenantScope(actor),
      scope: options?.scope,
      includeHidden: options?.includeHidden,
    });
    return categories.map(serializeCategory);
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    const defaults =
      options?.scope === "item" || options?.scope === "documentation" || options?.scope === "finance"
        ? CLEANUP_CATEGORY_DEFAULTS[options.scope]
        : [];
    return defaults.map((name, index) => ({
      id: `fallback-${options?.scope || "shared"}-${index}`,
      tenantId: actor.tenantId,
      scope: options?.scope || "shared",
      name,
      sortOrder: index,
      isHidden: false,
      isActive: true,
      createdBy: actor.authUserId,
      updatedBy: null,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    }));
  }
}

export async function createCleanupCategory(input: CleanupCategoryCreateInput) {
  const actor = await requireCleanupActor();
  const existing = await listCleanupCategoriesForTenant({
    tenantId: actor.tenantId,
    scope: input.scope,
    includeHidden: true,
  });
  const category = await createCleanupCategoryRecord({
    tenantId: actor.tenantId,
    scope: input.scope,
    name: requireText(input.name, "Kategorinavn"),
    sortOrder: input.sortOrder ?? existing.length,
    isHidden: input.isHidden === true,
    isActive: input.isActive !== false,
    createdBy: actor.authUserId,
    updatedBy: actor.authUserId,
  });
  await createCleanupAuditLog(actor, {
    entityType: "category",
    entityId: category.id,
    action: "CREATE",
    details: `Opprettet kategori ${category.name}`,
    metadata: { scope: category.scope },
  });
  return serializeCategory(category);
}

export async function updateCleanupCategory(categoryId: string, input: CleanupCategoryUpdateInput) {
  const actor = await requireCleanupActor();
  const category = await getCleanupCategoryByIdForTenant(categoryId, getCleanupTenantScope(actor));
  if (!category) {
    throw new Error("Fant ikke kategori");
  }
  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };
  if (input.name !== undefined) data.name = requireText(input.name, "Kategorinavn");
  if (input.sortOrder !== undefined) data.sortOrder = Math.max(0, Math.round(input.sortOrder));
  if (input.isHidden !== undefined) data.isHidden = input.isHidden === true;
  if (input.isActive !== undefined) data.isActive = input.isActive !== false;
  await updateCleanupCategoryRecord(categoryId, category.tenantId, data);
  const updated = await getCleanupCategoryByIdForTenant(categoryId, category.tenantId);
  await createCleanupAuditLog(actor, {
    entityType: "category",
    entityId: categoryId,
    action: "UPDATE",
    details: `Oppdatert kategori ${updated?.name || category.name}`,
    metadata: { scope: updated?.scope || category.scope },
  });
  return serializeCategory(updated);
}

export async function listCleanupAuditLogs(cleanupProjectId: string) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  try {
    const logs = await listCleanupAuditLogsForTenant(cleanupProjectId, project.tenantId);
    return logs.map(serializeAuditLog);
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    return [];
  }
}

export async function createCleanupProject(input: CleanupProjectCreateInput) {
  const actor = await requireCleanupActor();
  const contextType = input.contextType || "standalone";
  const contextId = contextType === "standalone" ? null : input.contextId || null;

  if (contextType !== "standalone" && !contextId) {
    throw new Error("Kontekst må velges");
  }

  if (contextType !== "standalone") {
    const contextRef = await resolveCleanupContextReference(contextType, contextId);
    if (!contextRef && contextType !== "case") {
      throw new Error("Fant ikke valgt kontekst");
    }
  }

  const preferredSlug = slugify(input.slug || input.name);
  const slug = preferredSlug ? await resolveUniqueSlug(actor.tenantId, preferredSlug) : null;

  const created = await createCleanupProjectRecord({
    tenantId: actor.tenantId,
    name: input.name,
    slug,
    caseNumber: normalizeOptionalText(input.caseNumber),
    responsiblePerson: normalizeOptionalText(input.responsiblePerson),
    moduleType: input.moduleType || "rydderen",
    contextType,
    contextId,
    description: input.description || null,
    status: "active",
    createdBy: actor.authUserId,
    updatedBy: actor.authUserId,
  });

  if (!created.caseNumber) {
    await updateCleanupProjectRecord(created.id, actor.tenantId, {
      caseNumber: createCleanupProjectCaseNumber(created.id, created.createdAt),
      updatedBy: actor.authUserId,
    });
  }

  if (contextType !== "standalone" && contextId) {
    await createCleanupProjectLinkRecord({
      cleanupProjectId: created.id,
      linkedEntityType: contextType,
      linkedEntityId: contextId,
    });
  }

  await createCleanupAuditLog(actor, {
    cleanupProjectId: created.id,
    entityType: "project",
    entityId: created.id,
    action: "CREATE",
    details: `Opprettet prosjekt ${created.name}`,
  });

  return getCleanupProject(created.id);
}

export async function updateCleanupProject(cleanupProjectId: string, input: CleanupProjectUpdateInput) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };

  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.caseNumber !== undefined) data.caseNumber = normalizeOptionalText(input.caseNumber);
  if (input.responsiblePerson !== undefined) data.responsiblePerson = normalizeOptionalText(input.responsiblePerson);
  if (input.status !== undefined) data.status = input.status;
  if (input.coverImagePath !== undefined) data.coverImagePath = input.coverImagePath;
  if (input.slug !== undefined) {
    const baseSlug = slugify(input.slug || "");
    data.slug = baseSlug ? await resolveUniqueSlug(project.tenantId, baseSlug) : null;
  }

  await updateCleanupProjectRecord(cleanupProjectId, project.tenantId, data);
  await createCleanupAuditLog(actor, {
    cleanupProjectId,
    entityType: "project",
    entityId: cleanupProjectId,
    action: "UPDATE",
    details: `Oppdatert prosjekt ${project.name}`,
  });
  return getCleanupProject(cleanupProjectId);
}

export async function updateCleanupEvidenceEntry(cleanupProjectId: string, entryId: string, input: CleanupEvidenceEntryUpdateInput) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }
    const entry = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, entryId, project.tenantId);
    if (!entry) {
      throw new Error("Dokumentasjonsfunnet finnes ikke.");
    }

    const data: Record<string, unknown> = {
      updatedBy: actor.authUserId,
    };

    if (input.category !== undefined) data.category = normalizeOptionalText(input.category);
    if (input.description !== undefined) data.description = normalizeOptionalText(input.description);
    if (input.comment !== undefined) data.comment = normalizeOptionalText(input.comment);
    if (input.zone !== undefined) data.zone = normalizeOptionalText(input.zone);
    if (input.count !== undefined) data.count = Math.max(1, Number(input.count) || 1);
    if (input.risk !== undefined) data.risk = normalizeOptionalText(input.risk);
    if (input.createdDate !== undefined) data.createdDate = normalizeOptionalText(input.createdDate);
    if (input.createdTime !== undefined) data.createdTime = normalizeOptionalText(input.createdTime);
    if (input.metadata !== undefined) {
      data.metadata = {
        ...(entry.metadata || {}),
        ...(input.metadata || {}),
      };
    }

    await updateCleanupEvidenceEntryRecord(entryId, project.tenantId, data);
    const record = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, entryId, project.tenantId);
    return serializeEvidenceEntry(record);
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      throw createDocumentationUnavailableError();
    }
    throw error;
  }
}

export async function deleteCleanupProject(cleanupProjectId: string) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  await createCleanupAuditLog(actor, {
    cleanupProjectId,
    entityType: "project",
    entityId: cleanupProjectId,
    action: "DELETE",
    details: `Slettet prosjekt ${project.name}`,
  });

  await deleteCleanupProjectRecord(cleanupProjectId, project.tenantId);
  return { success: true };
}

export async function listCleanupItems(cleanupProjectId: string, filters?: { action?: string | null }) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  const items = await listCleanupItemsForTenant({
    tenantId: project.tenantId,
    cleanupProjectId,
    action: filters?.action,
  });
  return Promise.all(items.map(serializeItem));
}

export async function createCleanupItem(cleanupProjectId: string, input: CleanupItemCreateInput) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  if (input.imageHash) {
    const duplicate = await findCleanupItemByImageHashForTenant({
      cleanupProjectId,
      tenantId: project.tenantId,
      imageHash: input.imageHash,
    });

    if (duplicate) {
      throw new Error("Dette bildet er allerede registrert i prosjektet.");
    }
  }
  const itemNumber = input.itemNumber || (await getNextCleanupItemNumber(cleanupProjectId));

  let item;
  try {
    item = await createCleanupItemRecord({
      tenantId: project.tenantId,
      cleanupProjectId,
      itemNumber,
      imageHash: input.imageHash ?? null,
      category: input.category,
      action: input.action,
      value: input.value ?? null,
      comment: input.comment ?? null,
      condition: input.condition ?? null,
      note: input.note ?? null,
      imagePath: input.imagePath ?? null,
      imageThumbnailPath: input.imageThumbnailPath ?? null,
      capturedAt: input.capturedAt ? new Date(input.capturedAt) : new Date(),
      valuedAt: input.valuedAt ? new Date(input.valuedAt) : null,
      createdBy: actor.authUserId,
      updatedBy: actor.authUserId,
      metadata: input.metadata || {},
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("cleanup_items_cleanup_project_id_image_hash_key")) {
      throw new Error("Dette bildet er allerede registrert i prosjektet.");
    }
    throw error;
  }

  const record = await getCleanupItemByIdForTenant(cleanupProjectId, item.id, project.tenantId);
  return serializeItem(record);
}

export async function createCapturedCleanupItem(
  cleanupProjectId: string,
  input: {
    category: string;
    action: "kast" | "selg" | "behold";
    file: File;
    imageHash?: string | null;
    comment?: string | null;
    condition?: string | null;
    note?: string | null;
  }
) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }

  if (input.imageHash) {
    const duplicate = await findCleanupItemByImageHashForTenant({
      cleanupProjectId,
      tenantId: project.tenantId,
      imageHash: input.imageHash,
    });

    if (duplicate) {
      throw new Error("Dette bildet er allerede registrert i prosjektet.");
    }
  }

  let item;
  try {
    item = await createCleanupItemRecord({
      tenantId: project.tenantId,
      cleanupProjectId,
      itemNumber: await getNextCleanupItemNumber(cleanupProjectId),
      imageHash: input.imageHash ?? null,
      category: input.category,
      action: input.action,
      comment: input.comment ?? null,
      condition: input.condition ?? null,
      note: input.note ?? null,
      createdBy: actor.authUserId,
      updatedBy: actor.authUserId,
      metadata: { captureSource: "mobile-flow" },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("cleanup_items_cleanup_project_id_image_hash_key")) {
      throw new Error("Dette bildet er allerede registrert i prosjektet.");
    }
    throw error;
  }

  const arrayBuffer = await input.file.arrayBuffer();
  const { originalPath, thumbPath } = await uploadCleanupItemImages({
    cleanupProjectId,
    itemId: item.id,
    fileBuffer: Buffer.from(arrayBuffer),
    contentType: input.file.type || "image/jpeg",
  });

  const record = await updateCleanupItemRecord(cleanupProjectId, item.id, project.tenantId, {
    imagePath: originalPath,
    imageThumbnailPath: thumbPath,
    updatedBy: actor.authUserId,
  });

  return serializeItem(record);
}

export async function updateCleanupItem(cleanupProjectId: string, itemId: string, input: CleanupItemUpdateInput) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }

  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };

  if (input.category !== undefined) data.category = input.category;
  if (input.action !== undefined) data.action = input.action;
  if (input.imageHash !== undefined) data.imageHash = input.imageHash;
  if (input.value !== undefined) data.value = input.value;
  if (input.comment !== undefined) data.comment = input.comment;
  if (input.condition !== undefined) data.condition = input.condition;
  if (input.note !== undefined) data.note = input.note;
  if (input.imagePath !== undefined) data.imagePath = input.imagePath;
  if (input.imageThumbnailPath !== undefined) data.imageThumbnailPath = input.imageThumbnailPath;
  if (input.metadata !== undefined) data.metadata = input.metadata;
  if (input.valuedAt !== undefined) data.valuedAt = input.valuedAt ? new Date(input.valuedAt) : null;

  const record = await updateCleanupItemRecord(cleanupProjectId, itemId, project.tenantId, data);
  if (!record) {
    throw new Error("Cleanup item not found");
  }

  return serializeItem(record);
}

export async function listCleanupCosts(cleanupProjectId: string) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  const costs = await listCleanupCostsForTenant(cleanupProjectId, project.tenantId);
  return costs.map(serializeCost);
}

export async function createCleanupCost(cleanupProjectId: string, input: CleanupCostCreateInput) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }

  const scopedTenantId = project.tenantId;
  const personId = normalizeOptionalText(input.personId);
  const companyId = normalizeOptionalText(input.companyId);
  const categoryId = normalizeOptionalText(input.categoryId);
  const documentationEntryId = normalizeOptionalText(input.documentationEntryId);

  try {
    if (personId) {
      const person = await getCleanupPersonByIdForTenant(personId, scopedTenantId);
      if (!person) {
        throw new Error("Fant ikke valgt person");
      }
    }
    if (companyId) {
      const company = await getCleanupCompanyByIdForTenant(companyId, scopedTenantId);
      if (!company) {
        throw new Error("Fant ikke valgt firma");
      }
    }
    if (categoryId) {
      const category = await getCleanupCategoryByIdForTenant(categoryId, scopedTenantId);
      if (!category) {
        throw new Error("Fant ikke valgt kategori");
      }
    }
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
  }
  if (documentationEntryId) {
    const entry = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, documentationEntryId, scopedTenantId);
    if (!entry) {
      throw new Error("Fant ikke valgt dokumentasjon");
    }
  }

  const hoursWorked = calculateHoursWorkedFromTimes({
    startTime: input.startTime,
    endTime: input.endTime,
    breakMinutes: input.breakMinutes ?? null,
    hoursWorked: input.hoursWorked ?? null,
  });

  let cost;
  try {
    cost = await createCleanupCostRecord({
      tenantId: scopedTenantId,
      cleanupProjectId,
      costType: input.costType,
      amount: input.amount,
      entryKind: input.entryKind || "cost",
      description: input.description ?? null,
      status: input.status ?? null,
      quantity: normalizeOptionalNumber(input.quantity),
      unitLabel: normalizeOptionalText(input.unitLabel),
      startTime: input.startTime ? new Date(input.startTime) : null,
      endTime: input.endTime ? new Date(input.endTime) : null,
      breakMinutes: normalizeOptionalInteger(input.breakMinutes),
      hoursWorked,
      hourlyRate: normalizeOptionalNumber(input.hourlyRate),
      personId,
      companyId,
      categoryId,
      documentationEntryId,
      incurredAt: input.incurredAt ? new Date(input.incurredAt) : new Date(),
      createdBy: actor.authUserId,
      updatedBy: actor.authUserId,
      metadata: input.metadata || {},
    });
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    cost = await createCleanupCostRecord({
      tenantId: scopedTenantId,
      cleanupProjectId,
      costType: input.costType,
      amount: input.amount,
      description: input.description ?? null,
      incurredAt: input.incurredAt ? new Date(input.incurredAt) : new Date(),
      createdBy: actor.authUserId,
      updatedBy: actor.authUserId,
    });
  }

  const created = await getCleanupCostByIdForTenant(cost.id, scopedTenantId);
  await createCleanupAuditLog(actor, {
    cleanupProjectId,
    entityType: "finance_entry",
    entityId: cost.id,
    action: "CREATE",
    details: `${formatCleanupFinanceEntryKindLabel(created?.entryKind)} registrert (${created?.company?.name || created?.person?.name || formatCleanupPaymentStatusLabel(created?.status) || created?.costType})`,
    metadata: {
      amount: input.amount,
      entryKind: created?.entryKind || input.entryKind || "cost",
    },
  });
  return serializeCost(created);
}

export async function updateCleanupCost(cleanupProjectId: string, costId: string, input: CleanupCostUpdateInput) {
  const actor = await requireCleanupActor();
  const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
  if (!project) {
    throw new Error("Cleanup project not found");
  }
  const current = await getCleanupCostByIdForTenant(costId, project.tenantId);
  if (!current || current.cleanupProjectId !== cleanupProjectId) {
    throw new Error("Fant ikke regnskapslinje");
  }
  const data: Record<string, unknown> = {
    updatedBy: actor.authUserId,
  };
  if (input.costType !== undefined) data.costType = input.costType;
  if (input.entryKind !== undefined) data.entryKind = input.entryKind;
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.description !== undefined) data.description = normalizeOptionalText(input.description);
  if (input.status !== undefined) data.status = normalizeOptionalText(input.status);
  if (input.quantity !== undefined) data.quantity = normalizeOptionalNumber(input.quantity);
  if (input.unitLabel !== undefined) data.unitLabel = normalizeOptionalText(input.unitLabel);
  if (input.startTime !== undefined) data.startTime = input.startTime ? new Date(input.startTime) : null;
  if (input.endTime !== undefined) data.endTime = input.endTime ? new Date(input.endTime) : null;
  if (input.breakMinutes !== undefined) data.breakMinutes = normalizeOptionalInteger(input.breakMinutes);
  if (input.hourlyRate !== undefined) data.hourlyRate = normalizeOptionalNumber(input.hourlyRate);
  if (input.personId !== undefined) data.personId = normalizeOptionalText(input.personId);
  if (input.companyId !== undefined) data.companyId = normalizeOptionalText(input.companyId);
  if (input.categoryId !== undefined) data.categoryId = normalizeOptionalText(input.categoryId);
  if (input.documentationEntryId !== undefined) data.documentationEntryId = normalizeOptionalText(input.documentationEntryId);
  if (input.incurredAt !== undefined) data.incurredAt = input.incurredAt ? new Date(input.incurredAt) : new Date();
  if (input.metadata !== undefined) data.metadata = input.metadata;
  const recalculatedHours = calculateHoursWorkedFromTimes({
    startTime: input.startTime !== undefined ? input.startTime : current.startTime?.toISOString?.() || null,
    endTime: input.endTime !== undefined ? input.endTime : current.endTime?.toISOString?.() || null,
    breakMinutes: input.breakMinutes !== undefined ? input.breakMinutes : current.breakMinutes,
    hoursWorked: input.hoursWorked !== undefined ? input.hoursWorked : current.hoursWorked === null || current.hoursWorked === undefined ? null : toNumber(current.hoursWorked),
  });
  if (input.hoursWorked !== undefined || input.startTime !== undefined || input.endTime !== undefined || input.breakMinutes !== undefined) {
    data.hoursWorked = recalculatedHours;
  }
  try {
    await updateCleanupCostRecord(costId, project.tenantId, data);
  } catch (error) {
    if (!isMissingCleanupAccountingSchemaError(error)) {
      throw error;
    }
    const legacyData: Record<string, unknown> = {
      updatedBy: actor.authUserId,
    };
    if (input.costType !== undefined) legacyData.costType = input.costType;
    if (input.amount !== undefined) legacyData.amount = input.amount;
    if (input.description !== undefined) legacyData.description = normalizeOptionalText(input.description);
    if (input.incurredAt !== undefined) legacyData.incurredAt = input.incurredAt ? new Date(input.incurredAt) : new Date();
    await updateCleanupCostRecord(costId, project.tenantId, legacyData);
  }
  const updated = await getCleanupCostByIdForTenant(costId, project.tenantId);
  await createCleanupAuditLog(actor, {
    cleanupProjectId,
    entityType: "finance_entry",
    entityId: costId,
    action: "UPDATE",
    details: `${formatCleanupFinanceEntryKindLabel(updated?.entryKind)} oppdatert`,
  });
  return serializeCost(updated);
}

export async function getCleanupReport(cleanupProjectId: string): Promise<CleanupReportSummary> {
  const [project, items, costs] = await Promise.all([
    getCleanupProject(cleanupProjectId),
    listCleanupItems(cleanupProjectId),
    listCleanupCosts(cleanupProjectId),
  ]);

  return {
    project,
    items,
    costs,
    generatedAt: new Date().toISOString(),
    ...calculateCleanupSummary(items, costs),
  };
}

export async function listCleanupEvidenceEntries(cleanupProjectId: string) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }
    const entries = await listCleanupEvidenceEntriesForTenant(cleanupProjectId, project.tenantId);
    return Promise.all(entries.map(serializeEvidenceEntry));
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      return [];
    }
    throw error;
  }
}

export async function createCleanupEvidenceEntry(cleanupProjectId: string, input: CleanupEvidenceEntryCreateInput) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }

    const sequence = await getNextCleanupEvidenceSequence(cleanupProjectId, input.entryType);
    const createdAt = new Date();
    const entry = await createCleanupEvidenceEntryRecord({
      tenantId: project.tenantId,
      cleanupProjectId,
      entryType: input.entryType,
      sequence,
      entryNumber: createEvidenceNumber(input.entryType, sequence),
      category: input.category ?? null,
      description: input.description ?? null,
      comment: input.comment ?? null,
      zone: input.zone ?? null,
      count: input.count ?? 1,
      risk: input.risk ?? null,
      gps: input.gps ?? null,
      createdDate: input.createdDate ?? createdAt.toLocaleDateString("no-NO"),
      createdTime: input.createdTime ?? createdAt.toLocaleTimeString("no-NO", { hour: "2-digit", minute: "2-digit" }),
      imageCount: 0,
      createdBy: actor.authUserId,
      updatedBy: actor.authUserId,
      metadata: input.metadata || {},
    });

    const record = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, entry.id, project.tenantId);
    return serializeEvidenceEntry(record);
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      throw createDocumentationUnavailableError();
    }
    throw error;
  }
}

export async function addCleanupEvidenceEntryImage(
  cleanupProjectId: string,
  entryId: string,
  input: { file: File; imageHash?: string | null; originalName?: string | null; sortOrder?: number | null }
) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }

    const entry = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, entryId, project.tenantId);
    if (!entry) {
      throw new Error("Dokumentasjonsfunnet finnes ikke.");
    }

    if (input.imageHash) {
      const duplicate = await findCleanupEvidenceImageByHashForTenant({
        cleanupProjectId,
        tenantId: project.tenantId,
        imageHash: input.imageHash,
      });
      if (duplicate?.cleanupEvidenceEntryId === entry.id) {
        throw new Error("Dette bildet er allerede lagt til i dette funnet.");
      }
    }

    const imageRecord = await createCleanupEvidenceEntryImageRecord({
      tenantId: project.tenantId,
      cleanupEvidenceEntryId: entry.id,
      storagePath: "",
      thumbnailPath: null,
      imageHash: input.imageHash ?? null,
      originalName: input.originalName ?? input.file.name ?? null,
      sortOrder: normalizeDocumentationImageSortOrder(input.sortOrder, entry.images.length),
    });

    const arrayBuffer = await input.file.arrayBuffer();
    const { originalPath, thumbPath } = await uploadCleanupEvidenceImage({
      cleanupProjectId,
      entryId: entry.id,
      imageId: imageRecord.id,
      fileBuffer: Buffer.from(arrayBuffer),
      contentType: input.file.type || "image/jpeg",
    });

    await updateCleanupEvidenceEntryImageRecord(imageRecord.id, project.tenantId, {
      storagePath: originalPath,
      thumbnailPath: thumbPath,
    });

    const imageCount = await countCleanupEvidenceEntryImages(entry.id, project.tenantId);
    await updateCleanupEvidenceEntryRecord(entry.id, project.tenantId, {
      imageCount,
      updatedBy: actor.authUserId,
    });

    const record = await getCleanupEvidenceEntryByIdForTenant(cleanupProjectId, entry.id, project.tenantId);
    return serializeEvidenceEntry(record);
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      throw createDocumentationUnavailableError();
    }
    throw error;
  }
}

export async function getCleanupEvidenceMap(cleanupProjectId: string) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }
    const map = await getCleanupEvidenceMapByProjectIdForTenant(cleanupProjectId, project.tenantId);
    if (!map) {
      return null;
    }
    return serializeEvidenceMap(map);
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      return null;
    }
    throw error;
  }
}

export async function upsertCleanupEvidenceMap(cleanupProjectId: string, input: CleanupEvidenceMapUpsertInput) {
  try {
    const actor = await requireCleanupActor();
    const project = await getCleanupProjectRecordForActor(actor, cleanupProjectId);
    if (!project) {
      throw new Error("Cleanup project not found");
    }
    const record = await upsertCleanupEvidenceMapRecord({
      cleanupProjectId,
      tenantId: project.tenantId,
      create: {
        tenantId: project.tenantId,
        cleanupProjectId,
        rows: input.rows,
        columns: input.columns,
        zones: input.zones,
        sketch: input.sketch ?? null,
        caseName: input.caseName ?? null,
        address: input.address ?? null,
        createdBy: actor.authUserId,
        updatedBy: actor.authUserId,
      },
      update: {
        tenantId: project.tenantId,
        rows: input.rows,
        columns: input.columns,
        zones: input.zones,
        sketch: input.sketch ?? null,
        caseName: input.caseName ?? null,
        address: input.address ?? null,
        updatedBy: actor.authUserId,
      },
    });
    return serializeEvidenceMap(record);
  } catch (error) {
    if (isMissingDocumentationTableError(error)) {
      throw createDocumentationUnavailableError();
    }
    throw error;
  }
}

export async function importLegacyCleanupPayload(payload: LegacyCleanupImportPayload): Promise<CleanupImportResult> {
  const actor = await requireCleanupActor();
  const errors: Array<{ itemNumber?: number; message: string }> = [];

  if (payload.dryRun) {
    return {
      dryRun: true,
      projectId: null,
      importedItems: payload.items.length,
      importedCosts: payload.costs?.length || 0,
      errors,
    };
  }

  const project = await createCleanupProject(payload.project);

  let importedItems = 0;
  for (const item of payload.items) {
    try {
      const created = await createCleanupItem(project.id, {
        category: item.category,
        action: item.action,
        itemNumber: item.itemNumber,
        value: item.value ?? null,
        comment: item.comment ?? null,
        condition: item.condition ?? null,
        note: item.note ?? null,
        capturedAt: item.capturedAt || item.createdAt,
        metadata: item.metadata || {},
      });

      if (item.imageDataUrl) {
        const paths = await uploadCleanupImageDataUrl({
          cleanupProjectId: project.id,
          itemId: created.id,
          dataUrl: item.imageDataUrl,
        });

        await updateCleanupItemRecord(project.id, created.id, project.tenantId, {
          imagePath: paths.originalPath,
          imageThumbnailPath: paths.thumbPath,
          updatedBy: actor.authUserId,
        });
      }

      importedItems += 1;
    } catch (error) {
      errors.push({
        itemNumber: item.itemNumber,
        message: error instanceof Error ? error.message : "Ukjent feil under import",
      });
    }
  }

  let importedCosts = 0;
  for (const cost of payload.costs || []) {
    try {
      await createCleanupCost(project.id, {
        costType: cost.costType,
        amount: cost.amount,
        description: cost.description ?? null,
        incurredAt: cost.incurredAt,
      });
      importedCosts += 1;
    } catch (error) {
      errors.push({
        message: error instanceof Error ? error.message : "Ukjent feil under kostnadsimport",
      });
    }
  }

  return {
    dryRun: false,
    projectId: project.id,
    importedItems,
    importedCosts,
    errors,
  };
}

export { ensureCleanupStorageBucket };
