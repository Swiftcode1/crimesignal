export type UnitType = "ground" | "air" | "coast" | "motorcycle" | "misc";

export type UnitStatus = "available" | "enroute" | "on-scene" | "offline";

export type Severity = "low" | "medium" | "high" | "critical";

export type IncidentStatus = "active" | "contained" | "resolved";

export type LatLng = { lat: number; lng: number };

export type Unit = {
  id: string;
  callsign: string;
  type: UnitType;
  location: LatLng;
  status: UnitStatus;
  assignedIncidentId?: string;
  lastUpdated: string;
};

export type Sighting = {
  id: string;
  incidentId: string;
  location: LatLng;
  description: string;
  source: "civilian" | "unit" | "cctv" | "social";
  timestamp: string;
};

export type DispatchNote = {
  id: string;
  incidentId: string;
  text: string;
  author: string;
  timestamp: string;
};

export type Incident = {
  id: string;
  title: string;
  type: string;
  description: string;
  location: LatLng;
  address: string;
  severity: Severity;
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
  assignedUnitIds: string[];
  suspectDescription?: string;
};

export type ContextItemType =
  | "traffic"
  | "social"
  | "news"
  | "weather"
  | "cctv"
  | "other";

export type ContextItem = {
  id: string;
  incidentId: string;
  unitType: UnitType;
  type: ContextItemType;
  source: string; // e.g. "Apify: Google Maps Traffic"
  title: string;
  content: string;
  relevanceScore: number; // 0..1, set by OpenAI relevance scoring
  fetchedAt: string;
  url?: string;
};

export type Brief = {
  id: string;
  incidentId: string;
  unitId: string;
  unitType: UnitType;
  headline: string;
  summary: string; // structured concise text for the unit dashboard
  bullets: string[]; // short bullet points (3-5)
  voiceScript: string; // optimized for TTS playback
  voiceAudioUrl?: string; // populated after ElevenLabs call
  recommendedRoute?: string;
  contextSourceIds: string[];
  generatedAt: string;
};

export type AuditEntry = {
  id: string;
  timestamp: string;
  actor: string; // unit id or "dispatcher"
  actorType: "unit" | "dispatcher" | "system";
  action: string;
  target: string;
  scalekitVerified: boolean;
  metadata?: Record<string, unknown>;
};
