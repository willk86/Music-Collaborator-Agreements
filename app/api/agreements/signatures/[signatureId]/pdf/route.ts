
import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    signatureId: string;
  }>;
};

export async function GET(
  request: Request,
  context: RouteContext
) {
  try {
    const { signatureId } = await context.params;

    const archivedPdf = await prisma.signedAgreementPdf.findUnique({
      where: {
        signatureId,
      },
    });

    if (!archivedPdf) {
      return NextResponse.json(
        { error: "Signed PDF not found." },
        { status: 404 }
      );
    }

    const privateDirectory = path.resolve(process.cwd(), "private");
    const filePath = path.resolve(
      privateDirectory,
      archivedPdf.storagePath
    );

    if (!filePath.startsWith(privateDirectory + path.sep)) {
      return NextResponse.json(
        { error: "Invalid file path." },
        { status: 400 }
      );
    }

    const pdf = await readFile(filePath);

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
          archivedPdf.fileName
        )}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Signed PDF download error:", error);

    return NextResponse.json(
      { error: "Unable to download signed PDF." },
      { status: 500 }
    );
  }
}
