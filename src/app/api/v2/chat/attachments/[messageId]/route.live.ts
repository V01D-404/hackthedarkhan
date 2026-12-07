import { chatCursor, type ChatAttachmentResult } from '@/lib/chat-contract';
import { itemId } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { normalizeChatImage } from '@/server/chat-image';
import { handle, json, notFound } from '@/server/http';
import { addChatAttachment, chatAccess, readChatAttachment } from '@/server/os-chat';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { requireSameOriginStream } from '@/server/revision-stream';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

type Context = { params: Promise<{ messageId: string }> };
async function coordinates(req: Request, { params }: Context) {
  const channel = itemId.safeParse(new URL(req.url).searchParams.get('channelId'));
  const rawId = (await params).messageId;
  const id = chatCursor.positive().safeParse(/^\d{1,10}$/.test(rawId) ? Number(rawId) : NaN);
  if (!channel.success || !id.success) throw notFound();
  return { channelId: channel.data, messageId: id.data };
}

export const POST = handle(async (req, context: Context) => {
  const user = await requireUser();
  await rateLimit('chat-attachment-write:' + user.id, 6, 60);
  const { channelId, messageId } = await coordinates(req, context);
  await withActor(user, (tx, actor) => chatAccess(tx, actor, channelId));
  const image = await normalizeChatImage(req);
  const item = await withActor(user, (tx, actor) => addChatAttachment(tx, actor, channelId, messageId, image));
  return json({ ok: true, item } satisfies ChatAttachmentResult, 201);
});

export const GET = handle(async (req, context: Context) => {
  requireSameOriginStream(req);
  const user = await requireUser();
  await rateLimit('chat-attachment-read:' + user.id, 60, 60);
  const { channelId, messageId } = await coordinates(req, context);
  const image = await withActor(user, (tx, actor) => readChatAttachment(tx, actor, channelId, messageId));
  return new Response(new Uint8Array(image), { headers: {
    'content-type': 'image/png', 'content-disposition': 'attachment; filename="chat-image.png"',
    'cache-control': 'private, no-store', 'content-security-policy': "sandbox; default-src 'none'",
    'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff',
  } });
});
