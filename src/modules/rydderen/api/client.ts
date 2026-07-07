import type {
  CleanupAuditLog,
  CleanupCategory,
  CleanupCategoryCreateInput,
  CleanupCategoryUpdateInput,
  CleanupCompany,
  CleanupCompanyCreateInput,
  CleanupCompanyUpdateInput,
  CleanupCost,
  CleanupCostCreateInput,
  CleanupCostUpdateInput,
  CleanupEvidenceEntry,
  CleanupEvidenceMap,
  CleanupEvidenceMapUpsertInput,
  CleanupEvidenceEntryUpdateInput,
  CleanupImportResult,
  CleanupItem,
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

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const responseText = await response.text();
    try {
      const payload = JSON.parse(responseText);
      throw new Error(payload.error || payload.message || `Request failed (${response.status})`);
    } catch {
      const cleaned = responseText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      throw new Error(cleaned || `Request failed (${response.status})`);
    }
  }

  return response.json();
}

export const cleanupApiClient = {
  listProjects(query?: { contextType?: string | null; contextId?: string | null }) {
    const params = new URLSearchParams();
    if (query?.contextType) params.set("contextType", query.contextType);
    if (query?.contextId) params.set("contextId", query.contextId);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return request<CleanupProject[]>(`/api/rydderen/projects${suffix}`);
  },
  createProject(body: CleanupProjectCreateInput) {
    return request<CleanupProject>("/api/rydderen/projects", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  getProject(cleanupProjectId: string) {
    return request<CleanupProject>(`/api/rydderen/projects/${cleanupProjectId}`);
  },
  updateProject(cleanupProjectId: string, body: CleanupProjectUpdateInput) {
    return request<CleanupProject>(`/api/rydderen/projects/${cleanupProjectId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  deleteProject(cleanupProjectId: string) {
    return request<{ success: boolean }>(`/api/rydderen/projects/${cleanupProjectId}`, {
      method: "DELETE",
    });
  },
  listItems(cleanupProjectId: string, query?: { action?: string | null }) {
    const params = new URLSearchParams();
    if (query?.action) params.set("action", query.action);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return request<CleanupItem[]>(`/api/rydderen/projects/${cleanupProjectId}/items${suffix}`);
  },
  uploadCapturedItem(cleanupProjectId: string, formData: FormData) {
    return request<CleanupItem>(`/api/rydderen/projects/${cleanupProjectId}/items/upload`, {
      method: "POST",
      body: formData,
    });
  },
  updateItem(cleanupProjectId: string, itemId: string, body: CleanupItemUpdateInput) {
    return request<CleanupItem>(`/api/rydderen/projects/${cleanupProjectId}/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  listCosts(cleanupProjectId: string) {
    return request<CleanupCost[]>(`/api/rydderen/projects/${cleanupProjectId}/costs`);
  },
  createCost(cleanupProjectId: string, body: CleanupCostCreateInput) {
    return request<CleanupCost>(`/api/rydderen/projects/${cleanupProjectId}/costs`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updateCost(cleanupProjectId: string, costId: string, body: CleanupCostUpdateInput) {
    return request<CleanupCost>(`/api/rydderen/projects/${cleanupProjectId}/costs/${costId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  getReport(cleanupProjectId: string) {
    return request<CleanupReportSummary>(`/api/rydderen/projects/${cleanupProjectId}/report`);
  },
  listAuditLogs(cleanupProjectId: string) {
    return request<CleanupAuditLog[]>(`/api/rydderen/projects/${cleanupProjectId}/audit`);
  },
  listCompanies() {
    return request<CleanupCompany[]>("/api/rydderen/registries/companies");
  },
  createCompany(body: CleanupCompanyCreateInput) {
    return request<CleanupCompany>("/api/rydderen/registries/companies", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updateCompany(companyId: string, body: CleanupCompanyUpdateInput) {
    return request<CleanupCompany>(`/api/rydderen/registries/companies/${companyId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  listPeople() {
    return request<CleanupPersonRegistry[]>("/api/rydderen/registries/people");
  },
  createPerson(body: CleanupPersonCreateInput) {
    return request<CleanupPersonRegistry>("/api/rydderen/registries/people", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updatePerson(personId: string, body: CleanupPersonUpdateInput) {
    return request<CleanupPersonRegistry>(`/api/rydderen/registries/people/${personId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  listCategories(query?: { scope?: string | null; includeHidden?: boolean }) {
    const params = new URLSearchParams();
    if (query?.scope) params.set("scope", query.scope);
    if (query?.includeHidden) params.set("includeHidden", "1");
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return request<CleanupCategory[]>(`/api/rydderen/registries/categories${suffix}`);
  },
  createCategory(body: CleanupCategoryCreateInput) {
    return request<CleanupCategory>("/api/rydderen/registries/categories", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updateCategory(categoryId: string, body: CleanupCategoryUpdateInput) {
    return request<CleanupCategory>(`/api/rydderen/registries/categories/${categoryId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  listDocumentationEntries(cleanupProjectId: string) {
    return request<CleanupEvidenceEntry[]>(`/api/rydderen/projects/${cleanupProjectId}/documentation/entries`);
  },
  createDocumentationEntry(cleanupProjectId: string, formData: FormData) {
    return request<CleanupEvidenceEntry>(`/api/rydderen/projects/${cleanupProjectId}/documentation/entries`, {
      method: "POST",
      body: formData,
    });
  },
  updateDocumentationEntry(cleanupProjectId: string, entryId: string, body: CleanupEvidenceEntryUpdateInput) {
    return request<CleanupEvidenceEntry>(`/api/rydderen/projects/${cleanupProjectId}/documentation/entries/${entryId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  uploadDocumentationEntryImage(cleanupProjectId: string, entryId: string, formData: FormData) {
    return request<CleanupEvidenceEntry>(`/api/rydderen/projects/${cleanupProjectId}/documentation/entries/${entryId}/images`, {
      method: "POST",
      body: formData,
    });
  },
  getDocumentationMap(cleanupProjectId: string) {
    return request<CleanupEvidenceMap | null>(`/api/rydderen/projects/${cleanupProjectId}/documentation/map`);
  },
  generateDocumentationReport(cleanupProjectId: string, body?: { search?: string }) {
    return request<{ url: string; fileName?: string; attachments?: Array<{ title: string; url: string }> }>(
      `/api/rydderen/projects/${cleanupProjectId}/documentation/report`,
      {
        method: "POST",
        body: JSON.stringify(body || {}),
      }
    );
  },
  upsertDocumentationMap(cleanupProjectId: string, body: CleanupEvidenceMapUpsertInput) {
    return request<CleanupEvidenceMap>(`/api/rydderen/projects/${cleanupProjectId}/documentation/map`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },
  importLegacyPayload(body: LegacyCleanupImportPayload) {
    return request<CleanupImportResult>("/api/rydderen/import", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};
