import { NextResponse } from "next/server";
import { createCleanupCompany, listCleanupCompanies } from "@/src/modules/rydderen/services";

export async function GET() {
  try {
    const companies = await listCleanupCompanies();
    return NextResponse.json(companies);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke hente firmaer" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const company = await createCleanupCompany(body);
    return NextResponse.json(company);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke opprette firma" },
      { status: 400 }
    );
  }
}
