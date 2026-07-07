import { NextResponse } from "next/server";
import { createCleanupPerson, listCleanupPeople } from "@/src/modules/rydderen/services";

export async function GET() {
  try {
    const people = await listCleanupPeople();
    return NextResponse.json(people);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke hente personer" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const person = await createCleanupPerson(body);
    return NextResponse.json(person);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kunne ikke opprette person" },
      { status: 400 }
    );
  }
}
