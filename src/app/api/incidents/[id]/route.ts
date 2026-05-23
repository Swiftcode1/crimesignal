import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  const inc = s.incidents.get(id);
  if (!inc) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(inc);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  const inc = s.incidents.get(id);
  if (!inc) return NextResponse.json({ error: "not found" }, { status: 404 });
  const body = await req.json();
  const updated = {
    ...inc,
    ...body,
    id: inc.id,
    updatedAt: new Date().toISOString(),
  };
  s.incidents.set(id, updated);
  addAudit({
    actor: "dispatcher",
    actorType: "dispatcher",
    action: "incident.update",
    target: id,
    scalekitVerified: false,
    metadata: { changed: Object.keys(body) },
  });
  bump();
  return NextResponse.json(updated);
}
