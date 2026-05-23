import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export async function GET() {
  const s = getStore();
  return NextResponse.json(s.audit.slice(-100).reverse());
}
