import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import type { DispatchNote } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  return NextResponse.json(s.notes.filter((n) => n.incidentId === id));
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const text = String(body.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "text required" }, { status: 400 });
  const note: DispatchNote = {
    id: `note-${Date.now().toString(36)}`,
    incidentId: id,
    text,
    author: body.author ?? "dispatcher",
    timestamp: new Date().toISOString(),
  };
  const s = getStore();
  s.notes.push(note);
  const inc = s.incidents.get(id);
  if (inc) inc.updatedAt = note.timestamp;
  addAudit({
    actor: note.author,
    actorType: note.author === "dispatcher" ? "dispatcher" : "unit",
    action: "note.add",
    target: id,
    scalekitVerified: false,
    metadata: { preview: text.slice(0, 80) },
  });
  bump();
  return NextResponse.json(note, { status: 201 });
}
