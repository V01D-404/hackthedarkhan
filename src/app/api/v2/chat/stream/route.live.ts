import { l } from '@/lib/i18n/core';
import { itemId } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { bad, handle } from '@/server/http';
import { chatAccess } from '@/server/os-chat';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { requireSameOriginStream, revisionStream } from '@/server/revision-stream';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = handle(async req => {
  requireSameOriginStream(req);
  const id = itemId.safeParse(new URL(req.url).searchParams.get('channelId'));
  if (!id.success) throw bad(l('Сувгийн ID буруу байна.', 'Invalid channel ID.'), 'validation');
  const user = await requireUser();
  await rateLimit('chat-stream:' + user.id, 12, 60);
  const revision = () => withActor(user, async (tx, actor) => (await chatAccess(tx, actor, id.data)).channel.revision);
  return revisionStream(req, revision);
});
