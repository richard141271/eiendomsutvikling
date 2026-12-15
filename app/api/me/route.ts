import { createClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = createClient();
  const { data: { user: authUser } } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Returnerer kun den innloggede brukerens egen profil – aldri andre brukere.
  const user = await prisma.user.findUnique({
    where: { authId: authUser.id },
    select: { id: true, name: true, email: true, role: true },
  });

  return NextResponse.json({ user });
}
