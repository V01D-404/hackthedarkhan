// Tutorial 10 · HTD MCP холболтыг ашиглах (slug "mcp"). Shows the public tutorial steps (/tutorials/mcp #step-N),
// one real public tool call against the LOCAL demo server, and the organizer «AI холболт (MCP)» tab WITHOUT copying
// an endpoint, connecting a client or creating a key (no token is ever shown or logged).
import type { TutorialScript } from './types';

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export const mcp: TutorialScript = {
  slug: 'mcp',
  preset: 'landscape',
  start: 'session',
  async run({ rec, ui, base, take, signInAs }) {
    const step = (n: number) => ui.page.locator(`#step-${n}`);
    await rec.goto(base + '/tutorials/mcp');
    await rec.scene('endpoint');
    await rec.pause(700);
    await rec.moveTo(step(1), { label: 'step-1' });
    await rec.mark('step-1', step(1));
    await rec.pause(1000);

    await rec.scene('inspector');
    await rec.moveTo(step(2), { label: 'step-2' });
    await rec.mark('step-2', step(2));
    await rec.pause(1200);

    await rec.scene('public-tools');
    // One unauthenticated call to the public get_event_info tool of the local demo server.
    let body = '';
    await rec.step('mcp get_event_info', async () => {
      const res = await fetch(base + '/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_event_info', arguments: {} } }),
      });
      const text = await res.text();
      const json = text.startsWith('{') ? JSON.parse(text) : JSON.parse(text.split('\n').find((l) => l.startsWith('data:'))!.slice(5));
      // The full answer is ~3 screens tall; show what a client reads first: the text summary, the live registration
      // status and the first facts (Mongolian), so «Бүртгэл одоогоор хаалттай» is on screen.
      const sc = json.result?.structuredContent;
      const compact = sc
        ? {
            text: json.result.content?.[0]?.text,
            registration: sc.registration,
            facts: (sc.facts ?? []).slice(0, 3).map((f: { key: string; value: { mn: string } }) => ({ key: f.key, mn: f.value?.mn })),
          }
        : (json.result ?? json);
      body = JSON.stringify(compact, null, 2).slice(0, 1800);
    });
    await ui.page.setContent(
      `<html lang="mn"><body style="margin:0;background:#171717;color:#f3e9d7;font:22px/1.45 'JetBrains Mono',monospace;padding:56px 72px">` +
        `<div style="font:700 26px Inter,sans-serif;color:#f04416;margin-bottom:18px">→ tools/call get_event_info · ${esc(new URL(base).host)}/api/mcp</div>` +
        `<div style="font:600 20px Inter,sans-serif;color:#b5a99a;margin-bottom:26px">Локал туршилтын сервер · зохиомол өгөгдөл</div>` +
        `<pre id="out" style="margin:0;white-space:pre-wrap">${esc(body || '(хариу ирсэнгүй)')}</pre></body></html>`,
    );
    await rec.pause(400);
    await rec.mark('response', ui.page.locator('#out'));
    await rec.moveTo(ui.page.locator('#out'), { label: 'response' });
    await rec.pause(2000);

    await rec.scene('connect-claude');
    await rec.goto(base + '/tutorials/mcp');
    await rec.moveTo(step(4), { label: 'step-4' });
    await rec.mark('step-4', step(4));
    await rec.pause(1200);

    await rec.scene('connect-chatgpt');
    await rec.moveTo(step(5), { label: 'step-5' });
    await rec.mark('step-5', step(5));
    await rec.pause(1200);

    await rec.scene('staff-key');
    await signInAs(take.user);
    await rec.goto(base + '/event?role=org&tab=mcp');
    await rec.pause(600);
    // «AI програм холбох»: the staff endpoint to copy (hover only), then «OAuth холболтууд» and the personal key form.
    await rec.mark('endpoint', ui.mcpStaffEndpoint());
    await rec.moveTo(ui.button('Ажилтны хаяг (OAuth) хуулах'), { label: 'Хуулах' });
    await rec.pause(700);
    await rec.mark('keys', ui.main());
    await rec.moveTo(ui.mcpKeyLabel(), { label: 'MCP хандалтын түлхүүр' });
    await rec.pause(500);
    // Never press «Түлхүүр үүсгэх» on camera.
    await rec.moveTo(ui.button('Түлхүүр үүсгэх'), { label: 'Түлхүүр үүсгэх' });
    await rec.pause(1200);

    await rec.scene('staff-tools');
    await rec.goto(base + '/tutorials/mcp');
    await rec.moveTo(step(7), { label: 'step-7' });
    await rec.mark('step-7', step(7));
    await rec.pause(1200);

    await rec.scene('protect-token');
    await rec.moveTo(step(8), { label: 'step-8' });
    await rec.mark('step-8', step(8));
    await rec.pause(1500);
  },
};
