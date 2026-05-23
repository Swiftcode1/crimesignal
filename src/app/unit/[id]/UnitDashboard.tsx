"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import MapWrapper from "@/components/MapWrapper";
import IntegrationBadges from "@/components/IntegrationBadges";
import { useLiveState } from "@/lib/useLiveState";
import type { UnitType } from "@/lib/types";

const UNIT_TYPE_LABEL: Record<UnitType, string> = {
  ground: "Ground Patrol",
  motorcycle: "Motorcycle",
  air: "Air Unit",
  coast: "Coast Guard",
  misc: "Specialty",
};

const SEVERITY_CHIP: Record<string, string> = {
  low: "chip",
  medium: "chip chip-warn",
  high: "chip chip-warn",
  critical: "chip chip-crit",
};

export default function UnitDashboard({ unitId }: { unitId: string }) {
  const { data, isLoading } = useLiveState();
  const [actionPending, setActionPending] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [autoBriefDone, setAutoBriefDone] = useState(false);

  const unit = data?.units.find((u) => u.id === unitId);
  const incident = useMemo(
    () =>
      unit?.assignedIncidentId
        ? data?.incidents.find((i) => i.id === unit.assignedIncidentId)
        : undefined,
    [unit, data]
  );
  const brief = useMemo(
    () =>
      data?.briefs.find(
        (b) => b.unitId === unitId && b.incidentId === incident?.id
      ),
    [data, unitId, incident]
  );
  const notes = useMemo(
    () =>
      (data?.notes ?? [])
        .filter((n) => n.incidentId === incident?.id)
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)),
    [data, incident]
  );
  const sightings = useMemo(
    () =>
      (data?.sightings ?? [])
        .filter((s) => s.incidentId === incident?.id)
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)),
    [data, incident]
  );
  const otherUnits = useMemo(
    () =>
      (data?.units ?? []).filter(
        (u) => u.assignedIncidentId === incident?.id && u.id !== unit?.id
      ),
    [data, incident, unit]
  );

  // Auto-generate the first brief if one doesn't exist yet
  useEffect(() => {
    if (!unit || !incident || brief || autoBriefDone) return;
    setAutoBriefDone(true);
    fetch(`/api/incidents/${incident.id}/brief`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ unitId: unit.id }),
    });
  }, [unit, incident, brief, autoBriefDone]);

  async function runAction(action: string, extra?: Record<string, unknown>) {
    if (!unit) return;
    setActionPending(action);
    try {
      const resp = await fetch(`/api/units/${unit.id}/action`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          incidentId: incident?.id,
          ...(extra ?? {}),
        }),
      });
      const body = await resp.json();
      if (!resp.ok) {
        alert(body.error ?? "Action denied");
      }
    } finally {
      setActionPending(null);
    }
  }

  async function playVoice() {
    if (!brief) return;
    setVoiceError(null);
    setVoiceLoading(true);
    try {
      const resp = await fetch(`/api/briefs/${brief.id}/voice`, {
        method: "POST",
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.error ?? "TTS failed");
      const audio = audioRef.current;
      if (audio && body.audioUrl) {
        audio.src = body.audioUrl;
        await audio.play();
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : String(err));
    } finally {
      setVoiceLoading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted">
        Connecting to dispatch…
      </div>
    );
  }
  if (!unit) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-muted">
        <div>Unit not found.</div>
        <Link href="/" className="text-accent hover:underline">
          ← Back to home
        </Link>
      </div>
    );
  }

  const allowedActions = (() => {
    const map: Record<UnitType, string[]> = {
      ground: ["acknowledge", "log-sighting", "mark-on-scene", "request-backup"],
      motorcycle: ["acknowledge", "log-sighting", "mark-on-scene"],
      air: ["acknowledge", "log-sighting", "request-overhead-clearance"],
      coast: [
        "acknowledge",
        "log-sighting",
        "mark-on-scene",
        "request-rescue-swimmer",
      ],
      misc: ["acknowledge", "log-sighting", "mark-on-scene", "request-backup"],
    };
    return map[unit.type] ?? [];
  })();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border px-5 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="text-muted text-xs hover:text-accent">
            ← Home
          </Link>
          <div className="pulse-dot" />
          <div className="min-w-0">
            <h1 className="text-base font-semibold truncate">
              {unit.callsign}
              <span className="text-muted font-normal text-xs ml-2">
                {UNIT_TYPE_LABEL[unit.type]}
              </span>
            </h1>
            <div className="text-[11px] text-muted">
              Status: <span className="text-foreground">{unit.status}</span> ·
              Updated {new Date(unit.lastUpdated).toLocaleTimeString()}
            </div>
          </div>
        </div>
        <IntegrationBadges integrations={data?.integrations} />
      </header>

      <main className="flex-1 grid grid-cols-12 gap-3 p-3 min-h-0">
        {/* LEFT — brief */}
        <section className="col-span-7 flex flex-col gap-3 min-h-0">
          {incident ? (
            <div className="panel p-5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={SEVERITY_CHIP[incident.severity] ?? "chip"}>
                  {incident.severity}
                </span>
                <span className="chip">{incident.type}</span>
                <span className="chip">{incident.status}</span>
                <span className="text-[11px] text-muted ml-auto">
                  {incident.address}
                </span>
              </div>

              <h2 className="text-xl font-semibold mt-3">
                {brief?.headline ?? incident.title}
              </h2>

              {brief ? (
                <>
                  <p className="text-sm text-muted mt-2 leading-relaxed">
                    {brief.summary}
                  </p>
                  <ul className="mt-4 space-y-2">
                    {brief.bullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-sm"
                      >
                        <span className="text-accent">▸</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  {brief.recommendedRoute && (
                    <div className="mt-4 panel-2 p-3">
                      <div className="text-[11px] uppercase tracking-widest text-muted">
                        Recommended approach
                      </div>
                      <div className="text-sm mt-1">
                        {brief.recommendedRoute}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-2 flex-wrap">
                    <button
                      onClick={playVoice}
                      disabled={voiceLoading}
                      className="btn btn-primary"
                    >
                      {voiceLoading
                        ? "Synthesizing…"
                        : brief.voiceAudioUrl
                          ? "▶ Replay voice brief"
                          : "▶ Play voice brief"}
                    </button>
                    <audio ref={audioRef} controls className="hidden" />
                    <span className="text-[11px] text-muted">
                      Generated{" "}
                      {new Date(brief.generatedAt).toLocaleTimeString()}
                    </span>
                    {voiceError && (
                      <span className="text-[11px] text-crit">
                        {voiceError}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-sm text-muted mt-3">
                  Generating brief from OpenAI…
                </div>
              )}
            </div>
          ) : (
            <div className="panel p-5 text-sm text-muted">
              You are not currently assigned to an incident. Standing by.
            </div>
          )}

          {incident && (
            <div className="panel p-4">
              <div className="text-[11px] uppercase tracking-widest text-muted mb-2">
                Dispatcher notes
              </div>
              {notes.length === 0 && (
                <div className="text-xs text-muted">No notes yet.</div>
              )}
              <div className="space-y-1.5 max-h-40 overflow-y-auto scrollbar-thin">
                {notes.map((n) => (
                  <div key={n.id} className="text-sm panel-2 px-3 py-2">
                    <div className="text-[10px] text-muted">
                      {new Date(n.timestamp).toLocaleTimeString()} · {n.author}
                    </div>
                    <div>{n.text}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT — map + actions */}
        <aside className="col-span-5 flex flex-col gap-3 min-h-0">
          <div className="panel p-2 flex-1 min-h-0" style={{ minHeight: 280 }}>
            <MapWrapper
              incidents={incident ? [incident] : []}
              units={[unit, ...otherUnits]}
              sightings={sightings}
              focusUnitId={unit.id}
              focusIncidentId={incident?.id}
            />
          </div>

          <div className="panel p-3">
            <div className="text-[11px] uppercase tracking-widest text-muted mb-2">
              Allowed actions
              <span className="chip chip-info ml-2" style={{ fontSize: 9 }}>
                Scalekit-enforced
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {allowedActions.map((a) => (
                <button
                  key={a}
                  className={`btn ${
                    a === "acknowledge" ? "btn-primary" : ""
                  }`}
                  disabled={actionPending === a}
                  onClick={() => {
                    if (a === "log-sighting") {
                      const desc = prompt(
                        "Describe what you see (visible to dispatch)"
                      );
                      if (desc)
                        runAction("log-sighting", { description: desc });
                    } else {
                      runAction(a);
                    }
                  }}
                >
                  {actionPending === a ? "…" : a.replaceAll("-", " ")}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-muted mt-2">
              Every action is authorized via Scalekit and recorded in the
              dispatch audit trail.
            </div>
          </div>

          {sightings.length > 0 && (
            <div className="panel p-3">
              <div className="text-[11px] uppercase tracking-widest text-muted mb-2">
                Recent sightings
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto scrollbar-thin">
                {sightings.slice(0, 5).map((s) => (
                  <div key={s.id} className="text-xs panel-2 px-2 py-1.5">
                    <div className="text-[10px] text-muted">
                      {new Date(s.timestamp).toLocaleTimeString()} · {s.source}
                    </div>
                    <div>{s.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
