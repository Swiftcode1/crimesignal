import { subscribe } from "@/lib/events";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const encoder = new TextEncoder();
  let unsub: (() => void) | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const safeEnqueue = (chunk: Uint8Array) => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch {
          // Controller closed mid-write; stop pinging.
          closed = true;
          if (ping) clearInterval(ping);
          if (unsub) unsub();
        }
      };
      const send = (v: number) => {
        safeEnqueue(
          encoder.encode(`data: ${JSON.stringify({ version: v })}\n\n`)
        );
      };
      send(getStore().version);
      unsub = subscribe(send);
      ping = setInterval(() => safeEnqueue(encoder.encode(`: ping\n\n`)), 15000);
    },
    cancel() {
      closed = true;
      if (ping) clearInterval(ping);
      if (unsub) unsub();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
