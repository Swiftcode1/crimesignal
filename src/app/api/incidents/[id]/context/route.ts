import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import { fetchContextForUnit } from "@/lib/integrations/apify";
import { scoreContextRelevance } from "@/lib/integrations/openai";
import type { ContextItem, UnitType } from "@/lib/types";

// POST { unitType } — runs Apify actors for that unit type, scores with OpenAI,
// stores ContextItems against the incident.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const unitType: UnitType = body.unitType ?? "ground";
  const s = getStore();
  const incident = s.incidents.get(id);
  if (!incident) return NextResponse.json({ error: "not found" }, { status: 404 });

  const raw = await fetchContextForUnit(unitType, incident);
  const fakeUnit = {
    id: "score",
    callsign: "scorer",
    type: unitType,
    location: incident.location,
    status: "available" as const,
    lastUpdated: new Date().toISOString(),
  };
  const scores = await scoreContextRelevance({
    unit: fakeUnit,
    incident,
    items: raw,
  });

  // Remove previous context for this incident+unitType, then add fresh
  s.context = s.context.filter(
    (c) => !(c.incidentId === id && c.unitType === unitType)
  );

  const now = new Date().toISOString();
  const items: ContextItem[] = raw.map((r, i) => ({
    id: `ctx-${Date.now().toString(36)}-${i}`,
    incidentId: id,
    unitType,
    type: r.type,
    source: r.source,
    title: r.title,
    content: r.content,
    relevanceScore: scores[i] ?? 0.5,
    fetchedAt: now,
    url: r.url,
  }));
  s.context.push(...items);
  addAudit({
    actor: "system",
    actorType: "system",
    action: "context.fetch",
    target: id,
    scalekitVerified: false,
    metadata: { unitType, count: items.length },
  });
  bump();
  return NextResponse.json(items);
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(req.url);
  const unitType = url.searchParams.get("unitType") as UnitType | null;
  const s = getStore();
  const items = s.context.filter(
    (c) => c.incidentId === id && (!unitType || c.unitType === unitType)
  );
  return NextResponse.json(items);
}
