// Tutorial 01 · Builder-ээр бүртгүүлэх (steps from src/features/tutorials/content.ts, slug "builder").
import { L } from '../selectors';
import type { TutorialScript } from './types';

export const builder: TutorialScript = {
  slug: 'builder',
  preset: 'landscape',
  start: 'none',
  async run({ rec, ui, base, take, bg, loginForm }) {
    const d = take.data;
    await rec.goto(base + '/event');
    await rec.scene('open-registration');
    await rec.pause(700);
    await rec.click(ui.roleChoice(L.builderRole), { label: L.builderRole });
    await rec.pause(500);
    await rec.moveTo(ui.signIn(), { label: L.signIn });
    await rec.pause(600);

    await rec.scene('sign-in');
    await rec.moveTo(ui.link(L.createAccount).or(ui.button(L.createAccount)), { label: L.createAccount });
    await rec.pause(500);
    await rec.click(ui.signIn(), { label: L.signIn });
    await loginForm(take.user);
    await rec.mark('apply-step', ui.applyStep());
    await rec.pause(900);

    await rec.scene('basic-details');
    await rec.type(ui.applyName(), d.name, { label: 'Нэр' });
    await rec.select(ui.applySchool(), d.school, { label: 'Сургууль' });
    await rec.select(ui.applyAge(), '18 хүрээгүй', { label: 'Нас' });
    await rec.pause(400);
    await rec.click(ui.button(L.next), { label: L.next });
    await rec.pause(600);

    await rec.scene('skills-intro');
    await rec.select(ui.applySkill(), d.skill, { label: 'Миний ур чадвар' });
    await rec.type(ui.applyIntro(), d.intro, { label: 'Өөрийн товч танилцуулга', perCharMs: 30 });
    await rec.click(ui.button(L.next), { label: L.next });
    await rec.pause(600);

    await rec.scene('team-choice');
    await rec.select(ui.applyPlan(), d.plan, { label: 'Багаа хэрхэн бүрдүүлэх вэ?' });
    await rec.pause(400);
    await rec.click(ui.button(L.next), { label: L.next });
    await rec.pause(700);

    await rec.scene('review-send');
    await rec.mark('summary', ui.main());
    await rec.check(ui.applyPolicy(), { label: L.policy });
    await rec.waitForSave(() => rec.click(ui.button(L.send), { label: L.send }), L.send);
    await rec.mark('receipt', ui.heading(/Хүсэлтийг хүлээн авлаа/));
    await rec.moveTo(ui.heading(/Хүсэлтийг хүлээн авлаа/), { label: 'receipt' });
    await rec.pause(1200);

    await rec.scene('consent-admission');
    // Organizer review happens off camera (school-verified guardian consent), via the same server rules.
    await bg.admit(take.user);
    await rec.reload();
    await rec.mark('admitted', ui.heading(/Оролцох эрх баталгаажсан/));
    await rec.moveTo(ui.link(L.teamArea), { label: L.teamArea });
    await rec.pause(1200);

    await rec.scene('qr-ticket');
    await rec.waitForSave(() => rec.click(ui.button(L.ticketQr), { label: L.ticketQr }), L.ticketQr);
    await rec.mark('ticket', ui.ticketCode());
    await rec.moveTo(ui.ticketCode(), { label: 'ticket' });
    await rec.pause(1500);
  },
};
