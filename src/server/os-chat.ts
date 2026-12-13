import { and, asc, count, desc, eq, gt, inArray, isNull, max, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { chatChannelInput, chatMessageInput, chatModerationInput, chatReactionInput, chatReportInput, chatTrackAccess } from '@/lib/chat-contract';
import { EVENT_ID, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { can, resolveScope, type Actor, type ResolvedScope } from './os-access';
import { supervises, teamMentor } from './darkhan-team-chat';

const channels = s.osChatChannels;
const messages = s.osChatMessages;
type Channel = typeof channels.$inferSelect;
const globalScope = { eventId: null, organizationId: null };
const unavailable = () => bad(l('Сувагт хамаарах утгаа шалгана уу.', 'Check that the referenced records belong to this channel.'), 'chat_reference');

async function hasEnrollment(tx: Tx, userId: string, eventId: string | null) {
  return !!(await tx.select({ id: s.osApplications.userId }).from(s.osApplications).where(and(
    eq(s.osApplications.userId, userId), eq(s.osApplications.status, 'accepted'),
    eventId ? eq(s.osApplications.eventId, eventId) : undefined,
  )).limit(1))[0];
}

async function isMember(tx: Tx, channel: Pick<Channel, 'kind' | 'eventId' | 'teamId' | 'id'>, userId: string) {
  if (channel.kind === 'team' && await teamMentor(tx, channel, userId)) return true;
  if (!await hasEnrollment(tx, userId, channel.eventId)) return false;
  if (channel.kind === 'team') {
    return !!(await tx.select({ id: s.osTeamMembers.userId }).from(s.osTeamMembers).where(and(
      eq(s.osTeamMembers.eventId, channel.eventId!), eq(s.osTeamMembers.teamId, channel.teamId!),
      eq(s.osTeamMembers.userId, userId),
    )))[0];
  }
  if (channel.kind === 'track') {
    return !!(await tx.select({ id: s.osChatMembers.userId }).from(s.osChatMembers).where(and(
      eq(s.osChatMembers.channelId, channel.id), eq(s.osChatMembers.userId, userId),
    )))[0];
  }
  return true;
}

async function channelScope(tx: Tx, channel: Channel) {
  return channel.eventId ? resolveScope(tx, { kind: 'event', id: channel.eventId }) : globalScope;
}

async function mayRead(tx: Tx, actor: Actor, channel: Channel, scope: ResolvedScope) {
  if (channel.kind !== 'team' && can(actor, 'community.moderate', scope)) return true;
  if (supervises(actor, channel, scope)) return true;
  return isMember(tx, channel, actor.id);
}

export async function chatAccess(tx: Tx, actor: Actor, channelId: string, mode: 'read' | 'write' | 'moderation' = 'read') {
  const query = tx.select().from(channels).where(eq(channels.id, channelId));
  const [channel] = mode === 'read' ? await query : await query.for('update');
  if (!channel) throw notFound();
  const scope = await channelScope(tx, channel);
  if (mode === 'moderation') {
    if (!can(actor, 'community.moderate', scope) && !supervises(actor, channel, scope)) throw notFound();
  } else if (!await mayRead(tx, actor, channel, scope)) throw notFound();
  return { channel, scope };
}

async function touch(tx: Tx, channelId: string) {
  await tx.update(channels).set({ revision: sql`${channels.revision} + 1` }).where(eq(channels.id, channelId));
}

async function audit(tx: Tx, actor: Actor, scope: ResolvedScope, action: string, subject: string, detail?: string) {
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action, subject, detail });
}

export async function listChannels(tx: Tx, actor: Actor, eventId: string | null, after?: string) {
  if (eventId === EVENT_ID) throw notFound();
  const scope = eventId ? await resolveScope(tx, { kind: 'event', id: eventId }) : globalScope;
  if (!can(actor, 'community.moderate', scope) && !await hasEnrollment(tx, actor.id, eventId)) throw notFound();
  const rows = await tx.select().from(channels).where(and(
    eventId ? eq(channels.eventId, eventId) : isNull(channels.eventId),
    after ? gt(channels.id, after) : undefined,
  )).orderBy(asc(channels.id)).limit(51);
  const items: Channel[] = [];
  for (const channel of rows.slice(0, 50)) {
    if (await mayRead(tx, actor, channel, scope)) items.push(channel);
  }
  return { items, nextCursor: rows.length > 50 ? rows[49].id : null };
}

export async function createChannel(tx: Tx, actor: Actor, input: z.infer<typeof chatChannelInput>) {
  const eventId = 'eventId' in input ? input.eventId : null;
  if (eventId === EVENT_ID) throw notFound();
  const scope = eventId ? await resolveScope(tx, { kind: 'event', id: eventId }) : globalScope;
  const teamId = 'teamId' in input ? input.teamId : null;
  if (teamId) {
    const [team] = await tx.select({ id: s.osTeams.id }).from(s.osTeams).where(and(
      eq(s.osTeams.eventId, eventId!), eq(s.osTeams.id, teamId), eq(s.osTeams.captainId, actor.id),
    ));
    if (!team || !await isMember(tx, { kind: 'team', eventId, teamId, id: '' }, actor.id)) throw forbidden();
  } else if (!can(actor, 'community.moderate', scope)) throw forbidden();
  const [row] = await tx.insert(channels).values({
    kind: input.kind, name: input.name, slug: input.slug, eventId, teamId,
  }).onConflictDoNothing().returning();
  if (!row) throw new HttpError(409, l('Сувгийн нэр ашиглагдсан байна.', 'This channel slug is already used.'), 'channel_exists');
  await audit(tx, actor, scope, 'chat_channel_created', row.id);
  return row;
}

export async function setTrackAccess(tx: Tx, actor: Actor, input: z.infer<typeof chatTrackAccess>) {
  const { channel, scope } = await chatAccess(tx, actor, input.channelId, 'moderation');
  if (channel.kind !== 'track') throw unavailable();
  if (input.allow) {
    if (!await hasEnrollment(tx, input.userId, channel.eventId)) throw unavailable();
    await tx.insert(s.osChatMembers).values({ channelId: channel.id, userId: input.userId }).onConflictDoNothing();
  } else {
    await tx.delete(s.osChatMembers).where(and(eq(s.osChatMembers.channelId, channel.id), eq(s.osChatMembers.userId, input.userId)));
    await tx.delete(s.osChatPresence).where(and(eq(s.osChatPresence.channelId, channel.id), eq(s.osChatPresence.userId, input.userId)));
  }
  await touch(tx, channel.id);
  await audit(tx, actor, scope, input.allow ? 'chat_track_granted' : 'chat_track_revoked', input.userId, channel.id);
}

async function visibleMessage(tx: Tx, channelId: string, messageId: number) {
  const [row] = await tx.select({ id: messages.id }).from(messages).where(and(
    eq(messages.channelId, channelId), eq(messages.id, messageId), isNull(messages.hiddenAt),
  ));
  if (!row) throw notFound();
}

async function mayInteract(tx: Tx, channel: Channel, actor: Actor) {
  const [muted] = await tx.select({ until: s.osChatMutes.until }).from(s.osChatMutes).where(and(
    eq(s.osChatMutes.channelId, channel.id), eq(s.osChatMutes.userId, actor.id), gt(s.osChatMutes.until, new Date()),
  ));
  if (muted) throw new HttpError(403, l('Сувагт бичих эрх түр хаалттай.', 'Your channel posting access is temporarily muted.'), 'chat_muted');
}

export async function sendMessage(tx: Tx, actor: Actor, input: z.infer<typeof chatMessageInput>) {
  const { channel, scope } = await chatAccess(tx, actor, input.channelId, 'write');
  await mayInteract(tx, channel, actor);
  if (channel.kind === 'announcement' && !can(actor, 'community.moderate', scope)) throw forbidden();
  if (input.replyTo !== undefined) await visibleMessage(tx, channel.id, input.replyTo);
  for (const userId of input.mentions) if (!await isMember(tx, channel, userId)) throw unavailable();
  const [row] = await tx.insert(messages).values({
    channelId: channel.id, authorId: actor.id, text: input.text, replyTo: input.replyTo, mentions: input.mentions,
  }).returning({ id: messages.id, createdAt: messages.createdAt });
  if (input.mentions.some(id => id !== actor.id)) {
    await tx.insert(s.notifications).values(input.mentions.filter(id => id !== actor.id).map(userId => ({
      userId, kind: 'chat_mention', messageMn: 'Таныг чатад дурдсан байна.', messageEn: 'You were mentioned in a chat channel.',
    })));
  }
  await touch(tx, channel.id);
  return row;
}

export async function addChatAttachment(tx: Tx, actor: Actor, channelId: string, messageId: number, image: Buffer) {
  const { channel, scope } = await chatAccess(tx, actor, channelId, 'write');
  await mayInteract(tx, channel, actor);
  if (channel.kind === 'announcement' && !can(actor, 'community.moderate', scope)) throw forbidden();
  const [message] = await tx.select({ id: messages.id }).from(messages).where(and(
    eq(messages.channelId, channelId), eq(messages.id, messageId), eq(messages.authorId, actor.id), isNull(messages.hiddenAt),
  ));
  if (!message) throw notFound();
  const [saved] = await tx.insert(s.osChatAttachments).values({ messageId, authorId: actor.id, image }).onConflictDoNothing()
    .returning({ messageId: s.osChatAttachments.messageId });
  if (!saved) throw new HttpError(409, l('Энэ зурваст зураг хавсаргасан байна.', 'This message already has an attachment.'), 'attachment_exists');
  await touch(tx, channelId);
  return saved;
}

export async function readChatAttachment(tx: Tx, actor: Actor, channelId: string, messageId: number) {
  await chatAccess(tx, actor, channelId);
  const attachments = s.osChatAttachments;
  const [row] = await tx.select({ image: attachments.image }).from(attachments)
    .innerJoin(messages, eq(messages.id, attachments.messageId))
    .where(and(eq(attachments.messageId, messageId), eq(messages.channelId, channelId), eq(attachments.authorId, messages.authorId), isNull(messages.hiddenAt)));
  if (!row) throw notFound();
  return row.image;
}

export async function listMessages(tx: Tx, actor: Actor, channelId: string, after?: number) {
  const { channel } = await chatAccess(tx, actor, channelId);
  const visible = and(eq(messages.channelId, channelId), isNull(messages.hiddenAt));
  const rows = await tx.select({
    id: messages.id, authorId: messages.authorId, displayName: s.userProfiles.displayName,
    text: messages.text, replyTo: messages.replyTo, mentions: messages.mentions, createdAt: messages.createdAt,
    hasAttachment: sql<boolean>`${s.osChatAttachments.messageId} is not null`,
  }).from(messages).leftJoin(s.userProfiles, eq(messages.authorId, s.userProfiles.userId))
    .leftJoin(s.osChatAttachments, and(eq(messages.id, s.osChatAttachments.messageId), eq(messages.authorId, s.osChatAttachments.authorId)))
    .where(and(visible, after === undefined ? undefined : gt(messages.id, after)))
    .orderBy(after === undefined ? desc(messages.id) : asc(messages.id)).limit(51);
  const items = rows.slice(0, 50);
  if (after === undefined) items.reverse();
  const reaction = s.osChatReactions;
  const reactions = items.length ? await tx.select({
    messageId: reaction.messageId, reaction: reaction.reaction, count: count(),
    reacted: sql<boolean>`bool_or(${reaction.userId} = ${actor.id})`,
  }).from(reaction).where(inArray(reaction.messageId, items.map(i => i.id)))
    .groupBy(reaction.messageId, reaction.reaction) : [];
  const [read] = await tx.select({ through: s.osChatReads.through }).from(s.osChatReads)
    .where(and(eq(s.osChatReads.channelId, channelId), eq(s.osChatReads.userId, actor.id)));
  const [pending] = await tx.select({ unread: count() }).from(messages)
    .where(and(visible, gt(messages.id, read?.through ?? 0), sql`${messages.authorId} is distinct from ${actor.id}`));
  return {
    items: items.map(i => ({ ...i, reactions: reactions.filter(r => r.messageId === i.id)
      .map(({ reaction, count, reacted }) => ({ reaction, count, reacted })) })),
    revision: channel.revision, lastMessageId: items.at(-1)?.id ?? after ?? 0, unread: pending.unread,
    hasMore: after !== undefined && rows.length > 50,
  };
}

export async function markChatRead(tx: Tx, actor: Actor, channelId: string, through: number) {
  await chatAccess(tx, actor, channelId);
  const [last] = await tx.select({ id: max(messages.id) }).from(messages)
    .where(and(eq(messages.channelId, channelId), isNull(messages.hiddenAt)));
  if (through > (last.id ?? 0)) throw unavailable();
  await tx.insert(s.osChatReads).values({ channelId, userId: actor.id, through })
    .onConflictDoUpdate({ target: [s.osChatReads.channelId, s.osChatReads.userId],
      set: { through: sql`greatest(${s.osChatReads.through}, ${through})` } });
}

export async function react(tx: Tx, actor: Actor, input: z.infer<typeof chatReactionInput>) {
  const { channel } = await chatAccess(tx, actor, input.channelId, 'write');
  if (input.active) await mayInteract(tx, channel, actor);
  await visibleMessage(tx, channel.id, input.messageId);
  const { messageId, reaction } = input;
  const table = s.osChatReactions;
  const changed = input.active
    ? await tx.insert(table).values({ messageId, reaction, userId: actor.id }).onConflictDoNothing().returning({ id: table.messageId })
    : await tx.delete(table).where(and(eq(table.messageId, messageId), eq(table.reaction, reaction), eq(table.userId, actor.id))).returning({ id: table.messageId });
  if (changed.length) await touch(tx, channel.id);
}

export async function report(tx: Tx, actor: Actor, input: z.infer<typeof chatReportInput>) {
  const { channel, scope } = await chatAccess(tx, actor, input.channelId, 'write');
  await visibleMessage(tx, channel.id, input.messageId);
  const [row] = await tx.insert(s.osChatReports).values({ ...input, reporterId: actor.id }).onConflictDoNothing()
    .returning({ id: s.osChatReports.id });
  if (row) await audit(tx, actor, scope, 'chat_reported', row.id);
}

export async function reports(tx: Tx, actor: Actor, channelId: string) {
  await chatAccess(tx, actor, channelId, 'moderation');
  const r = s.osChatReports;
  return tx.select({ id: r.id, messageId: r.messageId, reporterId: r.reporterId, reason: r.reason,
    message: messages.text, createdAt: r.createdAt }).from(r).innerJoin(messages, eq(messages.id, r.messageId))
    .where(and(eq(r.channelId, channelId), eq(messages.channelId, channelId), isNull(r.resolvedAt)))
    .orderBy(asc(r.createdAt), asc(r.id)).limit(50);
}

export async function moderate(tx: Tx, actor: Actor, input: z.infer<typeof chatModerationInput>) {
  const { channel, scope } = await chatAccess(tx, actor, input.channelId, 'moderation');
  const now = new Date();
  if (input.action === 'hide') {
    await visibleMessage(tx, channel.id, input.messageId);
    await tx.update(messages).set({ hiddenAt: now }).where(and(eq(messages.channelId, channel.id), eq(messages.id, input.messageId)));
    await tx.update(s.osChatReports).set({ resolvedAt: now }).where(and(eq(s.osChatReports.channelId, channel.id),
      eq(s.osChatReports.messageId, input.messageId), isNull(s.osChatReports.resolvedAt)));
    await audit(tx, actor, scope, 'chat_hidden', String(input.messageId));
  } else if (input.action === 'dismiss') {
    const [resolved] = await tx.update(s.osChatReports).set({ resolvedAt: now }).where(and(eq(s.osChatReports.channelId, channel.id),
      eq(s.osChatReports.id, input.reportId), isNull(s.osChatReports.resolvedAt))).returning({ id: s.osChatReports.id });
    if (!resolved) throw notFound();
    await audit(tx, actor, scope, 'chat_report_dismissed', resolved.id);
    return;
  } else {
    if (!await isMember(tx, channel, input.userId)) throw unavailable();
    const until = new Date(now.getTime() + input.minutes * 60_000);
    await tx.insert(s.osChatMutes).values({ channelId: channel.id, userId: input.userId, until })
      .onConflictDoUpdate({ target: [s.osChatMutes.channelId, s.osChatMutes.userId], set: { until } });
    await audit(tx, actor, scope, input.minutes ? 'chat_muted' : 'chat_unmuted', input.userId, channel.id);
  }
  await touch(tx, channel.id);
}

export async function publishPresence(tx: Tx, actor: Actor, channelId: string, typing: boolean) {
  const { channel } = await chatAccess(tx, actor, channelId, 'write');
  if (typing) {
    await mayInteract(tx, channel, actor);
    const scope = await channelScope(tx, channel);
    if (channel.kind === 'announcement' && !can(actor, 'community.moderate', scope)) throw forbidden();
  }
  const now = Date.now();
  const expiresAt = new Date(now + 45_000);
  const typingUntil = typing ? new Date(now + 6_000) : null;
  await tx.insert(s.osChatPresence).values({ channelId, userId: actor.id, expiresAt, typingUntil })
    .onConflictDoUpdate({ target: [s.osChatPresence.channelId, s.osChatPresence.userId], set: { expiresAt, typingUntil } });
  await touch(tx, channel.id);
}

export async function chatPresence(tx: Tx, actor: Actor, channelId: string) {
  const { channel } = await chatAccess(tx, actor, channelId);
  const p = s.osChatPresence;
  const now = new Date();
  const candidates = await tx.select({
    id: p.userId, name: s.userProfiles.displayName, typing: p.typingUntil,
  }).from(p).leftJoin(s.userProfiles, eq(s.userProfiles.userId, p.userId))
    .where(and(eq(p.channelId, channelId), gt(p.expiresAt, now))).orderBy(desc(p.expiresAt)).limit(50);
  const visible: { id: string; name: string | null; typing: boolean }[] = [];
  for (const row of candidates) if (await isMember(tx, channel, row.id)) {
    visible.push({ id: row.id, name: row.name, typing: !!row.typing && row.typing > now });
  }
  return visible;
}
