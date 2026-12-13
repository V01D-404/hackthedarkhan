// Tutorial 03 · Баг үүсгэх, нэгдэх (slug "team"). On-screen order: open → find → invitation → create →
// answer a request → mentor (searching and invitations disappear once you are in a team).
import { L } from '../selectors';
import type { TutorialScript } from './types';

export const team: TutorialScript = {
  slug: 'team',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take, bg }) {
    const d = take.data;
    await rec.goto(base + '/event?role=app');
    await rec.scene('open-team');
    await rec.pause(600);
    await rec.click(ui.link(L.teamArea).or(ui.menu(L.teamTab)), { label: L.teamArea });
    await rec.pause(800);

    await rec.scene('find-team');
    await rec.type(ui.teamSearch(), d.search, { label: L.teamSearch });
    await rec.pause(500);
    await rec.mark('teams', ui.teamCard('Туршилт-Гэрэл'));
    await rec.waitForSave(() => rec.click(ui.teamCard('Туршилт-Гэрэл').getByRole('button', { name: L.joinRequest }), { label: L.joinRequest }), L.joinRequest);
    await rec.pause(900);

    await rec.scene('invitation');
    await rec.mark('invite', ui.inviteRow());
    await rec.moveTo(ui.inviteRow().getByRole('button', { name: L.join, exact: true }), { label: L.join });
    await rec.pause(500);
    await rec.moveTo(ui.inviteRow().getByRole('button', { name: L.decline, exact: true }), { label: L.decline });
    await rec.pause(900);

    await rec.scene('create-team');
    await rec.click(ui.summary(L.newTeam), { label: L.newTeam });
    await rec.type(ui.teamName(), d.team, { label: L.teamName });
    await rec.check(ui.teamOpen(), { label: L.teamOpen });
    await rec.waitForSave(() => rec.click(ui.button(L.createTeam), { label: L.createTeam }), L.createTeam);
    await rec.pause(400);
    await rec.reload();
    await rec.mark('team', ui.text(/Гишүүд ·/));
    await rec.moveTo(ui.text(/Гишүүд ·/), { label: 'members' });
    await rec.pause(1000);

    await rec.scene('answer-requests');
    await bg.requestToJoin(take.others.joiner, d.team);
    await rec.reload();
    await rec.mark('request', ui.requestRow());
    await rec.waitForSave(() => rec.click(ui.button(L.inviteMember), { label: L.inviteMember }), L.inviteMember);
    // The student accepts the invitation on their own device (off camera).
    await bg.acceptInvite(take.others.joiner, d.team);
    await rec.reload();
    await rec.moveTo(ui.text(/Гишүүд ·/), { label: 'members' });
    await rec.pause(1000);

    await rec.scene('mentor');
    await bg.assignMentor(d.team, take.others.mentor);
    await rec.reload();
    await rec.mark('mentor', ui.text(/Ментор ·/));
    await rec.moveTo(ui.text(/Ментор ·/), { label: 'mentor' });
    await rec.pause(1400);
  },
};
