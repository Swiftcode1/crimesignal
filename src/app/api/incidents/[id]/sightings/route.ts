import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import type { Sighting } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  return NextResponse.json(s.sightings.filter((x) => x.incidentId === id));
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const sighting: Sighting = {
    id: `sight-${Date.now().toString(36)}`,
    incidentId: id,
    description: body.description ?? "Possible suspect spotted",
    location: body.location ?? { lat: 37.7749, lng: -122.4194 },
    source: body.source ?? "civilian",
    timestamp: new Date().toISOString(),
  };
  const s = getStore();
  s.sightings.push(sighting);
  const inc = s.incidents.get(id);
  if (inc) inc.updatedAt = sighting.timestamp;
  addAudit({
    actor: body.author ?? "dispatcher",
    actorType: body.author && body.author !== "dispatcher" ? "unit" : "dispatcher",
    action: "sighting.add",
    target: id,
    scalekitVerified: false,
    metadata: { source: sighting.source },
  });
  bump();
  return NextResponse.json(sighting, { status: 201 });
}
