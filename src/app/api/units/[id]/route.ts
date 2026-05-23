import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  const u = s.units.get(id);
  if (!u) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(u);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  const u = s.units.get(id);
  if (!u) return NextResponse.json({ error: "not found" }, { status: 404 });
  const body = await req.json();
  const updated = {
    ...u,
    ...body,
    id: u.id,
    lastUpdated: new Date().toISOString(),
  };
  s.units.set(id, updated);
  addAudit({
    actor: "dispatcher",
    actorType: "dispatcher",
    action: "unit.update",
    target: id,
    scalekitVerified: false,
    metadata: { changed: Object.keys(body) },
  });
  bump();
  return NextResponse.json(updated);
}
