import { ApifyClient } from "apify-client";
import type { ContextItem, Incident, UnitType } from "../types";

const TOKEN = process.env.APIFY_TOKEN;
const client = TOKEN ? new ApifyClient({ token: TOKEN }) : null;

// A fast, reliable Apify actor that takes a search query and returns
// structured web search results — well-suited for synchronous calls.
const RAG_BROWSER_ACTOR = process.env.APIFY_RAG_ACTOR ?? "apify/rag-web-browser";

export function apifyConfigured() {
  return !!client;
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

async function runRagBrowser(query: string): Promise<
  { title: string; content: string; url?: string }[]
> {
  if (!client) return [];
  try {
    const run = await client.actor(RAG_BROWSER_ACTOR).call(
      { query, maxResults: 3 },
      { timeout: 25, waitSecs: 25 }
    );
    const ds = await client.dataset(run.defaultDatasetId).listItems({
      limit: 3,
    });
    return ds.items
      .map((it: Record<string, unknown>) => {
        const title =
          (it.title as string) ||
          (it.metadata as Record<string, unknown> | undefined)?.title as string ||
          (it.url as string) ||
          "Untitled";
        const content =
          (it.markdown as string) ||
          (it.text as string) ||
          (it.description as string) ||
          (it.crawl as Record<string, unknown> | undefined)?.text as string ||
          JSON.stringify(it).slice(0, 600);
        const url = it.url as string | undefined;
        return {
          title: String(title).slice(0, 140),
          content: String(content).slice(0, 800),
          url,
        };
      })
      .filter((it) => it.content.length > 20);
  } catch (err) {
    console.warn(`[apify] actor call failed for "${query}":`, err);
    return [];
  }
}

export async function fetchContextForUnit(
  unitType: UnitType,
  incident: Incident
): Promise<RawItem[]> {
  const wanted = PLAN_BY_UNIT[unitType];

  if (!client) {
    return fallbackItems(unitType, incident, wanted);
  }

  // Race actor calls in parallel; if any fail we still return what we have.
  const settled = await Promise.allSettled(
    wanted.map(async (type) => {
      const q = searchQueryFor(type, incident);
      const results = await runRagBrowser(q);
      if (results.length === 0) {
        return fallbackItems(unitType, incident, [type]);
      }
      return results.map<RawItem>((r) => ({
        source: `Apify: ${RAG_BROWSER_ACTOR} (${type})`,
        type,
        title: r.title,
        content: r.content,
        url: r.url,
      }));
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
