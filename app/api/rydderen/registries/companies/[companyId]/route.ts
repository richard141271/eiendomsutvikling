import { NextResponse } from "next/server";
import { updateCleanupCompany } from "@/src/modules/rydderen/services";

export async function PATCH(request: Request, { params }: { params: { companyId: string } }) {
  try {
    const body = await request.json();
    const company = await updateCleanupCompany(params.companyId, body);
    return NextResponse.json(company);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke oppdatere firma" },
      { status: 400 }
    );
  }
}
