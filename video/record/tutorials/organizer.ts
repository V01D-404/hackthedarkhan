// Tutorial 05 · Зохион байгуулагч эвентийг удирдах (slug "organizer"). Staff screens with synthetic data.
// Phase buttons, round creation and result publication are shown but NOT pressed (they change event state).
import { L } from '../selectors';
import type { TutorialScript } from './types';

export const organizer: TutorialScript = {
  slug: 'organizer',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take, bg, signInAs }) {
    const d = take.data;
    await rec.goto(base + '/event?role=org');
    await rec.scene('workspace');
    await rec.pause(700);
    await rec.mark('stats', ui.orgStats());
    await rec.moveTo(ui.menu(L.orgHome), { label: L.orgHome });
    await rec.pause(400);
    await rec.moveTo(ui.menu(L.judging), { label: L.judging, durationMs: 900 });
    await rec.pause(600);

    await rec.scene('schools');
    await rec.click(ui.menu(L.schools), { label: L.schools });
    await rec.pause(500);
    await rec.type(ui.schoolInput(), d.school, { label: L.schoolName });
    await rec.waitForSave(() => rec.click(ui.button(L.addSchool), { label: L.addSchool }), L.addSchool);
    await rec.mark('table', ui.main());
    await rec.pause(1000);

    await rec.scene('review');
    await rec.click(ui.menu(L.review), { label: L.review });
    await rec.type(ui.reviewSearch(), d.search, { label: L.reviewSearch });
    await rec.click(ui.reviewRow(d.search), { label: 'application' });
    await rec.pause(500);
    await rec.check(ui.reviewConsent(), { label: 'consent' });
    await rec.waitForSave(() => rec.click(ui.button(L.admit), { label: L.admit }), L.admit);
    await rec.pause(1000);

    await rec.scene('mentor-invites');
    await rec.click(ui.summary('Ментор ·'), { label: 'Ментор · n/20' });
    await rec.mark('mentors', ui.summary('Ментор ·'));
    await rec.pause(1500);

    await rec.scene('assign-mentor');
    await rec.click(ui.menu(L.teams), { label: L.teams });
    await rec.pause(500);
    const card = ui.page.locator('form, article, li, tr').filter({ hasText: 'Туршилт-Сар' }).filter({ has: ui.mentorSelect() }).last();
    await rec.select(card.locator('select[name="mentor"]'), take.others.mentor.id, { label: 'Ментор' });
    await rec.waitForSave(() => rec.click(card.getByRole('button', { name: L.assign }), { label: L.assign }), L.assign);
    await rec.pause(1000);

    await rec.scene('phases');
    await rec.click(ui.menu(L.orgHome), { label: L.orgHome });
    await rec.pause(500);
    await rec.mark('phase', ui.button(L.closeRegistration));
    await rec.moveTo(ui.button(L.closeRegistration), { label: L.closeRegistration });
    await rec.pause(1500);

    await rec.scene('checkin');
    // The scanner and the manual code field appear only while the event is live (EVENT_LIVE), set off camera.
    await bg.setPhase('EVENT_LIVE', true);
    await signInAs(take.others.checkin);
    await rec.goto(base + '/event?role=checkin');
    await rec.pause(500);
    await rec.moveTo(ui.checkinDirection('in'), { label: 'Ирэх' });
    await rec.moveTo(ui.checkinCode(), { label: 'Тасалбарын код гараар' });
    await rec.mark('scan', ui.main());
    await rec.moveTo(ui.button('Ирц бүртгэх'), { label: 'Ирц бүртгэх' });
    await rec.pause(1200);

    await rec.scene('judging');
    await signInAs(take.user);
    await rec.goto(base + '/event?role=org&tab=judge');
    await rec.pause(500);
    await rec.click(ui.summary(L.newRound), { label: L.newRound });
    await rec.mark('round', ui.main());
    await rec.moveTo(ui.page.getByRole('button', { name: 'Томилох' }), { label: 'Томилох' });
    await rec.pause(1500);

    await rec.scene('publish');
    await signInAs(take.others.admin);
    await rec.goto(base + '/event?role=admin');
    await rec.pause(400);
    await rec.click(ui.menu(L.publish), { label: L.publish });
    await rec.mark('publish', ui.main());
    await rec.pause(1500);
  },
};
