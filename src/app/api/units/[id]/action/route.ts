import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import {
  ALLOWED_ACTIONS,
  authorizeUnitAction,
} from "@/lib/integrations/scalekit";
import type { Sighting } from "@/lib/types";

// Unit-side action endpoint — every call goes through Scalekit authorization
// and is recorded in the audit trail.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const s = getStore();
  const unit = s.units.get(id);
  if (!unit) return NextResponse.json({ error: "unit not found" }, { status: 404 });

  const auth = await authorizeUnitAction(unit, action);

  if (!auth.allowed) {
    addAudit({
      actor: unit.id,
      actorType: "unit",
      action: `denied:${action}`,
      target: body.incidentId ?? "n/a",
      scalekitVerified: auth.scalekitVerified,
      metadata: { reason: auth.reason },
    });
    bump();
    return NextResponse.json({ error: auth.reason, auth }, { status: 403 });
  }

  // Apply the side-effect for known actions
  switch (action) {
    case "acknowledge": {
      const incId = String(body.incidentId ?? unit.assignedIncidentId ?? "");
      if (incId) {
        unit.status = "enroute";
        unit.assignedIncidentId = incId;
        unit.lastUpdated = new Date().toISOString();
        s.units.set(unit.id, unit);
      }
      break;
    }
    case "mark-on-scene": {
      unit.status = "on-scene";
      unit.lastUpdated = new Date().toISOString();
      s.units.set(unit.id, unit);
      break;
    }
    case "log-sighting": {
      const incId = String(body.incidentId ?? unit.assignedIncidentId ?? "");
      if (incId) {
        const sight: Sighting = {
          id: `sight-${Date.now().toString(36)}`,
          incidentId: incId,
          description: String(body.description ?? "Sighting reported by unit"),
          location: body.location ?? unit.location,
          source: "unit",
          timestamp: new Date().toISOString(),
        };
        s.sightings.push(sight);
      }
      break;
    }
    case "request-backup":
    case "request-overhead-clearance":
    case "request-rescue-swimmer":
      // No state change; just an audited request
      break;
    default:
      break;
  }

  addAudit({
    actor: unit.id,
    actorType: "unit",
    action,
    target: body.incidentId ?? unit.assignedIncidentId ?? "n/a",
    scalekitVerified: auth.scalekitVerified,
    metadata: {
      callsign: unit.callsign,
      reason: auth.reason,
      agentToken: auth.agentToken,
    },
  });
  bump();
  return NextResponse.json({
    ok: true,
    auth,
    allowedActions: ALLOWED_ACTIONS[unit.type] ?? [],
    unit: s.units.get(unit.id),
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const s = getStore();
  const u = s.units.get(id);
  if (!u) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ allowedActions: ALLOWED_ACTIONS[u.type] ?? [] });
}
