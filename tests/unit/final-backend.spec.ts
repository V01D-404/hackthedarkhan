import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { getDb, schema as s } from '../../src/server/db/client';
import { addChatAttachment, listMessages, moderate, readChatAttachment } from '../../src/server/os-chat';
import { publishedResultStamp } from '../../src/server/os-judging';
import { CHAT_ATTACHMENT_MAX_BYTES } from '../../src/lib/chat-contract';
import { normalizeChatImage } from '../../src/server/chat-image';
import { measureComponents } from '../../src/server/component-monitor';
import { requireOperationsSecret } from '../../src/server/operations-auth';
import { revisionStream } from '../../src/server/revision-stream';

test('chat PNG is normalized, bounded on upload and refused unless valid', async () => {
  const attach = (data: Uint8Array, type = 'image/png') => new Request('http://localhost/', {
    method: 'POST', headers: { 'content-type': type }, body: new Uint8Array(data),
  });
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).withMetadata().png().toBuffer();
  const image = await normalizeChatImage(attach(png));
  expect(await sharp(image).metadata()).toMatchObject({ width: 2, height: 2, format: 'png' });
  expect((await sharp(image).metadata()).exif).toBeUndefined();
  await expect(normalizeChatImage(attach(png.subarray(0, 20)))).rejects.toMatchObject({ status: 415 });
  await expect(normalizeChatImage(attach(png, 'image/svg+xml'))).rejects.toMatchObject({ status: 415 });
  await expect(normalizeChatImage(attach(new Uint8Array(CHAT_ATTACHMENT_MAX_BYTES + 1)))).rejects.toMatchObject({ status: 413 });
  const wide = await sharp({ create: { width: 1025, height: 1, channels: 3, background: 'white' } }).png().toBuffer();
  await expect(normalizeChatImage(attach(wide))).rejects.toMatchObject({ status: 415 });
});

test('operations monitor requires a dedicated token and reports only bounded probe states', async () => {
  const token = crypto.randomUUID();
  const req = new Request('https://example.test');
  expect(() => requireOperationsSecret(req, undefined)).toThrow(expect.objectContaining({ status: 404 }));
  expect(() => requireOperationsSecret(req, token)).toThrow(expect.objectContaining({ status: 403 }));
  expect(() => requireOperationsSecret(new Request(req, { headers: { authorization: 'Bearer ' + token } }), token)).not.toThrow();
  process.env.PGLITE_DIR = 'memory://';
  const { checkedAt, ...state } = await measureComponents();
  expect(checkedAt).toMatch(/^\d{4}-/);
  expect(state).toEqual({
    workspace: 'operational', enrollment: 'operational', chat: 'operational',
    notifications: 'operational', judging: 'operational', delivery: 'unconfigured',
  });
});

test('publication stream emits no event for unpublished results and emits on publication', async () => {
  let stamp = '';
  const res = await revisionStream(new Request('http://localhost/'), async () => stamp,
    value => value ? 'event: results-published\ndata: {}\n\n' : null);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  try {
    expect((await reader.read()).value).toBe('retry: 1500\n: heartbeat\n\n');
    stamp = '2026-12-07T00:00:00Z';
    expect((await reader.read()).value).toBe('event: results-published\ndata: {}\n\n');
  } finally {
    await reader.cancel();
  }
});


test('private attachments serialize uploads, follow channel access and erase with the author', async () => {
  process.env.PGLITE_DIR = 'memory://';
  const db = await getDb();
  const addUser = async () => {
    const [row] = await db.insert(s.users).values({
      email: crypto.randomUUID() + '@example.test', passwordHash: crypto.randomUUID(), emailVerifiedAt: new Date(),
    }).returning({ id: s.users.id });
    return { ...row, founder: false, mfa: false, grants: [] };
  };
  const [owner, teammate, outsider] = await Promise.all([addUser(), addUser(), addUser()]);
  const slug = 'attachments-' + crypto.randomUUID();
  const [org] = await db.insert(s.organizations).values({ slug, name: 'Synthetic organization' }).returning();
  const [event] = await db.insert(s.events).values({ slug, name: 'Synthetic event', organizationId: org.id }).returning();
  const [team] = await db.insert(s.osTeams).values({ name: 'Synthetic team', eventId: event.id, recruiting: false }).returning();
  await db.insert(s.osApplications).values([owner, teammate].map(actor => ({
    eventId: event.id, userId: actor.id, status: 'accepted' as const, revision: 1,
    answers: {}, questions: [], policyVersion: 'fixture', acceptedPolicy: 'fixture',
  })));
  await db.insert(s.osTeamMembers).values([owner, teammate].map(actor => ({ eventId: event.id, teamId: team.id, userId: actor.id })));
  const [channel] = await db.insert(s.osChatChannels).values({ eventId: event.id, teamId: team.id, name: 'Team', slug: 'team', kind: 'team' }).returning();
  const [message] = await db.insert(s.osChatMessages).values({ channelId: channel.id, authorId: owner.id, text: 'Synthetic message', mentions: [] }).returning();
  const image = Buffer.from([137, 80, 78, 71]);
  await expect(db.transaction(tx => addChatAttachment(tx, teammate, channel.id, message.id, image))).rejects.toMatchObject({ status: 404 });
  const attempts = await Promise.allSettled([1, 2].map(() => db.transaction(tx => addChatAttachment(tx, owner, channel.id, message.id, image))));
  expect(attempts.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(attempts.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
  expect(Array.from(await db.transaction(tx => readChatAttachment(tx, teammate, channel.id, message.id)))).toEqual(Array.from(image));
  expect((await db.transaction(tx => listMessages(tx, teammate, channel.id))).items[0].hasAttachment).toBe(true);
  await expect(db.transaction(tx => readChatAttachment(tx, outsider, channel.id, message.id))).rejects.toMatchObject({ status: 404 });
  await db.transaction(tx => moderate(tx, { ...outsider, founder: true }, { channelId: channel.id, messageId: message.id, action: 'hide' }));
  await expect(db.transaction(tx => readChatAttachment(tx, teammate, channel.id, message.id))).rejects.toMatchObject({ status: 404 });
  await db.delete(s.users).where(eq(s.users.id, owner.id));
  expect(await db.select().from(s.osChatAttachments).where(eq(s.osChatAttachments.messageId, message.id))).toEqual([]);
  expect(await publishedResultStamp(event.id, crypto.randomUUID())).toBe('');
});
