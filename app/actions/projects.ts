"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createEvidenceItemForEntry, ensureEvidenceItems } from "@/app/actions/evidence";
import {
  getProject as getProjectLib,
  assertProjectAccess,
  projectAccessWhere,
  getCurrentDbUser,
  canAccessProject,
} from "@/lib/data/project";

// --- Project CRUD ---

export async function createProject(data: {
  title: string;
  description?: string;
  propertyId?: string;
  unitId?: string;
  customPropertyName?: string;
  reportType?: string;
  counterparty?: string;
  caseSubject?: string;
  caseStartDate?: Date;
  caseEndDate?: Date;
  category?: string;
}) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) throw new Error("Unauthorized");

  // Eier av prosjektet = den som oppretter det. Verifiser evt. koblet eiendom/enhet.
  if (data.propertyId) {
    const property = await prisma.property.findUnique({
      where: { id: data.propertyId },
      select: { ownerId: true },
    });
    if (!property || (property.ownerId !== dbUser.id && dbUser.role !== "ADMIN")) {
      throw new Error("Forbidden");
    }
  }
  if (data.unitId) {
    const unit = await prisma.unit.findUnique({
      where: { id: data.unitId },
      select: { property: { select: { ownerId: true } } },
    });
    if (!unit || (unit.property.ownerId !== dbUser.id && dbUser.role !== "ADMIN")) {
      throw new Error("Forbidden");
    }
  }

  const project = await prisma.project.create({
    data: {
      title: data.title,
      description: data.description,
      propertyId: data.propertyId,
      unitId: data.unitId,
      customPropertyName: data.customPropertyName,
      reportType: data.reportType || "STANDARD",
      counterparty: data.counterparty,
      caseSubject: data.caseSubject,
      caseStartDate: data.caseStartDate,
      caseEndDate: data.caseEndDate,
      category: data.category,
      ownerId: dbUser.id,
    },
  });

  revalidatePath("/projects");
  if (data.propertyId) {
    revalidatePath(`/properties/${data.propertyId}`);
  }
  if (data.unitId) revalidatePath(`/units/${data.unitId}`);

  return project;
}

export async function getProjects(filter?: { status?: string; propertyId?: string }) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) throw new Error("Unauthorized");

  const where: any = { ...projectAccessWhere(dbUser) };
  if (filter?.status) where.status = filter.status;
  if (filter?.propertyId) where.propertyId = filter.propertyId;

  return await prisma.project.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      property: { select: { name: true } },
      unit: { select: { name: true, unitNumber: true } },
      _count: {
        select: { entries: true, tasks: true },
      },
    },
  });
}

export async function getProject(id: string) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) throw new Error("Unauthorized");

  const access = await prisma.project.findUnique({
    where: { id },
    select: { ownerId: true },
  });
  if (!canAccessProject(access, dbUser)) return null;

  return getProjectLib(id);
}

export async function updateProject(id: string, data: {
  title?: string;
  description?: string;
  reportType?: string;
  counterparty?: string;
  caseSubject?: string;
  caseStartDate?: Date;
  caseEndDate?: Date;
  category?: string;
}) {
  await assertProjectAccess(id);

  const project = await prisma.project.update({
    where: { id },
    data,
  });

  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  
  return project;
}

export async function archiveProject(id: string) {
  await assertProjectAccess(id);

  await prisma.project.update({
    where: { id },
    data: { status: "ARCHIVED" },
  });
  revalidatePath("/projects");
  revalidatePath(`/projects/${id}`);
}

// --- Entries ---

export async function addProjectEntry(data: {
  projectId: string;
  type: "NOTE" | "IMAGE" | "MEASUREMENT" | "DOCUMENT";
  content?: string;
  imageUrl?: string;
  includeInReport?: boolean;
}) {
  await assertProjectAccess(data.projectId);

  const entry = await prisma.projectEntry.create({
    data: {
      projectId: data.projectId,
      type: data.type,
      content: data.content,
      imageUrl: data.imageUrl,
      includeInReport: data.includeInReport ?? false,
    },
  });

  // Automatically create evidence item if applicable
  await createEvidenceItemForEntry(entry);

  revalidatePath(`/projects/${data.projectId}`);
  return entry;
}

export async function addProjectEntries(data: {
  projectId: string;
  type: "NOTE" | "IMAGE" | "MEASUREMENT" | "DOCUMENT";
  content?: string;
  imageUrls: string[];
  includeInReport?: boolean;
}) {
  await assertProjectAccess(data.projectId);

  const entriesData = data.imageUrls.map(url => ({
    projectId: data.projectId,
    type: data.type,
    content: data.content,
    imageUrl: url,
    includeInReport: data.includeInReport ?? false,
  }));

  const count = await prisma.projectEntry.createMany({
    data: entriesData,
  });

  // Ensure evidence items are created for all new entries
  await ensureEvidenceItems(data.projectId);

  revalidatePath(`/projects/${data.projectId}`);
  return count;
}

export async function updateProjectEntry(entryId: string, data: { content?: string, rotation?: number }) {
  const entry = await prisma.projectEntry.findUnique({
    where: { id: entryId },
    include: { project: true }
  });

  if (!entry) throw new Error("Entry not found");

  const user = await assertProjectAccess(entry.projectId);

  // Create Audit Log
  const changes = [];
  if (data.content !== undefined && data.content !== entry.content) changes.push("content");
  if (data.rotation !== undefined && data.rotation !== entry.rotation) changes.push("rotation");

  if (changes.length > 0) {
    await prisma.projectAuditLog.create({
      data: {
        projectId: entry.projectId,
        userId: user.id,
        action: "EDIT",
        entityType: entry.type,
        entityId: entry.id,
        details: `Edited ${entry.type.toLowerCase()} (${changes.join(", ")}).`,
      }
    });
  }

  const updateData: any = {};
  if (data.content !== undefined) updateData.content = data.content;
  if (data.rotation !== undefined) updateData.rotation = data.rotation;

  const updatedEntry = await prisma.projectEntry.update({
    where: { id: entryId },
    data: updateData,
  });

  revalidatePath(`/projects/${entry.projectId}`);
  return updatedEntry;
}

export async function deleteProjectEntry(entryId: string) {
  const entry = await prisma.projectEntry.findUnique({
    where: { id: entryId },
    include: { project: true }
  });

  if (!entry) throw new Error("Entry not found");

  const user = await assertProjectAccess(entry.projectId);

  // Create Audit Log
  await prisma.projectAuditLog.create({
    data: {
      projectId: entry.projectId,
      userId: user.id,
      action: "DELETE",
      entityType: entry.type,
      entityId: entry.id,
      details: `Deleted ${entry.type.toLowerCase()}: ${entry.content?.substring(0, 50) || "Image"}`,
    }
  });

  // Soft-delete associated evidence item to preserve numbering history
  // We use updateMany as there's no unique constraint on originalEntryId, though logic dictates 1:1
  await (prisma as any).evidenceItem.updateMany({
    where: { 
      projectId: entry.projectId, 
      originalEntryId: entryId 
    },
    data: { deletedAt: new Date() }
  });

  await prisma.projectEntry.delete({
    where: { id: entryId },
  });

  console.log("deleteProjectEntry", { entryId, projectId: entry.projectId });

  revalidatePath(`/projects/${entry.projectId}`);
}

export async function getProjectAuditLogs(projectId: string) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return [];

  const access = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (!canAccessProject(access, dbUser)) return [];

  return await prisma.projectAuditLog.findMany({
    where: { projectId },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function toggleEntryReportStatus(entryId: string, include: boolean) {
  const entry = await prisma.projectEntry.findUnique({
    where: { id: entryId },
    select: { projectId: true },
  });
  if (!entry) throw new Error("Entry not found");

  await assertProjectAccess(entry.projectId);

  await prisma.projectEntry.update({
    where: { id: entryId },
    data: { includeInReport: include },
  });

  console.log("toggleEntryReportStatus", { entryId, include, projectId: entry.projectId });

  revalidatePath(`/projects/${entry.projectId}`);
}

// --- Tasks ---

export async function addProjectTask(projectId: string, task: string) {
  await assertProjectAccess(projectId);

  const newTask = await prisma.projectTask.create({
    data: {
      projectId,
      task,
    },
  });

  revalidatePath(`/projects/${projectId}`);
  return newTask;
}

export async function toggleProjectTask(taskId: string, done: boolean) {
  const existing = await prisma.projectTask.findUnique({
    where: { id: taskId },
    select: { projectId: true },
  });
  if (!existing) throw new Error("Task not found");

  await assertProjectAccess(existing.projectId);

  const task = await prisma.projectTask.update({
    where: { id: taskId },
    data: { done },
  });

  console.log("toggleProjectTask", { taskId, done, projectId: task.projectId });

  revalidatePath(`/projects/${task.projectId}`);
}

export async function deleteProjectTask(taskId: string) {
  const task = await prisma.projectTask.findUnique({
    where: { id: taskId },
  });

  if (!task) throw new Error("Task not found");

  await assertProjectAccess(task.projectId);

  await prisma.projectTask.delete({
    where: { id: taskId },
  });

  console.log("deleteProjectTask", { taskId, projectId: task.projectId });

  revalidatePath(`/projects/${task.projectId}`);
}
