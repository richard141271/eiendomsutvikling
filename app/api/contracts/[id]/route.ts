import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({ where: { authId: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contract = await prisma.leaseContract.findUnique({
      where: { id: params.id },
      include: {
        unit: { include: { property: true } },
        tenant: true
      }
    });

    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const isTenant = contract.tenantId === dbUser.id;
    const isOwner = contract.unit.property.ownerId === dbUser.id;
    const isAdmin = dbUser.role === "ADMIN";

    if (!isTenant && !isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(contract);
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({ where: { authId: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contract = await prisma.leaseContract.findUnique({
      where: { id: params.id },
      include: { unit: { include: { property: true } } }
    });

    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const isOwner = contract.unit.property.ownerId === dbUser.id;
    const isAdmin = dbUser.role === "ADMIN";

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { startDate, endDate, rentAmount, depositAmount } = body;

    const updated = await prisma.leaseContract.update({
      where: { id: params.id },
      data: {
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : null, // Allow clearing end date
        rentAmount: rentAmount ? Number(rentAmount) : undefined,
        depositAmount: depositAmount ? Number(depositAmount) : undefined,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Update error", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
