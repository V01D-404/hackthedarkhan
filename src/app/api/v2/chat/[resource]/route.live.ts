import { z } from 'zod';
import { l } from '@/lib/i18n/core';
import { itemId } from '@/lib/os-contract';
import {
  chatChannelInput, chatCursor, chatMessageInput, chatModerationInput, chatPresenceInput, chatReactionInput,
  chatReadInput, chatReportInput, chatTrackAccess,
} from '@/lib/chat-contract';
import { requireUser } from '@/server/auth/session';
import { bad, handle, json, notFound, readJson } from '@/server/http';
import {
  chatPresence, createChannel, listChannels, listMessages, markChatRead, moderate, publishPresence, react, report, reports,
  sendMessage, setTrackAccess,
} from '@/server/os-chat';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ resource: string }> };
const invalid = () => bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');
const rawCursor = z.string().regex(/^\d{1,10}$/).transform(Number).pipe(chatCursor);

export const GET = handle(async (req: Request, { params }: Context) => {
  const { resource } = await params;
  const query = new URL(req.url).searchParams;
  const user = await requireUser();
  await rateLimit('chat-read:' + user.id, 180, 60);
  if (resource === 'channels') {
    const event = itemId.nullable().safeParse(query.get('eventId'));
    const cursor = itemId.optional().safeParse(query.get('cursor') ?? undefined);
    if (!event.success || !cursor.success) throw invalid();
    return json({ ok: true, ...await withActor(user, (tx, actor) => listChannels(tx, actor, event.data, cursor.data)) });
  }
  const channel = itemId.safeParse(query.get('channelId'));
  if (!channel.success) throw invalid();
  if (resource === 'messages') {
    const after = rawCursor.optional().safeParse(query.get('after') ?? undefined);
    if (!after.success) throw invalid();
    return json({ ok: true, ...await withActor(user, (tx, actor) => listMessages(tx, actor, channel.data, after.data)) });
  }
  if (resource === 'reports') return json({ ok: true, items: await withActor(user, (tx, actor) => reports(tx, actor, channel.data)) });
  if (resource === 'presence') return json({ ok: true, items: await withActor(user, (tx, actor) => chatPresence(tx, actor, channel.data)) });
  throw notFound();
});

export const POST = handle(async (req: Request, { params }: Context) => {
  const { resource } = await params;
  const user = await requireUser();
  await rateLimit('chat-write:' + user.id, 90, 60);
  if (resource === 'channels') {
    await rateLimit('chat-channel-create:' + user.id, 10, 60);
    const data = await readJson(req, chatChannelInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => createChannel(tx, actor, data)) }, 201);
  }
  if (resource === 'messages') {
    await rateLimit('chat-send:' + user.id, 12, 20);
    const data = await readJson(req, chatMessageInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => sendMessage(tx, actor, data)) }, 201);
  }
  if (resource === 'reports') {
    await rateLimit('chat-report:' + user.id, 8, 60);
    const data = await readJson(req, chatReportInput);
    await withActor(user, (tx, actor) => report(tx, actor, data));
    return json({ ok: true });
  }
  throw notFound();
});

export const PUT = handle(async (req: Request, { params }: Context) => {
  const { resource } = await params;
  const user = await requireUser();
  await rateLimit('chat-write:' + user.id, 90, 60);
  switch (resource) {
    case 'track-access': {
      const data = await readJson(req, chatTrackAccess);
      await withActor(user, (tx, actor) => setTrackAccess(tx, actor, data));
      break;
    }
    case 'reactions': {
      const data = await readJson(req, chatReactionInput);
      await withActor(user, (tx, actor) => react(tx, actor, data));
      break;
    }
    case 'moderation': {
      const data = await readJson(req, chatModerationInput);
      await withActor(user, (tx, actor) => moderate(tx, actor, data));
      break;
    }
    case 'read': {
      const data = await readJson(req, chatReadInput);
      await withActor(user, (tx, actor) => markChatRead(tx, actor, data.channelId, data.through));
      break;
    }
    case 'presence': {
      const data = await readJson(req, chatPresenceInput);
      await withActor(user, (tx, actor) => publishPresence(tx, actor, data.channelId, data.typing));
      break;
    }
    default: throw notFound();
  }
  return json({ ok: true });
});
