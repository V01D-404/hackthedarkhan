import { setTimeout as delay } from 'node:timers/promises';
import { l } from '@/lib/i18n/core';
import { itemId } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { bad, forbidden, handle } from '@/server/http';
import { chatAccess } from '@/server/os-chat';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = handle(async req => {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw forbidden();
  const id = itemId.safeParse(new URL(req.url).searchParams.get('channelId'));
  if (!id.success) throw bad(l('Сувгийн ID буруу байна.', 'Invalid channel ID.'), 'validation');
  const user = await requireUser();
  await rateLimit('chat-stream:' + user.id, 12, 60);
  const revision = () => withActor(user, async (tx, actor) => (await chatAccess(tx, actor, id.data)).channel.revision);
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
          payload = `id: ${current}\nevent: revision\ndata: ${JSON.stringify({ revision: current })}\n\n`;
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
});
