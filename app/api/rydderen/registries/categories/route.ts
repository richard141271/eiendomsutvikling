import { NextResponse } from "next/server";
import { createCleanupCategory, listCleanupCategories } from "@/src/modules/rydderen/services";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");
    const includeHidden = searchParams.get("includeHidden") === "1";
    const categories = await listCleanupCategories({ scope, includeHidden });
    return NextResponse.json(categories);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke hente kategorier" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const category = await createCleanupCategory(body);
    return NextResponse.json(category);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke opprette kategori" },
      { status: 400 }
    );
  }
}
