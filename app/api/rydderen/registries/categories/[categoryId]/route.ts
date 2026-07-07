import { NextResponse } from "next/server";
import { updateCleanupCategory } from "@/src/modules/rydderen/services";

export async function PATCH(request: Request, { params }: { params: { categoryId: string } }) {
  try {
    const body = await request.json();
    const category = await updateCleanupCategory(params.categoryId, body);
    return NextResponse.json(category);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke oppdatere kategori" },
      { status: 400 }
    );
  }
}
