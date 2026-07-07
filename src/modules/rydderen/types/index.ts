export type CleanupAction = "kast" | "selg" | "behold";
export type CleanupCostType = "container" | "transport" | "arbeid" | "bortkjoring" | "annet";
export type CleanupCostEntryKind = "cost" | "work" | "material" | "expense" | "payment";
export type CleanupPaymentStatus = "ikke_betalt" | "delvis_betalt" | "betalt";
export type CleanupProjectContextType = "property" | "case" | "project" | "standalone";
export type CleanupProjectStatus = "active" | "completed" | "archived";
export type CleanupEvidenceEntryType = "finding" | "observation" | "damage" | "measurement" | "sample";
export type CleanupCategoryScope = "shared" | "item" | "documentation" | "finance";
export type CleanupModuleType =
  | "rydderen"
  | "dodsbo"
  | "inventory"
  | "moving"
  | "insurance"
  | "auction";

export interface CleanupProjectContext {
  type: CleanupProjectContextType | null;
  id: string | null;
  label: string | null;
}

export interface CleanupProjectLink {
  id: string;
  cleanupProjectId: string;
  linkedEntityType: Exclude<CleanupProjectContextType, "standalone">;
  linkedEntityId: string;
  createdAt: string;
}

export interface CleanupProject {
  id: string;
  tenantId: string;
  name: string;
  slug: string | null;
  caseNumber: string | null;
  responsiblePerson: string | null;
  moduleType: CleanupModuleType | string;
  contextType: CleanupProjectContextType | null;
  contextId: string | null;
  context: CleanupProjectContext;
  description: string | null;
  status: CleanupProjectStatus | string;
  coverImagePath: string | null;
  coverImageUrl: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
  unvaluedCount: number;
  totalValue: number;
  costsTotal: number;
  links: CleanupProjectLink[];
}

export interface CleanupItem {
  id: string;
  tenantId: string;
  cleanupProjectId: string;
  itemNumber: number;
  imageHash: string | null;
  category: string;
  action: CleanupAction;
  value: number | null;
  comment: string | null;
  condition: string | null;
  note: string | null;
  imagePath: string | null;
  imageThumbnailPath: string | null;
  imageUrl: string | null;
  imageThumbnailUrl: string | null;
  capturedAt: string;
  valuedAt: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
  projectName?: string;
}

export interface CleanupCost {
  id: string;
  tenantId: string;
  cleanupProjectId: string;
  costType: CleanupCostType | string;
  entryKind: CleanupCostEntryKind | string;
  amount: number;
  description: string | null;
  status: CleanupPaymentStatus | string | null;
  quantity: number | null;
  unitLabel: string | null;
  startTime: string | null;
  endTime: string | null;
  breakMinutes: number | null;
  hoursWorked: number | null;
  hourlyRate: number | null;
  personId: string | null;
  personName: string | null;
  companyId: string | null;
  companyName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  documentationEntryId: string | null;
  incurredAt: string;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
}

export interface CleanupSummary {
  totalItems: number;
  unvaluedItems: number;
  castCount: number;
  sellCount: number;
  keepCount: number;
  totalValue: number;
  totalSellValue: number;
  totalCastValue: number;
  totalKeepValue: number;
  projectCosts: number;
  netValue: number;
}

export interface CleanupReportSummary extends CleanupSummary {
  project: CleanupProject;
  items: CleanupItem[];
  costs: CleanupCost[];
  generatedAt: string;
}

export interface CleanupProjectCreateInput {
  name: string;
  slug?: string;
  description?: string;
  caseNumber?: string | null;
  responsiblePerson?: string | null;
  moduleType?: CleanupModuleType | string;
  contextType?: CleanupProjectContextType;
  contextId?: string | null;
}

export interface CleanupProjectUpdateInput {
  name?: string;
  slug?: string;
  description?: string | null;
  caseNumber?: string | null;
  responsiblePerson?: string | null;
  status?: CleanupProjectStatus | string;
  coverImagePath?: string | null;
}

export interface CleanupItemCreateInput {
  category: string;
  action: CleanupAction;
  itemNumber?: number;
  imageHash?: string | null;
  value?: number | null;
  comment?: string | null;
  condition?: string | null;
  note?: string | null;
  imagePath?: string | null;
  imageThumbnailPath?: string | null;
  capturedAt?: string;
  valuedAt?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CleanupItemUpdateInput {
  category?: string;
  action?: CleanupAction;
  imageHash?: string | null;
  value?: number | null;
  comment?: string | null;
  condition?: string | null;
  note?: string | null;
  imagePath?: string | null;
  imageThumbnailPath?: string | null;
  valuedAt?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CleanupCostCreateInput {
  costType: CleanupCostType | string;
  entryKind?: CleanupCostEntryKind | string;
  amount: number;
  description?: string | null;
  status?: CleanupPaymentStatus | string | null;
  quantity?: number | null;
  unitLabel?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  breakMinutes?: number | null;
  hoursWorked?: number | null;
  hourlyRate?: number | null;
  personId?: string | null;
  companyId?: string | null;
  categoryId?: string | null;
  documentationEntryId?: string | null;
  incurredAt?: string;
  metadata?: Record<string, unknown>;
}

export interface CleanupCostUpdateInput {
  costType?: CleanupCostType | string;
  entryKind?: CleanupCostEntryKind | string;
  amount?: number;
  description?: string | null;
  status?: CleanupPaymentStatus | string | null;
  quantity?: number | null;
  unitLabel?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  breakMinutes?: number | null;
  hoursWorked?: number | null;
  hourlyRate?: number | null;
  personId?: string | null;
  companyId?: string | null;
  categoryId?: string | null;
  documentationEntryId?: string | null;
  incurredAt?: string;
  metadata?: Record<string, unknown>;
}

export interface CleanupContextOption {
  id: string;
  type: Exclude<CleanupProjectContextType, "standalone">;
  label: string;
  description?: string | null;
}

export interface CleanupCompany {
  id: string;
  tenantId: string;
  name: string;
  isSupplier: boolean;
  isActive: boolean;
  phone: string | null;
  email: string | null;
  comment: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupCompanyCreateInput {
  name: string;
  isSupplier?: boolean;
  isActive?: boolean;
  phone?: string | null;
  email?: string | null;
  comment?: string | null;
}

export interface CleanupCompanyUpdateInput {
  name?: string;
  isSupplier?: boolean;
  isActive?: boolean;
  phone?: string | null;
  email?: string | null;
  comment?: string | null;
}

export interface CleanupPersonRegistry {
  id: string;
  tenantId: string;
  companyId: string | null;
  companyName: string | null;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  standardHourlyRate: number | null;
  isActive: boolean;
  comment: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupPersonCreateInput {
  name: string;
  companyId?: string | null;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
  standardHourlyRate?: number | null;
  isActive?: boolean;
  comment?: string | null;
}

export interface CleanupPersonUpdateInput {
  name?: string;
  companyId?: string | null;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
  standardHourlyRate?: number | null;
  isActive?: boolean;
  comment?: string | null;
}

export interface CleanupCategory {
  id: string;
  tenantId: string;
  scope: CleanupCategoryScope | string;
  name: string;
  sortOrder: number;
  isHidden: boolean;
  isActive: boolean;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupCategoryCreateInput {
  scope: CleanupCategoryScope | string;
  name: string;
  sortOrder?: number;
  isHidden?: boolean;
  isActive?: boolean;
}

export interface CleanupCategoryUpdateInput {
  name?: string;
  sortOrder?: number;
  isHidden?: boolean;
  isActive?: boolean;
}

export interface CleanupAuditLog {
  id: string;
  tenantId: string;
  cleanupProjectId: string | null;
  userId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CleanupContextOptions {
  properties: CleanupContextOption[];
  projects: CleanupContextOption[];
  cases: CleanupContextOption[];
}

export interface CleanupEvidenceGps {
  lat: number;
  lon: number;
}

export interface CleanupEvidenceEntryImage {
  id: string;
  tenantId: string;
  cleanupEvidenceEntryId: string;
  storagePath: string;
  thumbnailPath: string | null;
  imageHash: string | null;
  originalName: string | null;
  sortOrder: number;
  imageUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupEvidenceEntry {
  id: string;
  tenantId: string;
  cleanupProjectId: string;
  entryType: CleanupEvidenceEntryType | string;
  sequence: number;
  entryNumber: string;
  category: string | null;
  description: string | null;
  comment: string | null;
  zone: string | null;
  count: number;
  risk: string | null;
  gps: CleanupEvidenceGps | null;
  createdDate: string | null;
  createdTime: string | null;
  imageCount: number;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
  images: CleanupEvidenceEntryImage[];
}

export interface CleanupEvidenceMap {
  id: string;
  tenantId: string;
  cleanupProjectId: string;
  rows: number;
  columns: number;
  zones: string[];
  sketch: string | null;
  caseName: string | null;
  address: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupEvidenceEntryCreateInput {
  entryType: CleanupEvidenceEntryType | string;
  category?: string | null;
  description?: string | null;
  comment?: string | null;
  zone?: string | null;
  count?: number;
  risk?: string | null;
  gps?: CleanupEvidenceGps | null;
  createdDate?: string | null;
  createdTime?: string | null;
  images?: Array<{
    file: File;
    imageHash?: string | null;
    originalName?: string | null;
  }>;
  metadata?: Record<string, unknown>;
}

export interface CleanupEvidenceEntryUpdateInput {
  category?: string | null;
  description?: string | null;
  comment?: string | null;
  zone?: string | null;
  count?: number;
  risk?: string | null;
  createdDate?: string | null;
  createdTime?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CleanupEvidenceMapUpsertInput {
  rows: number;
  columns: number;
  zones: string[];
  sketch?: string | null;
  caseName?: string | null;
  address?: string | null;
}

export interface LegacyCleanupImportItem {
  itemNumber?: number;
  category: string;
  action: CleanupAction;
  value?: number | null;
  comment?: string | null;
  condition?: string | null;
  note?: string | null;
  imageDataUrl?: string | null;
  capturedAt?: string;
  createdAt?: string;
  metadata?: Record<string, unknown>;
}

export interface LegacyCleanupImportCost {
  costType: CleanupCostType | string;
  amount: number;
  description?: string | null;
  incurredAt?: string;
}

export interface LegacyCleanupImportPayload {
  dryRun?: boolean;
  project: CleanupProjectCreateInput;
  items: LegacyCleanupImportItem[];
  costs?: LegacyCleanupImportCost[];
}

export interface CleanupImportResult {
  dryRun: boolean;
  projectId: string | null;
  importedItems: number;
  importedCosts: number;
  errors: Array<{ itemNumber?: number; message: string }>;
}
