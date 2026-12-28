import { NextResponse } from "next/server";
import { checkSystemHealth } from "@/lib/system/health";

export async function GET() {
  const report = await checkSystemHealth();
  return NextResponse.json(report);
}
