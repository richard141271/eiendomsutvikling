import { NextResponse } from "next/server";
import { listCleanupAuditLogs } from "@/src/modules/rydderen/services";

export async function GET(_: Request, { params }: { params: { cleanupProjectId: string } }) {
  try {
    const logs = await listCleanupAuditLogs(params.cleanupProjectId);
    return NextResponse.json(logs);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke hente historikk" },
      { status: 400 }
    );
  }
}
