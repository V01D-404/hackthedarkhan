import { setTimeout as delay } from 'node:timers/promises';
import { forbidden } from './http';

export function requireSameOriginStream(req: Request) {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw forbidden();
}

/** Poll durable state for a short authenticated stream that can reconnect on serverless hosts. */
export async function revisionStream(
  req: Request,
  revision: () => Promise<number | string>,
  encodeEvent?: (revision: number | string) => string | null,
) {
  let current = await revision();
  const encoder = new TextEncoder();
  const stop = new AbortController();
  const deadline = Date.now() + 20_000;
  let initial = true;
  const source = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (deadline <= Date.now() || req.signal.aborted || stop.signal.aborted) {
        controller.close();
        return;
      }
      try {
        if (!initial) await delay(2000, undefined, { signal: stop.signal });
        if (stop.signal.aborted) return;
        if (req.signal.aborted) { controller.close(); return; }
        let payload = ': heartbeat\n\n';
        const next = initial ? current : await revision();
        if (initial || next !== current) {
          current = next;
          payload = encodeEvent ? encodeEvent(current) ?? payload : typeof current === 'number'
            ? `id: ${current}\nevent: revision\ndata: ${JSON.stringify({ revision: current })}\n\n`
            : 'event: changed\ndata: {}\n\n';
        }
        if (initial) payload = 'retry: 1500\n' + payload;
        initial = false;
        controller.enqueue(encoder.encode(payload));
      } catch {
        if (!stop.signal.aborted) {
          controller.enqueue(encoder.encode('event: closed\ndata: {}\n\n'));
          controller.close();
        }
      }
    },
    cancel() { stop.abort(); },
  });
  return new Response(source, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' },
  });
}
