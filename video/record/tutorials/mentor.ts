// Tutorial 02 · Ментороор хүсэлт гаргах (slug "mentor").
import { L } from '../selectors';
import type { TutorialScript } from './types';

export const mentor: TutorialScript = {
  slug: 'mentor',
  preset: 'landscape',
  start: 'none',
  async run({ rec, ui, base, take, loginForm, signInAs }) {
    const d = take.data;
    await rec.goto(base + '/event');
    await rec.scene('choose-mentor');
    await rec.pause(600);
    await rec.click(ui.roleChoice(L.mentorRole), { label: L.mentorRole });
    await rec.pause(400);
    await rec.click(ui.signIn(), { label: L.signIn });
    await loginForm(take.user);
    await rec.pause(800);

    await rec.scene('fill-form');
    await rec.mark('form', ui.main());
    await rec.type(ui.mentorName(), d.name, { label: 'Энгэрийн үнэмлэх дээр хэвлэх нэр' });
    await rec.check(ui.mentorExpertise('Код'), { label: 'Код' });
    await rec.check(ui.mentorExpertise('AI'), { label: 'AI' });
    await rec.type(ui.mentorBio(), d.bio, { label: 'Миний туршлага', perCharMs: 28 });
    await rec.pause(400);

    await rec.scene('confirm-send');
    await rec.check(ui.mentorAdult(), { label: L.mentorAdult });
    await rec.waitForSave(() => rec.click(ui.button(L.mentorSend), { label: L.mentorSend }), L.mentorSend);
    await rec.pause(900);

    await rec.scene('wait-review');
    await rec.mark('notice', ui.text(/Эрх нээгдээгүй/));
    await rec.moveTo(ui.text(/Эрх нээгдээгүй/), { label: 'notice' });
    await rec.pause(1500);

    await rec.scene('two-step');
    await rec.goto(base + '/account');
    await rec.pause(500);
    await rec.moveTo(ui.text(L.twoStep), { label: L.twoStep });
    await rec.mark('two-step', ui.text(L.twoStep));
    // Hover only: opening the setup would show a (synthetic) secret on camera.
    await rec.moveTo(ui.button('Тохируулах').or(ui.link('Тохируулах')), { label: 'Тохируулах' });
    await rec.pause(1200);

    await rec.scene('invite-code');
    await rec.goto(base + '/staff');
    await rec.pause(500);
    await rec.moveTo(ui.inviteCode(), { label: L.inviteCode });
    await rec.mark('code', ui.inviteCode());
    await rec.moveTo(ui.button(L.checkCode), { label: L.checkCode });
    await rec.pause(1200);

    await rec.scene('my-teams');
    // An already approved synthetic mentor with assigned teams (the invitation step is shown above, not run).
    await signInAs(take.others.mentor);
    await rec.goto(base + '/event?role=mentor');
    await rec.pause(600);
    await rec.mark('teams', ui.main());
    await rec.moveTo(ui.mentorNote(), { label: 'Зохион байгуулагчид харагдах тэмдэглэл' });
    await rec.pause(500);
    await rec.moveTo(ui.summary(L.myExpertise), { label: L.myExpertise });
    await rec.pause(1200);
  },
};
