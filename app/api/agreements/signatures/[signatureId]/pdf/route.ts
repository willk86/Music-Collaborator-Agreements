import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  downloadSignedPdf,
  uploadSignedPdf,
} from "@/lib/s3";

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

    let pdf: Buffer;

    try {
      pdf = await downloadSignedPdf(archivedPdf.storagePath);
    } catch (s3Error) {
      const privateDirectory = path.resolve(
        process.cwd(),
        "private"
      );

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

      try {
        pdf = await readFile(filePath);

        await uploadSignedPdf(
          archivedPdf.storagePath,
          pdf
        );
      } catch (localError) {
        console.error("S3 download failed:", s3Error);
        console.error("Local PDF migration failed:", localError);

        return NextResponse.json(
          { error: "Unable to retrieve signed PDF." },
          { status: 500 }
        );
      }
    }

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