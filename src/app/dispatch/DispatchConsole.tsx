"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import MapWrapper from "@/components/MapWrapper";
import IntegrationBadges from "@/components/IntegrationBadges";
import { useLiveState } from "@/lib/useLiveState";
import type { Incident, Unit, UnitType } from "@/lib/types";

const SEVERITY_CHIP: Record<string, string> = {
  low: "chip",
  medium: "chip chip-warn",
  high: "chip chip-warn",
  critical: "chip chip-crit",
};

const UNIT_TYPE_LABEL: Record<UnitType, string> = {
  ground: "Ground Patrol",
  motorcycle: "Motorcycle",
  air: "Air Unit",
  coast: "Coast Guard",
  misc: "Specialty",
};

export default function DispatchConsole() {
  const { data, isLoading } = useLiveState();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [generatingFor, setGeneratingFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [sightingText, setSightingText] = useState("");

  const incidents = data?.incidents ?? [];
  const units = data?.units ?? [];

  const selectedIncident: Incident | undefined = useMemo(() => {
    if (selectedIncidentId)
      return incidents.find((i) => i.id === selectedIncidentId);
    return incidents[0];
  }, [incidents, selectedIncidentId]);

  const incidentUnits: Unit[] = useMemo(
    () =>
      selectedIncident
        ? units.filter((u) =>
            selectedIncident.assignedUnitIds.includes(u.id)
          )
        : [],
    [units, selectedIncident]
  );

  const incidentNotes = (data?.notes ?? [])
    .filter((n) => n.incidentId === selectedIncident?.id)
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  const incidentSightings = (data?.sightings ?? [])
    .filter((s) => s.incidentId === selectedIncident?.id)
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  const incidentContext = (data?.context ?? []).filter(
    (c) => c.incidentId === selectedIncident?.id
  );
  const incidentBriefs = (data?.briefs ?? []).filter(
    (b) => b.incidentId === selectedIncident?.id
  );

  async function addNote() {
    if (!noteText.trim() || !selectedIncident) return;
    await fetch(`/api/incidents/${selectedIncident.id}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: noteText, author: "dispatcher" }),
    });
    setNoteText("");
  }

  async function addSighting() {
    if (!sightingText.trim() || !selectedIncident) return;
    // Place near incident with small jitter
    const jitter = () => (Math.random() - 0.5) * 0.008;
    await fetch(`/api/incidents/${selectedIncident.id}/sightings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        description: sightingText,
        source: "civilian",
        location: {
          lat: selectedIncident.location.lat + jitter(),
          lng: selectedIncident.location.lng + jitter(),
        },
      }),
    });
    setSightingText("");
  }

  async function generateBriefFor(unit: Unit) {
    if (!selectedIncident) return;
    setGeneratingFor(unit.id);
    try {
      await fetch(`/api/incidents/${selectedIncident.id}/brief`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ unitId: unit.id }),
      });
    } finally {
      setGeneratingFor(null);
    }
  }

  async function refreshContextFor(unitType: UnitType) {
    if (!selectedIncident) return;
    setGeneratingFor(`ctx-${unitType}`);
    try {
      await fetch(`/api/incidents/${selectedIncident.id}/context`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ unitType }),
      });
    } finally {
      setGeneratingFor(null);
    }
  }

  async function assignUnit(unit: Unit) {
    if (!selectedIncident) return;
    const next = selectedIncident.assignedUnitIds.includes(unit.id)
      ? selectedIncident.assignedUnitIds.filter((id) => id !== unit.id)
      : [...selectedIncident.assignedUnitIds, unit.id];
    await fetch(`/api/incidents/${selectedIncident.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assignedUnitIds: next }),
    });
    if (next.includes(unit.id)) {
      await fetch(`/api/units/${unit.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          assignedIncidentId: selectedIncident.id,
          status: "enroute",
        }),
      });
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border px-5 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-muted text-xs hover:text-accent">
            ← Home
          </Link>
          <div className="pulse-dot" />
          <h1 className="text-base font-semibold tracking-wide">
            CrimeSignal · Dispatch Console
          </h1>
        </div>
        <IntegrationBadges integrations={data?.integrations} />
      </header>

      {isLoading && (
        <div className="flex-1 flex items-center justify-center text-muted text-sm">
          Booting console…
        </div>
      )}

      {data && (
        <main className="flex-1 grid grid-cols-12 gap-3 p-3 min-h-0">
          {/* LEFT — incidents + units */}
          <aside className="col-span-3 flex flex-col gap-3 min-h-0">
            <section className="panel p-3 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs uppercase tracking-widest text-muted">
                  Active incidents
                </h2>
                <span className="chip">{incidents.length}</span>
              </div>
              <div className="flex flex-col gap-2 overflow-y-auto scrollbar-thin pr-1">
                {incidents.map((inc) => (
                  <button
                    key={inc.id}
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`panel-2 p-3 text-left transition ${
                      (selectedIncident?.id ?? "") === inc.id
                        ? "border-accent"
                        : "hover:border-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold">{inc.title}</div>
                      <span className={SEVERITY_CHIP[inc.severity] ?? "chip"}>
                        {inc.severity}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted mt-1">
                      {inc.address}
                    </div>
                    <div className="text-[11px] text-muted mt-1">
                      {inc.assignedUnitIds.length} units assigned · {inc.status}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="panel p-3 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs uppercase tracking-widest text-muted">
                  All units
                </h2>
                <span className="chip">{units.length}</span>
              </div>
              <div className="flex flex-col gap-1.5 overflow-y-auto scrollbar-thin pr-1">
                {units.map((u) => {
                  const assigned =
                    selectedIncident?.assignedUnitIds.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      className={`panel-2 p-2 flex items-center justify-between gap-2 ${
                        selectedUnitId === u.id ? "border-accent" : ""
                      }`}
                      onMouseEnter={() => setSelectedUnitId(u.id)}
                      onMouseLeave={() => setSelectedUnitId(null)}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">
                          {u.callsign}
                          <span className="text-muted text-[11px] ml-2">
                            {UNIT_TYPE_LABEL[u.type]}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          {u.status}
                          {u.assignedIncidentId
                            ? ` · ${u.assignedIncidentId}`
                            : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => assignUnit(u)}
                        disabled={!selectedIncident}
                        className={`btn ${
                          assigned ? "btn-danger" : "btn-primary"
                        }`}
                        style={{ padding: "2px 8px", fontSize: 11 }}
                      >
                        {assigned ? "Unassign" : "Assign"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>

          {/* CENTER — map + selected incident details */}
          <section className="col-span-6 flex flex-col gap-3 min-h-0">
            <div className="panel p-2 flex-1 min-h-0">
              <MapWrapper
                incidents={incidents}
                units={units}
                sightings={data.sightings}
                focusIncidentId={selectedIncident?.id}
                focusUnitId={selectedUnitId ?? undefined}
              />
            </div>

            {selectedIncident && (
              <div className="panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold">
                        {selectedIncident.title}
                      </h3>
                      <span
                        className={
                          SEVERITY_CHIP[selectedIncident.severity] ?? "chip"
                        }
                      >
                        {selectedIncident.severity}
                      </span>
                      <span className="chip">{selectedIncident.status}</span>
                    </div>
                    <div className="text-xs text-muted mt-1">
                      {selectedIncident.address} · {selectedIncident.type}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 items-end">
                    <button
                      onClick={async () => {
                        await fetch(
                          `/api/incidents/${selectedIncident.id}`,
                          {
                            method: "PATCH",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({
                              status:
                                selectedIncident.status === "active"
                                  ? "contained"
                                  : "active",
                            }),
                          }
                        );
                      }}
                      className="btn"
                      style={{ fontSize: 11 }}
                    >
                      {selectedIncident.status === "active"
                        ? "Mark contained"
                        : "Re-activate"}
                    </button>
                  </div>
                </div>

                <p className="text-sm mt-3 leading-relaxed">
                  {selectedIncident.description}
                </p>
                {selectedIncident.suspectDescription && (
                  <p className="text-xs mt-2 text-muted">
                    <span className="text-warn">Suspect:</span>{" "}
                    {selectedIncident.suspectDescription}
                  </p>
                )}

                <div className="grid md:grid-cols-2 gap-3 mt-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-widest text-muted mb-1">
                      Add dispatch note
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addNote()}
                        placeholder="Pushed to all assigned units…"
                        className="flex-1"
                      />
                      <button onClick={addNote} className="btn btn-primary">
                        Send
                      </button>
                    </div>
                    <div className="mt-2 space-y-1 max-h-28 overflow-y-auto scrollbar-thin">
                      {incidentNotes.map((n) => (
                        <div
                          key={n.id}
                          className="text-xs panel-2 px-2 py-1.5"
                        >
                          <span className="text-muted">
                            {new Date(n.timestamp).toLocaleTimeString()} ·{" "}
                            {n.author}
                          </span>
                          <div>{n.text}</div>
                        </div>
                      ))}
                      {incidentNotes.length === 0 && (
                        <div className="text-[11px] text-muted">
                          No notes yet.
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] uppercase tracking-widest text-muted mb-1">
                      Log a sighting (civilian call-in)
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={sightingText}
                        onChange={(e) => setSightingText(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addSighting()}
                        placeholder="e.g. Suspect spotted heading north on Pierce"
                        className="flex-1"
                      />
                      <button onClick={addSighting} className="btn btn-primary">
                        Log
                      </button>
                    </div>
                    <div className="mt-2 space-y-1 max-h-28 overflow-y-auto scrollbar-thin">
                      {incidentSightings.map((s) => (
                        <div
                          key={s.id}
                          className="text-xs panel-2 px-2 py-1.5"
                        >
                          <span className="text-muted">
                            {new Date(s.timestamp).toLocaleTimeString()} ·{" "}
                            {s.source}
                          </span>
                          <div>{s.description}</div>
                        </div>
                      ))}
                      {incidentSightings.length === 0 && (
                        <div className="text-[11px] text-muted">
                          No sightings yet.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* RIGHT — per-unit context + briefs + audit */}
          <aside className="col-span-3 flex flex-col gap-3 min-h-0">
            <section className="panel p-3 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs uppercase tracking-widest text-muted">
                  Assigned units & briefs
                </h2>
                {selectedIncident && (
                  <span className="chip">{incidentUnits.length}</span>
                )}
              </div>
              <div className="space-y-3 overflow-y-auto scrollbar-thin pr-1">
                {incidentUnits.length === 0 && (
                  <div className="text-[11px] text-muted">
                    No units assigned to selected incident.
                  </div>
                )}
                {incidentUnits.map((u) => {
                  const brief = incidentBriefs.find((b) => b.unitId === u.id);
                  const ctx = incidentContext
                    .filter((c) => c.unitType === u.type)
                    .sort((a, b) => b.relevanceScore - a.relevanceScore);
                  return (
                    <div key={u.id} className="panel-2 p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <div className="text-sm font-semibold">
                            {u.callsign}
                          </div>
                          <div className="text-[11px] text-muted">
                            {UNIT_TYPE_LABEL[u.type]}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <button
                            disabled={generatingFor === `ctx-${u.type}`}
                            onClick={() => refreshContextFor(u.type)}
                            className="btn"
                            style={{ fontSize: 11 }}
                            title="Re-run Apify actors for this unit type"
                          >
                            {generatingFor === `ctx-${u.type}`
                              ? "…"
                              : "Refresh ctx"}
                          </button>
                          <button
                            disabled={generatingFor === u.id}
                            onClick={() => generateBriefFor(u)}
                            className="btn btn-primary"
                            style={{ fontSize: 11 }}
                          >
                            {generatingFor === u.id ? "Generating…" : "Brief"}
                          </button>
                        </div>
                      </div>

                      {ctx.length > 0 && (
                        <div className="space-y-1 mb-2">
                          <div className="text-[10px] uppercase tracking-widest text-muted">
                            Context (Apify → OpenAI scored)
                          </div>
                          {ctx.slice(0, 5).map((c) => (
                            <div
                              key={c.id}
                              className="text-[11px] flex items-start gap-2"
                            >
                              <div className="flex-shrink-0 w-9 h-1.5 mt-1.5 bg-[#0e141d] rounded">
                                <div
                                  className="h-full rounded"
                                  style={{
                                    width: `${Math.round(
                                      c.relevanceScore * 100
                                    )}%`,
                                    background:
                                      c.relevanceScore > 0.7
                                        ? "#34d399"
                                        : c.relevanceScore > 0.4
                                          ? "#fbbf24"
                                          : "#64748b",
                                  }}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-foreground truncate">
                                  {c.title}
                                </div>
                                <div className="text-muted text-[10px]">
                                  {c.type} · {c.source}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {brief ? (
                        <div className="mt-1">
                          <div className="text-[10px] uppercase tracking-widest text-muted">
                            Latest brief
                          </div>
                          <div className="text-xs font-medium mt-0.5">
                            {brief.headline}
                          </div>
                          <ul className="text-[11px] text-muted mt-1 list-disc list-inside space-y-0.5">
                            {brief.bullets.slice(0, 3).map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                          <Link
                            href={`/unit/${u.id}`}
                            className="text-[11px] text-accent hover:underline mt-1 inline-block"
                          >
                            Open unit view →
                          </Link>
                        </div>
                      ) : (
                        <div className="text-[11px] text-muted">
                          No brief generated yet.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="panel p-3 flex flex-col min-h-0 max-h-72">
              <h2 className="text-xs uppercase tracking-widest text-muted mb-2">
                Audit trail (Scalekit)
              </h2>
              <div className="overflow-y-auto scrollbar-thin pr-1 space-y-1">
                {(data.audit ?? []).slice(0, 30).map((a) => (
                  <div
                    key={a.id}
                    className="text-[11px] panel-2 px-2 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-foreground truncate">
                        <span className="text-muted">
                          {new Date(a.timestamp).toLocaleTimeString()}
                        </span>{" "}
                        · {a.actor} → <span className="text-accent">{a.action}</span>{" "}
                        · {a.target}
                      </div>
                    </div>
                    <span
                      className={`chip ${
                        a.scalekitVerified ? "chip-ok" : ""
                      }`}
                      style={{ fontSize: 9 }}
                    >
                      {a.scalekitVerified ? "verified" : "local"}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </main>
      )}
    </div>
  );
}
