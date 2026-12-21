import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { getMimeType, readAudioFile, sanitizeAudioFilename } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { filename } = await context.params;
  const safe = sanitizeAudioFilename(filename);
  if (!safe) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  // Look up call record to know whether audio is encrypted at rest
  const call = await prisma.callRecord.findFirst({
    where: { audioUrl: `/api/audio/${safe}` },
    select: { audioEncrypted: true },
  });

  const buffer = readAudioFile(safe, Boolean(call?.audioEncrypted));
  if (!buffer) {
    return NextResponse.json({ error: "Audio file not found" }, { status: 404 });
  }

  const total = buffer.length;
  const contentType = getMimeType(safe);
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = Math.min(total - 1, Math.max(0, parseInt(match[1], 10)));
      const end = match[2]
        ? Math.min(total - 1, parseInt(match[2], 10))
        : total - 1;
      const chunk = buffer.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(chunk), {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunk.length),
          "Cache-Control": "private, max-age=3600",
        },
      });
    }
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
