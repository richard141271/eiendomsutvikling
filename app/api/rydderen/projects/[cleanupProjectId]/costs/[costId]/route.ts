import { NextResponse } from "next/server";
import { updateCleanupCost } from "@/src/modules/rydderen/services";

export async function PATCH(request: Request, { params }: { params: { cleanupProjectId: string; costId: string } }) {
  try {
    const body = await request.json();
    const cost = await updateCleanupCost(params.cleanupProjectId, params.costId, body);
    return NextResponse.json(cost);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke oppdatere regnskapslinje" },
      { status: 400 }
    );
  }
}
