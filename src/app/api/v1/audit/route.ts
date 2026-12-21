import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return forbiddenResponse("Only admins and managers can view audit logs.");
  }

  const [auditLogs, corrections] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.correctionLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        user: { select: { name: true, email: true } },
        callRecord: { select: { phoneNumber: true, intent: true } },
      },
    }),
  ]);

  return NextResponse.json({ auditLogs, corrections });
}
