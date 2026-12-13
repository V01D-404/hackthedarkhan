// Tutorial 04 · Төсөл илгээх (slug "submit").
import { L } from '../selectors';
import type { TutorialScript } from './types';

export const submit: TutorialScript = {
  slug: 'submit',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take }) {
    const d = take.data;
    await rec.goto(base + '/event?role=app');
    await rec.scene('open-project');
    await rec.pause(600);
    await rec.click(ui.menu(L.projectTab), { label: L.projectTab });
    await rec.pause(800);

    await rec.scene('project-title');
    await rec.type(ui.projectTitle(), d.title, { label: L.projectTitle, clear: true });
    await rec.pause(400);

    await rec.scene('category');
    await rec.select(ui.projectCategory(), d.category, { label: L.projectCategory });
    await rec.pause(700);

    await rec.scene('description');
    await rec.type(ui.projectSummary(), d.summary, { label: L.projectSummary, perCharMs: 18, clear: true });
    await rec.mark('summary', ui.projectSummary());
    await rec.pause(500);

    await rec.scene('details');
    // The nine official fields were saved as a synthetic draft before the take; show them, then add the link.
    for (const key of ['problem', 'evidence', 'prior', 'ai']) {
      await rec.moveTo(ui.projectDetail(key), { label: key });
      await rec.pause(450);
    }
    await rec.mark('ai', ui.projectDetail('ai'));
    await rec.type(ui.projectCodeUrl(), d.codeUrl, { label: L.projectCodeUrl, clear: true, perCharMs: 30 });
    await rec.pause(500);

    await rec.scene('submit');
    await rec.waitForSave(() => rec.click(ui.projectSubmit(), { label: L.projectTab }), L.projectTab);
    await rec.pause(800);

    await rec.scene('expo');
    await rec.reload();
    await rec.click(ui.menu(L.boothTab), { label: L.boothTab });
    await rec.pause(500);
    await rec.mark('booth', ui.text(/booth-\d+/));
    await rec.moveTo(ui.text(/booth-\d+/), { label: 'booth' });
    await rec.pause(1500);
  },
};
