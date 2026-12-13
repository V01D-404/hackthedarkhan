import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, expect, type Page } from '@playwright/test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getDb, schema as s } from '../src/server/db/client';
import { hashPassword, newToken, hashToken } from '../src/server/auth/password';
import { eq } from 'drizzle-orm';
import { DARKHAN as id } from '../src/lib/darkhan';
import sharp from 'sharp';
import QRCode from 'qrcode';
const origin = 'http://127.0.0.1:3338';
async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/postgres');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  const mg = drizzle(process.env.DATABASE_URL);
  const empty = await mg.$client.query("select count(*) from pg_tables where schemaname='public'");
  assert.equal(empty.rows[0].count, '0');
  await migrate(mg, { migrationsFolder: 'drizzle' });
  const db = await getDb();
  const password = 'synthetic-demo-pass';
  const passwordHash = await hashPassword(password);
  const users = await db
    .insert(s.users)
    .values(
      [
        'learner',
        'organizer',
        'volunteer',
        'mentor',
        'judge1',
        'judge2',
        'judge3',
        'owner',
        'sponsor',
        'candidate',
      ].map((v, i) => ({
        email: v + '@fixture.test',
        passwordHash,
        emailVerifiedAt: new Date(),
        totpEnabledAt: i && i !== 9 ? new Date(Date.now() - 5000) : null,
      })),
    )
    .returning();
  await db.insert(s.userRoles).values([
    { userId: users[0].id, role: 'applicant' },
    { userId: users[7].id, role: 'admin', staffAuthorized: true },
  ]);
  await db.insert(s.userProfiles).values(users.map((u, i) => ({ userId: u.id, displayName: 'Туршилт ' + i })));
  for (const [i, role] of (['organizer', 'volunteer', 'mentor', 'judge', 'judge', 'judge'] as const).entries()) {
    await db.insert(s.scopedRoleGrants).values({ role, userId: users[i + 1].id, eventId: id });
  }
  await db
    .insert(s.osForms)
    .values({ eventId: id, questions: [], revision: 1, policyVersion: 'TEST', policy: 'Туршилт', open: true });
  await db.insert(s.scopedRoleGrants).values({ role: 'sponsor', userId: users[8].id, eventId: id });
  await db.insert(s.osSchools).values({ eventId: id, key: 'сургууль', name: 'Сургууль' });
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3338'],
    { stdio: 'inherit', env: { ...process.env, APP_URL: origin, HTD_OWNER_EMAIL: users[7].email } },
  );
  const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE_PATH });
  const errors: string[] = [];
  async function open(i: number) {
    const p = await browser.newPage({
      viewport: { width: i === 1 ? 1280 : 390, height: 844 },
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', async (res) => {
      if (res.status() >= 400 && res.url().includes('/api/')) console.log(res.status(), new URL(res.url()).pathname);
    });
    p.on('dialog', (dlg) => dlg.accept());
    if (i) {
      const token = newToken();
      await db.insert(s.sessions).values({
        userId: users[i].id,
        tokenHash: hashToken(token),
        mfaAt: new Date(),
        expiresAt: new Date(Date.now() + 600000),
      });
      await p.context().addCookies([{ name: 'htd_session', value: token, url: origin }]);
      await p.goto(origin + '/event');
    }
    return p;
  }
  const fit = async (p: Page) =>
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflow');
  // Prefer a real button with that name: workspace titles can repeat an action label (e.g. «Ирц бүртгэх»).
  const click = async (p: Page, text: string) => {
    const button = p.getByRole('button', { name: text, exact: true }).filter({ visible: true });
    if (await button.count()) return button.first().click();
    return p.getByText(text, { exact: true }).filter({ visible: true }).first().click();
  };
  const save = async (p: Page, name: string) => {
    const response = p.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/api/v2/'));
    await click(p, name);
    const res = await response;
    assert(res.ok(), name + ' ' + res.status());
    await p.waitForTimeout(350);
  };
  try {
    await expect
      .poll(
        async () =>
          fetch(origin + '/api/health')
            .then((r) => r.ok)
            .catch(() => false),
        { timeout: 20000 },
      )
      .toBeTruthy();
    const p = await open(0);
    for (const role of ['builder', 'mentor']) {
      await p.goto(origin + '/event?apply=' + role);
      await expect(p.locator('.notice[role=status]')).toContainText('Бүртгэл одоогоор хаалттай');
      await expect(p.locator('a[href^="/register"]')).toHaveCount(0);
      await p.locator('a[href="/tutorials/' + role + '"]').click();
      await expect(p.locator('ol > li[id^="step-"]').first()).toBeVisible();
      await fit(p);
    }
    assert.equal((await p.request.post(origin + '/api/event-interest', { data: {} })).status(), 403);
    console.log('closed entry points, role tutorial links and legacy write refusal passed');
    await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_OPEN' }).where(eq(s.eventSettings.eventId, id));
    await p.goto(origin + '/apply');
    await expect(p).toHaveURL(origin + '/event');
    await p.goto(origin);
    await p.locator('a[href="/event"]').first().click();
    await click(p, 'Нэвтрэх');
    await p.locator('#email').fill(users[0].email);
    await p.locator('#password').fill(password);
    await p.locator('#password').press('Enter');
    await p.locator('[name=name]').fill('Сурагч');
    await p.locator('[name=school]').selectOption('Сургууль');
    // Adults are refused as builders before anything is sent.
    // Seven steps: basics → skill → intro → team → T-shirt → rules → review (no category at registration).
    await p.getByRole('radio', { name: '18 ба түүнээс дээш', exact: true }).check();
    await p.getByText('Дараах', { exact: true }).press('Enter');
    await expect(p.getByRole('status').first()).toContainText('18 нас хүрээгүй');
    await p.getByRole('radio', { name: '18 хүрээгүй', exact: true }).check();
    await p.getByText('Дараах', { exact: true }).press('Enter');
    await p.getByRole('radio', { name: 'Код', exact: true }).check();
    await click(p, 'Дараах');
    const intro = 'Би роботын код бичдэг.';
    await p.locator('textarea').fill(intro);
    await fit(p);
    await click(p, 'Дараах');
    await p.locator('[name=plan]').nth(2).check();
    await click(p, 'Буцах');
    await expect(p.locator('textarea')).toHaveValue(intro);
    await click(p, 'Буцах');
    await expect(p.getByRole('radio', { name: 'Код', exact: true })).toBeChecked();
    await click(p, 'Дараах');
    await click(p, 'Дараах');
    await expect(p.locator('[name=plan]').nth(2)).toBeChecked();
    await click(p, 'Дараах');
    await p.getByRole('radio', { name: 'M', exact: true }).check();
    await p.locator('[name=discord]').fill('fixture.handle');
    await expect(p.getByText('Discord-д нэгдэх')).toHaveAttribute('href', 'https://discord.gg/Eb2s3yFuVZ');
    await fit(p);
    await click(p, 'Дараах');
    await p.locator('[name=rules]').check();
    await p.locator('[name=guardian]').check();
    await click(p, 'Дараах');
    await expect(p.locator('#apply-step')).toContainText('7/7');
    await fit(p);
    await save(p, 'Хүсэлт илгээх');
    await expect(p.getByText(/Хүсэлтийг хүлээн авлаа/)).toBeVisible();
    const app = (await db.select().from(s.osApplications))[0];
    assert.equal(app.answers.intro, intro);
    assert.equal(app.answers.size, 'M');
    console.log('public → login → application, keyboard, Back, skill and bio saved');
    assert(!JSON.stringify(app.answers).includes('fixture.handle'));
    await click(p, 'Дүрэм');
    await expect(p.locator('main')).toContainText('Албан ёсны дүрмийн товч');
    await expect(p.locator('main')).toContainText('AI ашиглаж болно');
    await click(p, 'Юу авчрах вэ?');
    await expect(p.locator('main')).toContainText('Дархан · 3 сарын 13');
    await expect(p.locator('main')).toContainText('Бэлтгэлийн шалгах хуудас');
    await fit(p);
    await click(p, 'Миний мэдээлэл');
    await expect(p.locator('[name=discord]')).toHaveValue('fixture.handle');
    await p.locator('[name=size]').selectOption('L');
    await save(p, 'Хадгалах');
    await p.goto(origin + '/event');
    const candidate = await open(0);
    await candidate.goto(origin + '/event');
    await click(candidate, 'Mentor · Ментор');
    await click(candidate, 'Нэвтрэх');
    await candidate.locator('#email').fill(users[9].email);
    await candidate.locator('#password').fill(password);
    await candidate.locator('#password').press('Enter');
    const volunteer = async (page: Page) => {
      await page.locator('[name=name]').fill('Ментор');
      await page.locator('[name=expertise]').first().check();
      await page.locator('[name=bio]').fill('Би роботын код заадаг.');
      await page.locator('[name=adult]').check();
      await save(page, 'Менторын хүсэлт илгээх');
    };
    await volunteer(candidate);
    await expect(candidate.locator('main')).toContainText('Эрх нээгдээгүй');
    const authorized = await open(3);
    await volunteer(authorized);
    await expect(authorized.locator('main')).toContainText('Миний багууд');
    const org = await open(1);
    await click(org, 'AI холболт (MCP)');
    await org.locator('input[name=label]').fill('Туршилт');
    await save(org, 'Түлхүүр үүсгэх');
    const credential = org.getByLabel('MCP token', { exact: true });
    const bearer = await credential.inputValue();
    assert(bearer.startsWith('htdmcp_'));
    await click(org, 'Нуух');
    await expect(credential).toHaveCount(0);
    const summary = async () => {
      const response = await fetch(origin + '/api/mcp', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_operations_summary', arguments: {} } }),
      });
      assert.equal(response.status, 200);
      const { result } = await response.json();
      assert(result && !JSON.stringify(result).includes(bearer));
      return result;
    };
    assert.equal((await summary()).structuredContent.phase, 'REGISTRATION_OPEN');
    await save(org, 'Цуцлах · Revoke');
    assert.equal((await summary()).isError, true);
    console.log('organizer MCP issue, hide, authenticated HTTP summary and revocation passed');
    await click(org, 'Хүсэлт');
    await org.locator('summary').filter({ hasText: 'Сурагч' }).first().click();
    await org.locator('input[type=checkbox]').check();
    await save(org, 'Оролцох эрх батлах');
    await p.reload();
    await save(p, 'QR код авах');
    const token = await p.locator('code').innerText();
    await click(p, 'Багийн хэсэг');
    await p.locator('summary').first().click();
    await p.locator('[name=name]').fill('Нар');
    await p.locator('[name=open]').check();
    await p.locator('[name=skill]').selectOption('Код');
    await save(p, 'Баг үүсгэх');
    // A second accepted student uses the real discovery view and request endpoints.
    const [student] = await db.insert(s.users).values({ email: 'seeker@fixture.test', emailVerifiedAt: new Date(), passwordHash }).returning();
    users.push(student);
    await db.insert(s.userRoles).values({ userId: student.id, role: 'applicant' });
    await db.insert(s.userProfiles).values({ userId: student.id, displayName: 'Сурагч 2' });
    await db.insert(s.osApplications).values({
      eventId: id, queueNo: 2, userId: student.id, answers: app.answers, questions: app.questions,
      revision: app.revision, policyVersion: app.policyVersion, acceptedPolicy: app.acceptedPolicy,
      status: 'accepted', adult: false, verifiedAt: new Date(),
    });
    const guest = await open(users.length - 1);
    await click(guest, 'Багийн хэсэг');
    const card = guest.getByRole('article', { name: 'Нар', exact: true });
    await expect(card).toContainText('Код чадвартай гишүүн хайж байна');
    await expect(card).toContainText('3 сул байр');
    await fit(guest);
    await guest.getByRole('searchbox').fill('Таарахгүй');
    await expect(card).toHaveCount(0);
    await click(guest, 'Бүх багийг харах');
    await guest.getByRole('searchbox').fill('Нар');
    await save(guest, 'Нэгдэх хүсэлт');
    await expect(card).toContainText('Хүсэлт илгээсэн');
    await save(guest, 'Хүсэлт цуцлах');
    await expect(card.getByRole('button', { name: 'Нэгдэх хүсэлт' })).toBeVisible();
    console.log('recommendation, reason, seats, search reset, join request and cancellation passed');
    await click(org, 'Баг, ментор');
    await expect(org.locator('[name=mentor]')).toHaveValue(users[3].id);
    await save(org, 'Хуваарилах');
    const mentor = await open(3);
    await mentor.locator('[name=note]').fill('Туршилт');
    await save(mentor, 'Хадгалах');
    await click(org, 'Тоног төхөөрөмж');
    await org.locator('[name=name]').first().fill('Arduino иж бүрдэл');
    await save(org, 'Нэмэх');
    await click(org, 'Ажлын жагсаалт');
    await save(org, 'Бүртгэл хаах');
    await save(org, 'Эхлүүлэх');
    await save(org, 'Төсөл хүлээн авах');
    const scan = await open(2);
    await expect(scan).toHaveURL(/role=checkin/);
    assert.match((await scan.reload())!.headers()['permissions-policy'], /camera=\(self\)/);
    await scan.evaluate(
      async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 480;
        const timer = setInterval(() => canvas.getContext('2d')!.drawImage(image, 0, 0), 100);
        setTimeout(() => clearInterval(timer), 5000);
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: canvas.captureStream.bind(canvas, 10) });
      },
      await QRCode.toDataURL(token, { width: 480 }),
    );
    await save(scan, 'Камераар уншуулах');
    await expect(scan.locator('#checkin-result')).toContainText('Ирц бүртгэгдлээ');
    await scan.locator('[name=token]').fill(token);
    await save(scan, 'Ирц бүртгэх');
    await expect(scan.locator('#checkin-result')).toContainText('өмнө');
    await scan.getByRole('radio', { name: 'Гарах' }).click();
    await scan.locator('[name=token]').fill(token);
    await save(scan, 'Гарсныг бүртгэх');
    await expect(scan.locator('#checkin-result')).toContainText('Гарсныг бүртгэлээ');
    await expect(scan.locator('#checkin-result')).toContainText('Насанд хүрээгүй');
    await scan.getByRole('radio', { name: 'Ирэх' }).click();
    await scan.locator('[name=token]').fill(token);
    await save(scan, 'Ирц бүртгэх');
    await expect(scan.locator('#checkin-result')).toContainText('Дахин орлоо');
    await expect(scan.getByText('Миний сүүлийн уншуулалт')).toBeVisible();
    await fit(scan);
    await click(p, 'Тоног төхөөрөмж');
    await save(p, 'Багтаа захиалах');
    await p.locator('nav a').getByText('Төсөл илгээх').click();
    await p.locator('[name=title]').fill('Нарны гэрэл');
    await p.locator('[name=summary]').fill('Туршилтын гэрэл');
    await p.locator('[name=category]').selectOption('engineering');
    for (const field of ['problem', 'solution', 'evidence', 'contributions', 'mentorHelp', 'prior', 'ai', 'sources', 'future'])
      await p.locator(`[name=${field}]`).fill('Туршилт');
    await p.locator('[name=codeUrl]').fill('https://example.org/fixture');
    await p.getByRole('button', { name: 'Төсөл илгээх' }).click();
    await expect(p.getByText('booth-1')).toBeVisible();
    await fit(p);
    console.log('review, QR, team, mentor, stock, scan twice, project → booth-1');
    await click(org, 'Шүүлт');
    await org.locator('[name=name]').fill('Үндсэн');
    await save(org, 'Үүсгэх');
    await save(org, 'Шүүлт нээх');
    for (let i = 1; i <= 3; i++) {
      await org.locator('[name=judge]').selectOption(users[3 + i].id);
      await save(org, 'Томилох');
      const j = await open(3 + i);
      await j.locator('input[type=search]').fill(i === 1 ? '1' : i === 2 ? 'booth-1' : 'Нарны гэрэл');
      for (const field of await j.locator('input[type=number]').all()) await field.fill('8');
      await click(j, 'Үнэлгээ шалгах'); // review summary (package `judging`), then confirm locks the evaluation
      await j.locator('input[type=checkbox]').check();
      await save(j, 'Батлаад түгжих');
      await fit(j);
    }
    const admin = await open(7);
    await click(admin, 'Эрхийн удирдлага');
    await click(admin, 'Дүн нийтлэх');
    await admin.locator('input[type=checkbox]').check();
    await admin.locator('button[type=submit]').click();
    await click(admin, 'Дүн харуулах');
    await expect(admin.locator('main')).toContainText('Нарны гэрэл');
    console.log('three mobile judges → publication');
    const sponsor = await open(8);
    await click(sponsor, 'Миний мэдээлэл');
    await sponsor.locator('[name=name]').fill('Түнш ес');
    await sponsor.locator('[name=size]').selectOption('Шаардлагагүй');
    await sponsor.locator('[name=email]').check();
    await save(sponsor, 'Хадгалах');
    await click(org, 'Түншийн мэдээ');
    await org.locator('[name=body]').fill('Түншийн тусгай мэдээ');
    await org.locator('input[type=checkbox]').check();
    await save(org, 'Мэдээ нийтлэх');
    await click(sponsor, 'Түншийн мэдээ');
    await expect(sponsor.locator('main')).toContainText('Түншийн тусгай мэдээ');
    await expect(sponsor.locator('main')).not.toContainText(intro);
    await click(org, 'Подволк, энгэрийн үнэмлэх');
    await expect(org.locator('main')).toContainText('Түнш ес');
    await expect(org.locator('main')).not.toContainText('fixture.handle');
    console.log('sponsor profile, published notice, badge roster passed');
    await click(org, 'Түншүүд');
    const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } })
      .png()
      .toBuffer();
    await click(org, 'Түншийн өмнөөс лого оруулах');
    await org.locator('input[type=file]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: png });
    await org.locator('[name=alt]').first().fill('Туршилт');
    await save(org, 'Лого илгээх');
    await save(org, 'Батлах, нийтлэх');
    await p.goto(origin);
    await expect(p.locator('img[src^="/api/v2/logos/"]').first()).toBeAttached();
    console.log('organizer logo published', errors);
    // One pre-approved organizer can independently add Judge through the shared code.
    await admin.goto(origin + '/event?role=admin');
    await admin.locator('summary').filter({ hasText: 'Туршилт 1' }).first().click();
    await save(admin, 'Шүүгч · Урилгад зөвшөөрөх');
    await click(admin, 'Ажилтны урилга');
    await save(admin, 'Код үүсгэх');
    const code = await admin.getByLabel('Урилгын код').inputValue();
    await org.goto(origin + '/staff');
    await org.locator('[name=code]').fill(code);
    await click(org, 'Код шалгах');
    await expect(org.locator('main')).toContainText('Шүүгч · Урилга');
    await save(org, 'Урилга хүлээн авах');
    const dual = await open(1);
    await click(dual, 'Шүүгч');
    await expect(dual).toHaveURL(/role=judge/);
    await click(dual, 'Зохион байгуулагч');
    await expect(dual).toHaveURL(/role=org/);
    console.log('admin PIN → role-specific registration → separate Judge and Org');
    assert.equal(errors.length, 0);
  } catch (e) {
    for (const ctx of browser.contexts())
      for (const pg of ctx.pages())
        console.log('Page at failure:', new URL(pg.url()).pathname);
    throw e;
  } finally {
    await browser.close();
    server.kill();
  }
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
