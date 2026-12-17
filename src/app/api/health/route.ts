import { NextResponse } from "next/server";
import { sqlite } from "@/db";

export async function GET() {
  try {
    sqlite.prepare("SELECT 1").get();
    return NextResponse.json({
      status: "ok",
      service: "folio",
      timestamp: Date.now(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: String(err) },
      { status: 500 }
    );
  }
}
