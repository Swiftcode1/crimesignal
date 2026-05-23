import type {
  AuditEntry,
  Brief,
  ContextItem,
  DispatchNote,
  Incident,
  Sighting,
  Unit,
} from "./types";
import { SEED_INCIDENTS, SEED_UNITS } from "./seed";
import { publish } from "./events";

type Store = {
  incidents: Map<string, Incident>;
  units: Map<string, Unit>;
  sightings: Sighting[];
  notes: DispatchNote[];
  context: ContextItem[];
  briefs: Brief[];
  audit: AuditEntry[];
  version: number; // bumped on any mutation, used to drive SSE
};

declare global {
  // eslint-disable-next-line no-var
  var __crimesignal_store: Store | undefined;
}

function init(): Store {
  const incidents = new Map<string, Incident>();
  for (const i of SEED_INCIDENTS) incidents.set(i.id, i);
  const units = new Map<string, Unit>();
  for (const u of SEED_UNITS) units.set(u.id, u);
  return {
    incidents,
    units,
    sightings: [],
    notes: [],
    context: [],
    briefs: [],
    audit: [
      {
        id: "audit-seed",
        timestamp: new Date().toISOString(),
        actor: "system",
        actorType: "system",
        action: "boot",
        target: "crimesignal",
        scalekitVerified: false,
      },
    ],
    version: 1,
  };
}

export function getStore(): Store {
  if (!globalThis.__crimesignal_store) {
    globalThis.__crimesignal_store = init();
  }
  return globalThis.__crimesignal_store!;
}

export function bump() {
  const s = getStore();
  s.version += 1;
  publish(s.version);
}

export function snapshot() {
  const s = getStore();
  return {
    incidents: Array.from(s.incidents.values()),
    units: Array.from(s.units.values()),
    sightings: s.sightings,
    notes: s.notes,
    context: s.context,
    briefs: s.briefs,
    audit: s.audit.slice(-50).reverse(),
    version: s.version,
  };
}

export function addAudit(entry: Omit<AuditEntry, "id" | "timestamp">) {
  const s = getStore();
  const full: AuditEntry = {
    ...entry,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
  };
  s.audit.push(full);
  bump();
  return full;
}
