"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  useMap,
} from "react-leaflet";
import type { Incident, Sighting, Unit, UnitType } from "@/lib/types";

const UNIT_LABEL: Record<UnitType, { cls: string; abbr: string }> = {
  ground: { cls: "um-ground", abbr: "GR" },
  motorcycle: { cls: "um-moto", abbr: "MO" },
  air: { cls: "um-air", abbr: "AIR" },
  coast: { cls: "um-coast", abbr: "CG" },
  misc: { cls: "um-misc", abbr: "MS" },
};

function unitIcon(unit: Unit) {
  const t = UNIT_LABEL[unit.type];
  return L.divIcon({
    className: "",
    html: `<div class="unit-marker ${t.cls}" title="${unit.callsign}">${t.abbr}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function incidentIcon(incident: Incident) {
  const cls =
    incident.status === "resolved"
      ? "resolved"
      : incident.status === "contained"
        ? "contained"
        : "";
  return L.divIcon({
    className: "",
    html: `<div class="incident-marker ${cls}" title="${incident.title}">!</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const did = useRef(false);
  useEffect(() => {
    if (did.current || points.length === 0) return;
    did.current = true;
    if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.fitBounds(points, { padding: [40, 40] });
    }
  }, [map, points]);
  return null;
}

export type MapViewProps = {
  incidents: Incident[];
  units: Unit[];
  sightings: Sighting[];
  focusIncidentId?: string;
  focusUnitId?: string;
  height?: number | string;
  showLinks?: boolean;
};

export default function MapView({
  incidents,
  units,
  sightings,
  focusIncidentId,
  focusUnitId,
  height = "100%",
  showLinks = true,
}: MapViewProps) {
  const points: [number, number][] = useMemo(() => {
    const pts: [number, number][] = [];
    incidents.forEach((i) => pts.push([i.location.lat, i.location.lng]));
    units.forEach((u) => pts.push([u.location.lat, u.location.lng]));
    sightings.forEach((s) => pts.push([s.location.lat, s.location.lng]));
    return pts;
  }, [incidents, units, sightings]);

  const center: [number, number] =
    points[0] ?? [37.7749, -122.4194];

  return (
    <div style={{ height, width: "100%" }}>
      <MapContainer
        center={center}
        zoom={13}
        style={{ height: "100%", width: "100%", borderRadius: 10 }}
        scrollWheelZoom
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <FitBounds points={points} />

        {incidents.map((incident) => (
          <Marker
            key={incident.id}
            position={[incident.location.lat, incident.location.lng]}
            icon={incidentIcon(incident)}
          >
            <Popup>
              <div style={{ minWidth: 180 }}>
                <strong>{incident.title}</strong>
                <div style={{ fontSize: 11, opacity: 0.7 }}>
                  {incident.address}
                </div>
                <div style={{ fontSize: 11, marginTop: 4 }}>
                  Severity: {incident.severity} · {incident.status}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {units.map((unit) => (
          <Marker
            key={unit.id}
            position={[unit.location.lat, unit.location.lng]}
            icon={unitIcon(unit)}
          >
            <Popup>
              <div style={{ minWidth: 160 }}>
                <strong>{unit.callsign}</strong>
                <div style={{ fontSize: 11, opacity: 0.7 }}>
                  {unit.type} · {unit.status}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {sightings.map((s) => (
          <CircleMarker
            key={s.id}
            center={[s.location.lat, s.location.lng]}
            radius={8}
            pathOptions={{
              color: "#fff7ed",
              fillColor: "#fbbf24",
              fillOpacity: 0.85,
              weight: 2,
            }}
          >
            <Popup>
              <div style={{ minWidth: 180 }}>
                <strong>Sighting · {s.source}</strong>
                <div style={{ fontSize: 11, marginTop: 2 }}>{s.description}</div>
                <div style={{ fontSize: 10, opacity: 0.6 }}>{s.timestamp}</div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {showLinks &&
          incidents.flatMap((incident) =>
            units
              .filter((u) => u.assignedIncidentId === incident.id)
              .map((u) => (
                <Polyline
                  key={`${incident.id}-${u.id}`}
                  positions={[
                    [u.location.lat, u.location.lng],
                    [incident.location.lat, incident.location.lng],
                  ]}
                  pathOptions={{
                    color:
                      focusIncidentId === incident.id ||
                      focusUnitId === u.id
                        ? "#38bdf8"
                        : "#334155",
                    weight:
                      focusIncidentId === incident.id ||
                      focusUnitId === u.id
                        ? 3
                        : 1.5,
                    dashArray: "6 6",
                    opacity: 0.85,
                  }}
                />
              ))
          )}
      </MapContainer>
    </div>
  );
}
