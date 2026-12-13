// Tutorial 06 · Шүүгч EXPO төслийг үнэлэх (slug "judge"). Uses a fresh synthetic project per take.
import { L } from '../selectors';
import type { TutorialScript } from './types';

const SCORES = ['8', '7', '9', '8', '7'];

export const judge: TutorialScript = {
  slug: 'judge',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take }) {
    const d = take.data;
    await rec.goto(base + '/event?role=judge');
    await rec.scene('my-reviews');
    await rec.pause(700);
    await rec.mark('count', ui.text(/Үнэлэх төсөл/));
    await rec.moveTo(ui.text(/Үнэлэх төсөл/), { label: 'count' });
    await rec.pause(800);

    await rec.scene('choose-round');
    await rec.moveTo(ui.roundSelect(), { label: L.round });
    await rec.mark('round', ui.roundSelect());
    await rec.pause(1200);

    await rec.scene('find-booth');
    await rec.type(ui.judgeSearch(), d.booth, { label: L.judgeSearch });
    await rec.pause(600);
    const card = ui.judgeCard(d.team);
    await rec.mark('card', card.locator('h2'));
    await rec.moveTo(card.locator('h2'), { label: 'card' });
    await rec.pause(800);

    await rec.scene('conflict');
    await rec.click(card.locator('summary').filter({ hasText: L.conflict }), { label: L.conflict });
    await rec.moveTo(card.getByRole('button', { name: 'Шүүхээс татгалзах' }), { label: 'Шүүхээс татгалзах' });
    await rec.pause(900);
    await rec.click(card.locator('summary').filter({ hasText: L.conflict }), { label: L.conflict });
    await rec.pause(400);

    await rec.scene('score');
    for (const [i, v] of SCORES.entries()) await rec.type(ui.score(card, i), v, { label: 'score-' + i, perCharMs: 80 });
    await rec.type(ui.judgeNote(card), 'Туршилт: ажилладаг загвар тодорхой.', { label: L.note, perCharMs: 30 });
    await rec.pause(500);

    await rec.scene('save-draft');
    await rec.waitForSave(() => rec.click(card.getByRole('button', { name: L.saveDraft }), { label: L.saveDraft }), L.saveDraft);
    await rec.mark('saved', ui.status());
    await rec.pause(900);

    await rec.scene('finalize');
    await rec.check(ui.judgeConfirm(card), { label: L.noConflict });
    await rec.waitForSave(() => rec.click(card.getByRole('button', { name: L.finalize }), { label: L.finalize }), L.finalize);
    await rec.pause(400);
    await rec.mark('locked', ui.judgeCard(d.team).getByText('Үнэлгээ баталгаажсан'));
    await rec.moveTo(ui.judgeCard(d.team).getByText('Үнэлгээ баталгаажсан'), { label: 'locked' });
    await rec.pause(1200);

    await rec.scene('final-round');
    await rec.moveTo(ui.roundSelect(), { label: L.round });
    await rec.pause(1500);
  },
};
