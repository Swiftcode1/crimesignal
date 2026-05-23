import OpenAI from "openai";
import type {
  ContextItem,
  DispatchNote,
  Incident,
  Sighting,
  Unit,
} from "../types";

const client = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

export function openaiConfigured() {
  return !!client;
}

type BriefPayload = {
  headline: string;
  summary: string;
  bullets: string[];
  voiceScript: string;
  recommendedRoute: string;
};

const UNIT_GUIDANCE: Record<Unit["type"], string> = {
  ground:
    "Ground patrol car. Prioritize ground-route guidance, traffic blockages, witness sightings, and on-foot suspect direction. Mention nearby cross streets.",
  air:
    "Air unit (helicopter). Skip traffic. Emphasize aerial visibility, weather, wind, ceiling, and last-known suspect heading. Provide a search vector.",
  coast:
    "Coast Guard vessel. Skip ground traffic. Emphasize sea state, wind, tide, visibility, vessel description, persons aboard, and recommended approach angle.",
  motorcycle:
    "Motorcycle unit. Can lane-split — prefer faster but congested routes if they cut response time. Highlight gaps in traffic and lane-split corridors.",
  misc:
    "Specialized unit (K9, SWAT, EOD, etc.). Mix all relevant context; emphasize what enables the unit's specialty.",
};

export async function generateBrief(input: {
  unit: Unit;
  incident: Incident;
  context: ContextItem[];
  sightings: Sighting[];
  notes: DispatchNote[];
}): Promise<BriefPayload> {
  const { unit, incident, context, sightings, notes } = input;

  if (!client) {
    return fallbackBrief(input);
  }

  const contextSummary = context
    .slice(0, 8)
    .map(
      (c, i) =>
        `(${i + 1}) [${c.type} | ${c.source} | score=${c.relevanceScore.toFixed(
          2
        )}] ${c.title} — ${c.content}`
    )
    .join("\n");

  const sightingSummary =
    sightings.length === 0
      ? "No confirmed sightings yet."
      : sightings
          .map(
            (s) =>
              `[${s.source} @ ${s.timestamp}] (${s.location.lat.toFixed(
                4
              )}, ${s.location.lng.toFixed(4)}) — ${s.description}`
          )
          .join("\n");

  const notesSummary =
    notes.length === 0
      ? "No dispatcher notes."
      : notes.map((n) => `[${n.author} @ ${n.timestamp}] ${n.text}`).join("\n");

  const sys = `You are CrimeSignal, an AI dispatch brief generator for emergency response units.
You produce role-specific, concise, voice-ready briefs.

UNIT TYPE GUIDANCE: ${UNIT_GUIDANCE[unit.type]}

You MUST return a single flat JSON object with EXACTLY these top-level keys and types:
{
  "headline": string,             // short, all-caps severity prefix + incident, e.g. "CRITICAL — Armed robbery"
  "summary": string,              // 1-2 sentences, plain text, what the unit needs to know
  "bullets": string[],            // 3-5 bullets, each ≤ 14 words
  "voiceScript": string,          // ≤ 60 words, natural radio cadence, no markdown, no bullet symbols
  "recommendedRoute": string      // one sentence, plain language route or approach vector
}
Do NOT nest these under any other key. Do NOT add extra keys.

Other rules:
- Be terse. Officer dashboards have very little space.
- If unit type is air or coast, DO NOT mention road traffic.
- If unit type is motorcycle, treat moderate traffic as opportunity (lane-split).`;

  const user = `INCIDENT
id: ${incident.id}
title: ${incident.title}
type: ${incident.type}
severity: ${incident.severity}
status: ${incident.status}
address: ${incident.address}
coords: ${incident.location.lat}, ${incident.location.lng}
description: ${incident.description}
suspect: ${incident.suspectDescription ?? "unknown"}

UNIT
callsign: ${unit.callsign}
type: ${unit.type}
status: ${unit.status}
location: ${unit.location.lat}, ${unit.location.lng}

PUBLIC CONTEXT (scraped):
${contextSummary || "(none)"}

SIGHTINGS:
${sightingSummary}

DISPATCH NOTES:
${notesSummary}`;

  try {
    const resp = await client.chat.completions.create({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
      temperature: 0.4,
    });
    const raw = resp.choices[0]?.message?.content ?? "{}";
    console.log(`[openai.generateBrief] raw response (${raw.length}c):`, raw.slice(0, 300));
    const parsed = JSON.parse(raw) as Partial<BriefPayload>;
    return {
      headline: parsed.headline ?? incident.title,
      summary: parsed.summary ?? incident.description,
      bullets: Array.isArray(parsed.bullets) ? parsed.bullets.slice(0, 5) : [],
      voiceScript: parsed.voiceScript ?? incident.description,
      recommendedRoute: parsed.recommendedRoute ?? "Proceed directly.",
    };
  } catch (err) {
    console.warn("[openai.generateBrief] falling back:", err);
    return fallbackBrief(input);
  }
}

export async function scoreContextRelevance(input: {
  unit: Unit;
  incident: Incident;
  items: { source: string; type: string; title: string; content: string }[];
}): Promise<number[]> {
  const { unit, incident, items } = input;
  if (!client || items.length === 0) {
    return items.map(() => 0.5);
  }
  const sys = `You are a relevance scorer for emergency dispatch context.
Given a unit type and an incident, return a JSON object: {"scores":[number,...]}.
Each score is 0..1, indicating how useful that item is for the unit's response RIGHT NOW.
Penalize traffic items for air/coast units. Reward weather items for air/coast. Reward social-media sightings for any unit near the incident.`;
  const user = `unit_type: ${unit.type}
unit_callsign: ${unit.callsign}
incident: ${incident.title} — ${incident.description}
items:
${items
  .map(
    (it, i) => `(${i}) [${it.type} | ${it.source}] ${it.title} — ${it.content}`
  )
  .join("\n")}`;
  try {
    const resp = await client.chat.completions.create({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
      temperature: 0.1,
    });
    const parsed = JSON.parse(resp.choices[0]?.message?.content ?? "{}");
    const scores: unknown = parsed.scores;
    if (Array.isArray(scores)) {
      return items.map((_, i) => {
        const v = Number(scores[i]);
        return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
      });
    }
  } catch {
    // fall through
  }
  return items.map(() => 0.5);
}

function fallbackBrief(input: {
  unit: Unit;
  incident: Incident;
  context: ContextItem[];
  sightings: Sighting[];
}): BriefPayload {
  const { unit, incident, sightings } = input;
  const sight = sightings.at(-1);
  return {
    headline: `${incident.severity.toUpperCase()} — ${incident.title}`,
    summary: `${unit.callsign}, respond to ${incident.address}. ${incident.description}`,
    bullets: [
      `Address: ${incident.address}`,
      `Severity: ${incident.severity}`,
      sight ? `Sighting: ${sight.description}` : "No sighting yet",
      incident.suspectDescription
        ? `Suspect: ${incident.suspectDescription}`
        : "Suspect unknown",
    ],
    voiceScript: `${unit.callsign}, respond ${incident.severity} to ${incident.address}. ${incident.description}`,
    recommendedRoute: "Proceed directly via primary route.",
  };
}
