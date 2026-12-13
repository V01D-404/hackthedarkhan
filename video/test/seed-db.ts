// PostgreSQL check of the recording seed (no app server needed):
//   psql -h 127.0.0.1 -p 55583 -U agent -d template1 -c 'DROP DATABASE IF EXISTS htd_video WITH (FORCE)' -c 'CREATE DATABASE htd_video'
//   DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_video HTD_ENROLLMENT=local-test npm --prefix video run test:seed
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import { DARKHAN } from '../../src/lib/darkhan';
import { getDb, schema as s } from '../../src/server/db/client';
import { saveProject, submitProject } from '../../src/server/os-projects';
import * as seed from '../record/seed';

async function main() {
  assert.equal(new URL(process.env.DATABASE_URL ?? 'x:').pathname, '/htd_video', 'this check only runs on the htd_video database');
  seed.assertLocalDatabase();
  assert.throws(() => seed.assertLocalDatabase('postgres://agent@db.example.com:5432/htd_video'), /non-loopback/);
  assert.throws(() => seed.assertLocalDatabase('postgres://agent@127.0.0.1:55583/postgres'), /dedicated database/);
  const first = await seed.seedWorld();
  assert.equal(first.created, true, 'run on an empty htd_video database');
  assert.equal((await seed.seedWorld()).created, false, 'second run is a no-op');
  const db = await getDb();
  const users = await db.select({ email: s.users.email }).from(s.users);
  assert(users.length > 10 && users.every((u) => u.email.endsWith('@fixture.test')), 'only @fixture.test accounts');
  const names = await db.select({ n: s.userProfiles.displayName }).from(s.userProfiles);
  assert(names.every((p) => p.n.startsWith('Туршилт')), 'only «Туршилт» names');
  const apps = await db.select().from(s.osApplications);
  assert.equal(apps.filter((a) => a.status === 'accepted').length, 10);
  const perSchool = new Map<string, number>();
  for (const a of apps.filter((x) => x.status === 'accepted')) perSchool.set(a.schoolKey!, (perSchool.get(a.schoolKey!) ?? 0) + 1);
  assert([...perSchool.values()].every((n) => n <= 8), 'school cap respected');
  console.log(`world: ${users.length} synthetic accounts, ${apps.length} applications, ${(await db.select().from(s.osTeams)).length} teams, ${(await db.select().from(s.osSubmissions)).length} submissions`);

  for (const round of [1, 2]) {
    for (const t of ['builder', 'mentor', 'team', 'submit', 'organizer', 'judge', 'mcp']) {
      const take = await seed.prepareTake(t);
      assert(take.user.email.endsWith('@fixture.test'));
      const [settings] = await db.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, DARKHAN));
      if (t === 'builder') {
        assert.equal((await db.select().from(s.osApplications).where(eq(s.osApplications.userId, take.user.id))).length, 0, 'builder has not applied');
        assert.equal(settings.lifecycle, 'REGISTRATION_OPEN');
        await seed.admit(take.user).then(
          () => assert.fail('cannot admit without an application'),
          () => undefined,
        );
      }
      if (t === 'team') {
        // Background steps used by the team script.
        const [teamRow] = await db.select().from(s.osTeams).where(eq(s.osTeams.name, 'Туршилт-Гэрэл'));
        assert(teamRow);
      }
      if (t === 'submit') {
        assert.equal(settings.lifecycle, 'EVENT_LIVE');
        assert.equal(settings.submissionsApproved, true);
        if (round === 2) {
          // What the on-camera form sends: the draft plus title, category, summary and the code link.
          const a = await seed.actor(take.user);
          const saved = await seed.run((tx) =>
            saveProject(tx, a, DARKHAN, { title: take.data.title, category: 'engineering', summary: take.data.summary, details: { ...seed.DETAILS, codeUrl: take.data.codeUrl }, expectedRevision: 1 } as never),
          );
          const sub = await seed.run((tx) => submitProject(tx, a, DARKHAN, saved.revision));
          assert.ok(sub.id, 'submit take: the project can be submitted');
        }
      }
      if (t === 'judge') {
        assert.match(take.data.booth, /^booth-\d+$/);
        const work = await db.select().from(s.osAssignments).where(eq(s.osAssignments.judgeId, take.user.id));
        assert(work.length >= 3, 'judge has assignments');
      }
      if (t === 'mcp') assert.equal(settings.lifecycle, 'REGISTRATION_CLOSED');
      const cookie = await seed.sessionCookie(take.user, 'http://127.0.0.1:3338');
      assert.equal(cookie[0].name, 'htd_session');
      console.log(`take ${round} · ${t}: ${take.user.email} · phase ${settings.lifecycle}`);
    }
  }
  // The team tutorial on a fresh take, with the on-camera clicks replaced by the same server calls.
  const take = await seed.prepareTake('team');
  const invites = await db.select().from(s.osTeamInvites).where(eq(s.osTeamInvites.userId, take.user.id));
  assert.equal(invites.filter((i) => i.state === 'pending').length, 1, 'the captain-to-be sees one «Урилга» row');
  const created = await seed.team(take.user, take.data.team, [], true);
  await seed.requestToJoin(take.others.joiner, take.data.team);
  const [req] = await db.select().from(s.osRequests).where(eq(s.osRequests.userId, take.others.joiner.id));
  assert(req, 'join request stored');
  await seed.captainInvites(take.user, take.data.team, take.others.joiner);
  await seed.acceptInvite(take.others.joiner, take.data.team);
  const members = await db.select().from(s.osTeamMembers).where(eq(s.osTeamMembers.teamId, created.id));
  assert.equal(members.length, 2, 'joiner is a member');
  await seed.assignMentor(take.data.team, take.others.mentor);
  const [g] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, created.id));
  assert(g, 'team has a mentor');
  // Organizer take: «Туршилт-Сар» has no mentor and the chosen mentor has room.
  const org = await seed.prepareTake('organizer');
  const [sar] = await db.select().from(s.osTeams).where(eq(s.osTeams.name, 'Туршилт-Сар'));
  assert.equal((await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, sar.id))).length, 0, 'Сар starts without a mentor');
  const load = (await db.select().from(s.osGuidance).where(eq(s.osGuidance.mentorId, org.others.mentor.id))).length;
  assert(load < 2, 'organizer mentor has room');
  // Mentor tutorial: mentor1 guides at least one team (automatic assignment).
  const m1 = await db.select().from(s.users).where(eq(s.users.email, 'mentor1@fixture.test'));
  const m1teams = await db.select().from(s.osGuidance).where(eq(s.osGuidance.mentorId, m1[0].id));
  console.log(`mentor1 guides ${m1teams.length} team(s)`);
  console.log('background steps: request → invite → accept, mentor assignment, organizer take passed');
}

main()
  .then(() => seed.closeDb())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
