// Tutorial 06 · Шүүгч EXPO төслийг үнэлэх (slug "judge"). Uses a fresh synthetic project per take.
import { L } from '../selectors';
import type { TutorialScript } from './types';

// HTD 2027 rounds score each criterion in rubric points (0..weight: 20/25/15/25/15).
const SCORES = ['16', '20', '12', '21', '12'];

export const judge: TutorialScript = {
  slug: 'judge',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take }) {
    const d = take.data;
    await rec.goto(base + '/event?role=judge');
    await rec.scene('my-reviews');
    await rec.pause(700);
    await rec.mark('count', ui.judgeProgress());
    await rec.moveTo(ui.text(/төсөл танд хуваарилагдсан/), { label: 'count' });
    await rec.pause(800);

    await rec.scene('choose-round');
    await rec.moveTo(ui.roundSelect(), { label: L.round });
    await rec.mark('round', ui.roundSelect());
    await rec.pause(1200);

    await rec.scene('find-booth');
    await rec.type(ui.judgeSearch(), d.booth, { label: L.judgeSearch });
    await rec.pause(600);
    // A single search hit opens its scoring panel by itself.
    const card = ui.judgeCard(d.team);
    await rec.mark('card', card.locator('h2'));
    await rec.moveTo(card.locator('h2'), { label: 'card' });
    await rec.pause(800);

    await rec.scene('conflict');
    await rec.click(card.locator('summary').filter({ hasText: L.conflict }), { label: L.conflict });
    await rec.moveTo(card.getByRole('button', { name: L.recuse }), { label: L.recuse });
    await rec.pause(900);

    await rec.scene('score');
    // Close the conflict panel only now, so a held frame of the previous scene still shows «Шүүхээс татгалзах».
    await rec.click(card.locator('summary').filter({ hasText: L.conflict }), { label: L.conflict });
    await rec.pause(400);
    for (const [i, v] of SCORES.entries()) await rec.type(ui.score(card, i), v, { label: 'score-' + i, perCharMs: 80 });
    await rec.type(ui.judgeNote(card), 'Туршилт: ажилладаг загвар тодорхой.', { label: L.note, perCharMs: 30 });
    await rec.pause(500);

    await rec.scene('save-draft');
    await rec.waitForSave(() => rec.click(card.getByRole('button', { name: L.saveDraft }), { label: L.saveDraft }), L.saveDraft);
    await rec.mark('saved', ui.status());
    await rec.pause(900);

    await rec.scene('finalize');
    await rec.click(card.getByRole('button', { name: L.checkScore }), { label: L.checkScore });
    await rec.pause(500);
    await rec.check(ui.judgeConfirm(card), { label: L.noConflict });
    await rec.waitForSave(() => rec.click(card.getByRole('button', { name: L.finalize }), { label: L.finalize }), L.finalize);
    await rec.pause(400);
    await rec.mark('locked', ui.judgeCard(d.team).getByText(/Үнэлгээ баталгаажиж түгжигдсэн/));
    await rec.moveTo(ui.judgeCard(d.team).getByText(/Үнэлгээ баталгаажиж түгжигдсэн/), { label: 'locked' });
    await rec.pause(1200);

    await rec.scene('final-round');
    await rec.moveTo(ui.roundSelect(), { label: L.round });
    await rec.pause(1500);
  },
};
