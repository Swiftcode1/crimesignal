// CrimeSignal calls Apify via the hosted Apify MCP server (https://mcp.apify.com)
// using the official MCP TypeScript SDK over Streamable HTTP. The pre-bound tool
// `apify--rag-web-browser` runs the actor; `get-dataset-items` reads the result.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { ContextItem, Incident, UnitType } from "../types";

const TOKEN = process.env.APIFY_TOKEN;
const MCP_URL = process.env.APIFY_MCP_URL ?? "https://mcp.apify.com";
const RAG_TOOL = process.env.APIFY_RAG_TOOL ?? "apify--rag-web-browser";

let clientPromise: Promise<Client> | null = null;

function getClient(): Promise<Client> | null {
  if (!TOKEN) return null;
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } },
    });
    const client = new Client({ name: "crimesignal", version: "0.1.0" });
    await client.connect(transport);
    return client;
  })().catch((err) => {
    console.warn("[apify-mcp] connect failed:", err);
    clientPromise = null;
    throw err;
  });
  return clientPromise;
}

export function apifyConfigured() {
  return !!TOKEN;
}

type RawItem = {
  source: string;
  type: ContextItem["type"];
  title: string;
  content: string;
  url?: string;
};

const PLAN_BY_UNIT: Record<UnitType, ContextItem["type"][]> = {
  ground: ["traffic", "social", "news"],
  motorcycle: ["traffic", "social", "news"],
  air: ["weather", "news", "social"],
  coast: ["weather", "news", "social"],
  misc: ["traffic", "news", "social", "weather"],
};

function searchQueryFor(
  type: ContextItem["type"],
  incident: Incident
): string {
  const where = incident.address;
  switch (type) {
    case "traffic":
      return `current traffic conditions road closures near ${where}`;
    case "social":
      return `twitter X eyewitness ${incident.type} ${where} last hour`;
    case "news":
      return `breaking news ${incident.type} ${where}`;
    case "weather":
      return `current weather wind visibility ceiling near ${where}`;
    case "cctv":
      return `public webcam live ${where}`;
    default:
      return `${incident.type} ${where}`;
  }
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
}

type DatasetItem = {
  markdown?: string;
  text?: string;
  searchResult?: { title?: string; description?: string; url?: string };
  metadata?: { title?: string; description?: string; url?: string };
};

async function runRagBrowser(
  client: Client,
  query: string
): Promise<DatasetItem[]> {
  const callRes = await client.callTool({
    name: RAG_TOOL,
    arguments: { query, maxResults: 3 },
  });
  if (callRes.isError) {
    throw new Error(`MCP call-actor error for "${query}"`);
  }
  const content = callRes.content as Array<{ type: string; text?: string }>;
  const metaText = content?.[0]?.text;
  if (!metaText) return [];
  let meta: { storages?: { datasets?: { default?: { id?: string } } } };
  try {
    meta = JSON.parse(metaText);
  } catch {
    // Some responses arrive plain (no JSON header). Best effort.
    return [];
  }
  const datasetId = meta.storages?.datasets?.default?.id;
  if (!datasetId) return [];

  const itemsRes = await client.callTool({
    name: "get-dataset-items",
    arguments: { datasetId, limit: 3 },
  });
  const raw = (itemsRes.content as Array<{ type: string; text?: string }>)?.[0]
    ?.text;
  if (!raw) return [];
  const parsed = JSON.parse(stripFences(raw));
  const items: DatasetItem[] = Array.isArray(parsed)
    ? (parsed as DatasetItem[])
    : ((parsed?.items as DatasetItem[]) ?? []);
  return items;
}

export async function fetchContextForUnit(
  unitType: UnitType,
  incident: Incident
): Promise<RawItem[]> {
  const wanted = PLAN_BY_UNIT[unitType];

  let client: Client | null = null;
  try {
    client = (await getClient()) ?? null;
  } catch {
    client = null;
  }

  if (!client) {
    return fallbackItems(unitType, incident, wanted);
  }

  // Run actor calls in parallel; degrade gracefully per-type.
  const settled = await Promise.allSettled(
    wanted.map(async (type) => {
      const q = searchQueryFor(type, incident);
      let items: DatasetItem[] = [];
      try {
        items = await runRagBrowser(client!, q);
      } catch (err) {
        console.warn(`[apify-mcp] actor "${type}" failed:`, err);
      }
      if (items.length === 0) return fallbackItems(unitType, incident, [type]);
      return items.map<RawItem>((it) => {
        const title =
          it.searchResult?.title ||
          it.metadata?.title ||
          it.searchResult?.url ||
          "Untitled result";
        const content =
          it.markdown ||
          it.text ||
          it.searchResult?.description ||
          it.metadata?.description ||
          "";
        return {
          source: `Apify MCP (${type}) · ${RAG_TOOL}`,
          type,
          title: String(title).slice(0, 140),
          content: String(content).slice(0, 800),
          url: it.searchResult?.url || it.metadata?.url,
        };
      });
    })
  );

  const out: RawItem[] = [];
  for (const r of settled) {
    if (r.status === "fulfilled") out.push(...r.value);
  }
  if (out.length === 0) return fallbackItems(unitType, incident, wanted);
  return out;
}

// Realistic-looking fixture content used when Apify is unconfigured
// or an actor times out. Labeled so the UI can show that this is fallback data.
function fallbackItems(
  _unitType: UnitType,
  incident: Incident,
  wanted: ContextItem["type"][]
): RawItem[] {
  const at = incident.address;
  const FIXTURES: Record<ContextItem["type"], RawItem[]> = {
    traffic: [
      {
        source: "Apify fallback: Google Maps Traffic",
        type: "traffic",
        title: `Slowdown on approach to ${at}`,
        content: `Moderate congestion on Lombard St between Fillmore and Divisadero. Right lane blocked by a stalled vehicle near Steiner. Alternate via Chestnut St adds ~2 minutes.`,
      },
      {
        source: "Apify fallback: Waze",
        type: "traffic",
        title: "Reported hazard nearby",
        content:
          "Two civilian Waze reports of police activity at the location; rubber-necking causing eastbound delays.",
      },
    ],
    social: [
      {
        source: "Apify fallback: X (Twitter) Scraper",
        type: "social",
        title: "Civilian post 3 minutes ago",
        content: `"Hearing yelling at the corner store on Chestnut — guy in black hoodie just ran out toward Pierce St" — @sf_local`,
      },
      {
        source: "Apify fallback: Nextdoor",
        type: "social",
        title: "Neighborhood alert",
        content:
          "Several residents reporting a male in dark clothing cutting through alley behind Mayes Oyster House.",
      },
    ],
    news: [
      {
        source: "Apify fallback: SF Chronicle",
        type: "news",
        title: "Earlier reports of similar suspect",
        content:
          "Local press has a story from 2 days ago about a string of armed robberies in the Marina district matching a similar suspect description.",
      },
    ],
    weather: [
      {
        source: "Apify fallback: NOAA / Open-Meteo",
        type: "weather",
        title: "Current marine / aviation conditions",
        content:
          "Wind WSW 12 kt gusting 18. Visibility 2 nm dropping in fog. Seas 1-2 ft. Ceiling 900 ft broken. Sunset in 38 min.",
      },
    ],
    cctv: [
      {
        source: "Apify fallback: Public webcam",
        type: "cctv",
        title: "Marina Green webcam",
        content: "Live feed available; no movement visible in current frame.",
      },
    ],
    other: [],
  };

  const out: RawItem[] = [];
  for (const type of wanted) out.push(...FIXTURES[type]);
  return out;
}
