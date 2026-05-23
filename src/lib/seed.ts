import type { Incident, Unit } from "./types";

// City center: San Francisco-ish coords for the demo
const now = new Date().toISOString();

export const SEED_INCIDENTS: Incident[] = [
  {
    id: "inc-001",
    title: "Armed robbery in progress",
    type: "Armed robbery",
    description:
      "Suspect entered Marina Grocery at 2100 Chestnut St brandishing a handgun. Two clerks inside, no shots fired. Suspect last seen wearing black hoodie, jeans, white sneakers.",
    location: { lat: 37.8005, lng: -122.4368 },
    address: "2100 Chestnut St, San Francisco, CA",
    severity: "critical",
    status: "active",
    createdAt: now,
    updatedAt: now,
    assignedUnitIds: ["unit-101", "unit-301"],
    suspectDescription:
      "Male, ~6'0\", black hoodie, dark jeans, white sneakers, possibly armed handgun.",
  },
  {
    id: "inc-002",
    title: "Vessel in distress off Pier 39",
    type: "Maritime distress",
    description:
      "Small recreational vessel reporting engine failure ~400m NE of Pier 39. Three persons aboard, no injuries reported. Light chop, fog rolling in.",
    location: { lat: 37.8124, lng: -122.4068 },
    address: "Pier 39, San Francisco Bay",
    severity: "high",
    status: "active",
    createdAt: now,
    updatedAt: now,
    assignedUnitIds: ["unit-401", "unit-201"],
  },
];

export const SEED_UNITS: Unit[] = [
  {
    id: "unit-101",
    callsign: "Patrol-12",
    type: "ground",
    location: { lat: 37.7975, lng: -122.4205 },
    status: "enroute",
    assignedIncidentId: "inc-001",
    lastUpdated: now,
  },
  {
    id: "unit-102",
    callsign: "Patrol-7",
    type: "ground",
    location: { lat: 37.7849, lng: -122.4094 },
    status: "available",
    lastUpdated: now,
  },
  {
    id: "unit-201",
    callsign: "Air-1",
    type: "air",
    location: { lat: 37.8044, lng: -122.4181 },
    status: "enroute",
    assignedIncidentId: "inc-002",
    lastUpdated: now,
  },
  {
    id: "unit-301",
    callsign: "Moto-4",
    type: "motorcycle",
    location: { lat: 37.7912, lng: -122.4029 },
    status: "enroute",
    assignedIncidentId: "inc-001",
    lastUpdated: now,
  },
  {
    id: "unit-401",
    callsign: "Coast-3",
    type: "coast",
    location: { lat: 37.8087, lng: -122.4098 },
    status: "enroute",
    assignedIncidentId: "inc-002",
    lastUpdated: now,
  },
  {
    id: "unit-501",
    callsign: "K9-2",
    type: "misc",
    location: { lat: 37.7833, lng: -122.4167 },
    status: "available",
    lastUpdated: now,
  },
];
