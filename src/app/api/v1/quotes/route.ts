import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { decryptText } from "@/lib/crypto";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "").toUpperCase();
  const type = (searchParams.get("type") || "").toUpperCase();
  const q = (searchParams.get("q") || "").trim();

  const where: Record<string, unknown> = {};
  if (status && status !== "ALL") {
    if (status === "APPROVED") {
      where.status = { in: ["APPROVED", "COMPLETED"] };
    } else {
      where.status = status;
    }
  }
  if (type && ["QUOTATION", "ORDER"].includes(type)) {
    where.type = type;
  }
  if (q) {
    where.OR = [
      { referenceCode: { contains: q } },
      { lead: { firmName: { contains: q } } },
      { lead: { contactName: { contains: q } } },
      { lead: { phone: { contains: q } } },
    ];
  }

  const [quotes, counts, settings] = await Promise.all([
    prisma.quotationOrOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        lead: {
          select: {
            id: true,
            firmName: true,
            contactName: true,
            billingName: true,
            phone: true,
            deliveryAddress: true,
            city: true,
            gstinEncrypted: true,
          },
        },
        owner: { select: { id: true, name: true } },
        items: { orderBy: { id: "asc" } },
      },
    }),
    prisma.quotationOrOrder.groupBy({
      by: ["status"],
      _count: { status: true },
    }),
    prisma.appSetting.findUnique({ where: { id: "default" } }),
  ]);

  const countMap: Record<string, number> = {
    DRAFT: 0,
    SENT: 0,
    APPROVED: 0,
    COMPLETED: 0,
    LOST: 0,
  };
  for (const row of counts) {
    countMap[row.status] = row._count.status;
  }

  return NextResponse.json({
    quotes: quotes.map((qt) => ({
      ...qt,
      lead: {
        ...qt.lead,
        gstin: qt.lead.gstinEncrypted ? decryptText(qt.lead.gstinEncrypted) : "",
        gstinEncrypted: undefined,
      },
    })),
    counts: {
      DRAFT: countMap.DRAFT,
      SENT: countMap.SENT,
      APPROVED: countMap.APPROVED + countMap.COMPLETED,
      LOST: countMap.LOST,
      ALL: Object.values(countMap).reduce((a, b) => a + b, 0),
    },
    companyName: settings?.companyName || "CallSync CRM",
  });
}
