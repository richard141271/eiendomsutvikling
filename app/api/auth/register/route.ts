import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

// Roller en bruker kan velge selv ved registrering. Privilegerte roller
// (ADMIN, MANAGER) kan aldri tildeles gjennom dette endepunktet.
const SELF_REGISTER_ROLES = ["OWNER", "TENANT"] as const;

const registerSchema = z.object({
  id: z.string().uuid("Ugyldig bruker-id"),
  name: z.string().min(1, "Navn er påkrevd"),
  role: z.enum(SELF_REGISTER_ROLES).optional(),
  phone: z.string().nullish(),
  address: z.string().nullish(),
  postalCode: z.string().nullish(),
  city: z.string().nullish(),
  hasTenantCertificate: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ugyldig data", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { id, name, role, phone, address, postalCode, city, hasTenantCertificate } = parsed.data;

    // Identiteten (id + e-post) hentes ALLTID fra den faktiske auth-brukeren,
    // aldri fra det klienten sender inn. Dette hindrer at noen kan oppgi en
    // annen persons e-post eller påberope seg en fremmed auth-id.
    const admin = createAdminClient();
    const { data: authData, error: authError } = await admin.auth.admin.getUserById(id);
    const authUser = authData?.user;

    if (authError || !authUser || !authUser.email) {
      return NextResponse.json({ error: "Ugyldig bruker" }, { status: 401 });
    }

    const email = authUser.email.toLowerCase();

    // En auth-identitet kan bare knyttes til én brukerprofil.
    const alreadyLinked = await prisma.user.findUnique({ where: { authId: id } });
    if (alreadyLinked) {
      return NextResponse.json({ error: "Brukeren er allerede registrert" }, { status: 409 });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });

    let user;

    if (existingUser) {
      // Kun inviterte leietakere (TENANT uten koblet auth-id) kan kobles til.
      // En konto som allerede er knyttet til en annen identitet, eller som har
      // en privilegert rolle, kan aldri overtas via offentlig registrering.
      if (existingUser.authId && existingUser.authId !== id) {
        return NextResponse.json({ error: "Denne e-postadressen er allerede i bruk" }, { status: 409 });
      }

      if (!existingUser.authId && existingUser.role !== "TENANT") {
        return NextResponse.json({ error: "Denne e-postadressen kan ikke registreres" }, { status: 409 });
      }

      user = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          authId: id,
          name: name || existingUser.name,
          phone: phone ?? existingUser.phone,
          address: address ?? existingUser.address,
          postalCode: postalCode ?? existingUser.postalCode,
          city: city ?? existingUser.city,
          hasTenantCertificate: hasTenantCertificate ?? existingUser.hasTenantCertificate,
          // Rollen beholdes fra eksisterende profil og kan ikke endres av klienten.
        },
      });
    } else {
      user = await prisma.user.create({
        data: {
          authId: id,
          email,
          name,
          phone: phone ?? null,
          address: address ?? null,
          postalCode: postalCode ?? null,
          city: city ?? null,
          hasTenantCertificate: hasTenantCertificate ?? false,
          role: role ?? "OWNER",
        },
      });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Feil ved opprettelse av bruker" },
      { status: 500 }
    );
  }
}
