import { l } from '@/lib/i18n/core';
import { itemId } from '@/lib/os-contract';
import { captureUserReader } from '@/server/auth/session';
import { bad, clientIp, handle, notFound, unauthorized } from '@/server/http';
import { publishedResultStamp } from '@/server/os-judging';
import { liveOperationCounts } from '@/server/os-live';
import { withActor } from '@/server/os-management';
import { mentorQueue } from '@/server/os-mentors';
import { readStage } from '@/server/os-stage';
import { rateLimit } from '@/server/rate-limit';
import { requireSameOriginStream, revisionStream } from '@/server/revision-stream';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type Context = { params: Promise<{ eventId: string; feed: string }> };

export const GET = handle(async (req: Request, { params }: Context) => {
  requireSameOriginStream(req);
  const { eventId, feed } = await params;
  if (!itemId.safeParse(eventId).success) throw bad(l('Эвентийн ID буруу байна.', 'Invalid event ID.'), 'validation');
  if (feed === 'results') {
    const round = itemId.safeParse(new URL(req.url).searchParams.get('roundId'));
    if (!round.success) throw bad(l('Шалгаруулалтын ID буруу байна.', 'Invalid judging round ID.'), 'validation');
    await rateLimit('results-stream:' + clientIp(req), 12, 60);
    return revisionStream(req, () => publishedResultStamp(eventId, round.data), stamp => stamp
      ? `event: results-published\ndata: ${JSON.stringify({ eventId, roundId: round.data, publishedAt: stamp })}\n\n`
      : null);
  }
  if (feed === 'stage') {
    await rateLimit('stage-stream:' + clientIp(req), 12, 60);
    return revisionStream(req, async () => {
      const { title, phase, countdownTo, items } = await readStage(eventId);
      return JSON.stringify({ title, phase, countdownTo, items });
    });
  }
  if (feed !== 'live-operations' && feed !== 'mentor-bookings') throw notFound();

  const authenticate = await captureUserReader();
  const user = await authenticate();
  if (!user) throw unauthorized();
  await rateLimit('event-stream:' + user.id, 12, 60);
  return revisionStream(req, async () => {
    const active = await authenticate();
    if (active?.id !== user.id) throw unauthorized();
    const data = await withActor(active, async (tx, actor) => feed === 'live-operations'
      ? liveOperationCounts(tx, actor, eventId)
      : mentorQueue(tx, actor, eventId));
    return JSON.stringify(data);
  });
});
