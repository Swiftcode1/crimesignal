// Minimal in-process event bus for SSE fan-out.
type Listener = (version: number) => void;

declare global {
  // eslint-disable-next-line no-var
  var __crimesignal_bus: Set<Listener> | undefined;
}

function bus(): Set<Listener> {
  if (!globalThis.__crimesignal_bus) {
    globalThis.__crimesignal_bus = new Set();
  }
  return globalThis.__crimesignal_bus!;
}

export function publish(version: number) {
  for (const l of bus()) {
    try {
      l(version);
    } catch {
      // ignore
    }
  }
}

export function subscribe(l: Listener): () => void {
  bus().add(l);
  return () => bus().delete(l);
}
