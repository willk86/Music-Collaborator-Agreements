
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      error:
        "PDF downloads are available only through the secure signing process.",
    },
    { status: 410 }
  );
}
