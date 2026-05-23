"use client";
import useSWR, { mutate } from "swr";
import { useEffect } from "react";
import type {
  AuditEntry,
  Brief,
  ContextItem,
  DispatchNote,
  Incident,
  Sighting,
  Unit,
} from "./types";

export type State = {
  incidents: Incident[];
  units: Unit[];
  sightings: Sighting[];
  notes: DispatchNote[];
  context: ContextItem[];
  briefs: Brief[];
  audit: AuditEntry[];
  version: number;
  integrations: {
    apify: boolean;
    openai: boolean;
    elevenlabs: boolean;
    scalekit: boolean;
  };
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function useLiveState() {
  const swr = useSWR<State>("/api/state", fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: true,
  });

  useEffect(() => {
    const es = new EventSource("/api/stream");
    es.onmessage = () => {
      mutate("/api/state");
    };
    es.onerror = () => {
      // EventSource will auto-reconnect; nothing to do.
    };
    return () => es.close();
  }, []);

  return swr;
}
