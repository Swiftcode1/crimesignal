import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import { fetchContextForUnit } from "@/lib/integrations/apify";
import {
  generateBrief,
  scoreContextRelevance,
} from "@/lib/integrations/openai";
import type { Brief, ContextItem } from "@/lib/types";

// POST { unitId } — fetches fresh context (if needed), scores, then asks
// OpenAI to produce a role-specific brief. Stores brief & returns it.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const unitId: string = body.unitId;
  if (!unitId) return NextResponse.json({ error: "unitId required" }, { status: 400 });

  const s = getStore();
  const incident = s.incidents.get(id);
  const unit = s.units.get(unitId);
  if (!incident || !unit) {
    return NextResponse.json({ error: "incident or unit not found" }, { status: 404 });
  }

  // Use existing context for this unitType if fresh, else refresh.
  // Long window for the demo because Apify actors can be slow/rate-limited.
  const FRESH_MS = 10 * 60_000;
  let context: ContextItem[] = s.context.filter(
    (c) => c.incidentId === id && c.unitType === unit.type
  );
  const stale =
    context.length === 0 ||
    Date.now() - new Date(context[0].fetchedAt).getTime() > FRESH_MS;

  if (stale) {
    const raw = await fetchContextForUnit(unit.type, incident);
    const scores = await scoreContextRelevance({
      unit,
      incident,
      items: raw,
    });
    const now = new Date().toISOString();
    const items: ContextItem[] = raw.map((r, i) => ({
      id: `ctx-${Date.now().toString(36)}-${i}`,
      incidentId: id,
      unitType: unit.type,
      type: r.type,
      source: r.source,
      title: r.title,
      content: r.content,
      relevanceScore: scores[i] ?? 0.5,
      fetchedAt: now,
      url: r.url,
    }));
    s.context = s.context.filter(
      (c) => !(c.incidentId === id && c.unitType === unit.type)
    );
    s.context.push(...items);
    context = items;
  }

  const notes = s.notes.filter((n) => n.incidentId === id);
  const sightings = s.sightings.filter((x) => x.incidentId === id);

  const payload = await generateBrief({
    unit,
    incident,
    context,
    sightings,
    notes,
  });

  const brief: Brief = {
    id: `brief-${Date.now().toString(36)}`,
    incidentId: id,
    unitId,
    unitType: unit.type,
    headline: payload.headline,
    summary: payload.summary,
    bullets: payload.bullets,
    voiceScript: payload.voiceScript,
    recommendedRoute: payload.recommendedRoute,
    contextSourceIds: context.map((c) => c.id),
    generatedAt: new Date().toISOString(),
  };
  // Replace any prior brief for this unit+incident
  s.briefs = s.briefs.filter(
    (b) => !(b.unitId === unitId && b.incidentId === id)
  );
  s.briefs.push(brief);
  addAudit({
    actor: "system",
    actorType: "system",
    action: "brief.generate",
    target: `${id}:${unitId}`,
    scalekitVerified: false,
    metadata: { unitType: unit.type, contextCount: context.length },
  });
  bump();
  return NextResponse.json(brief);
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(req.url);
  const unitId = url.searchParams.get("unitId");
  const s = getStore();
  const briefs = s.briefs.filter(
    (b) => b.incidentId === id && (!unitId || b.unitId === unitId)
  );
  return NextResponse.json(briefs);
}
