import { z } from 'zod';
import { itemId, managementInput } from './os-contract';

const eventChannel = managementInput.extend({ eventId: itemId });
export const chatChannelInput = z.discriminatedUnion('kind', [
  managementInput.extend({ kind: z.literal('global'), slug: z.literal('global') }).strict(),
  eventChannel.extend({ kind: z.literal('event') }).strict(),
  eventChannel.extend({ kind: z.literal('track') }).strict(),
  eventChannel.extend({ kind: z.literal('announcement') }).strict(),
  eventChannel.extend({ kind: z.literal('team'), teamId: itemId }).strict(),
]);
export const chatCursor = z.number().int().min(0).max(2147483647);
export const chatMessageInput = z.object({
  channelId: itemId, text: z.string().trim().min(1).max(2000),
  replyTo: chatCursor.positive().optional(), mentions: z.array(itemId).max(8).refine(ids => new Set(ids).size === ids.length).default([]),
}).strict();
export const chatTrackAccess = z.object({ channelId: itemId, userId: itemId, allow: z.boolean() }).strict();
export const chatReactionInput = z.object({
  channelId: itemId, messageId: chatCursor.positive(), reaction: z.enum(['like', 'celebrate', 'thanks']), active: z.boolean(),
}).strict();
export const chatReportInput = z.object({
  channelId: itemId, messageId: chatCursor.positive(), reason: z.enum(['spam', 'harassment', 'unsafe', 'other']),
}).strict();
export const chatModerationInput = z.discriminatedUnion('action', [
  z.object({ channelId: itemId, action: z.literal('hide'), messageId: chatCursor.positive() }).strict(),
  z.object({ channelId: itemId, action: z.literal('dismiss'), reportId: itemId }).strict(),
  z.object({ channelId: itemId, action: z.literal('mute'), userId: itemId, minutes: z.number().int().min(0).max(10_080) }).strict(),
]);
export const chatReadInput = z.object({ channelId: itemId, through: chatCursor }).strict();
export const chatPresenceInput = z.object({ channelId: itemId, typing: z.boolean() }).strict();
export interface ChatRevision {
  revision: number;
}

export const CHAT_ATTACHMENT_MAX_BYTES = 512 * 1024;
export interface ChatAttachmentResult {
  ok: true;
  item: { messageId: number };
}
