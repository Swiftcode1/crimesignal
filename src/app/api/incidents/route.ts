import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import type { Incident } from "@/lib/types";

export async function GET() {
  const s = getStore();
  return NextResponse.json(Array.from(s.incidents.values()));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const id = `inc-${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  const incident: Incident = {
    id,
    title: body.title ?? "Untitled incident",
    type: body.type ?? "general",
    description: body.description ?? "",
    location: body.location ?? { lat: 37.7749, lng: -122.4194 },
    address: body.address ?? "",
    severity: body.severity ?? "medium",
    status: "active",
    createdAt: now,
    updatedAt: now,
    assignedUnitIds: body.assignedUnitIds ?? [],
    suspectDescription: body.suspectDescription,
  };
  const s = getStore();
  s.incidents.set(id, incident);
  addAudit({
    actor: "dispatcher",
    actorType: "dispatcher",
    action: "incident.create",
    target: id,
    scalekitVerified: false,
  });
  bump();
  return NextResponse.json(incident, { status: 201 });
}
