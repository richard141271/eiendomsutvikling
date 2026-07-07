import { NextResponse } from "next/server";
import { updateCleanupPerson } from "@/src/modules/rydderen/services";

export async function PATCH(request: Request, { params }: { params: { personId: string } }) {
  try {
    const body = await request.json();
    const person = await updateCleanupPerson(params.personId, body);
    return NextResponse.json(person);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke oppdatere person" },
      { status: 400 }
    );
  }
}
