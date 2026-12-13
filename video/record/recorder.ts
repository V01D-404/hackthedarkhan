// Screen recorder for tutorials: Chromium with Playwright `recordVideo`, a real mouse that moves smoothly (so
// hover states are captured), and a timeline JSON of scenes, cursor moves, clicks, typing and element boxes.
// Every time in the timeline is ms since the recording started. The raw video has no cursor; the Remotion
// composition draws one from the timeline.
//
// Soft mode (default): a step whose element is missing logs a warning into the timeline and the take goes on,
// so one renamed label does not throw away a whole recording. `--strict` turns warnings into failures.
import './pw-env';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { PRESETS } from '../lib/config';
import { ease } from '../lib/zoom';
import type { Box, Point, PresetName, Timeline, TimelineEvent } from '../lib/types';

export type Target = Locator | Point;
export interface StepOptions {
  /** Name used for zoom targets (`label:<label>`) and warnings. */
  label?: string;
  durationMs?: number;
}

export interface RecorderOptions {
  tutorial: string;
  preset?: PresetName;
  /** Directory for `<tutorial>.webm` and `<tutorial>.timeline.json`. */
  outDir: string;
  executablePath?: string;
  headless?: boolean;
  strict?: boolean;
  /** Cookies to install before the first navigation (e.g. the synthetic session). */
  cookies?: Parameters<BrowserContext['addCookies']>[0];
  /** Multiplies every pause and cursor move (0.5 = twice as fast while iterating). */
  pace?: number;
  /** Per-action timeout for locators, ms. */
  timeoutMs?: number;
  /** Prefer reduced motion so page transitions do not blur the recording. */
  reducedMotion?: 'reduce' | 'no-preference';
}

export const SYNC_COLOR = '#ff00ff';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Recorder {
  readonly page: Page;
  readonly context: BrowserContext;
  private readonly browser: Browser;
  private readonly opts: Required<Omit<RecorderOptions, 'cookies' | 'executablePath'>> & Pick<RecorderOptions, 'executablePath'>;
  private readonly events: TimelineEvent[] = [];
  private readonly warnings: string[] = [];
  private t0 = 0;
  private cursor: Point;
  private sceneOpen = false;
  private syncAt = 0;

  private constructor(browser: Browser, context: BrowserContext, page: Page, opts: Recorder['opts']) {
    this.browser = browser;
    this.context = context;
    this.page = page;
    this.opts = opts;
    const vp = PRESETS[opts.preset].viewport;
    this.cursor = { x: Math.round(vp.width * 0.62), y: Math.round(vp.height * 0.58) };
  }

  static async launch(options: RecorderOptions): Promise<Recorder> {
    const preset = options.preset ?? 'landscape';
    const p = PRESETS[preset];
    const opts = {
      tutorial: options.tutorial,
      preset,
      outDir: options.outDir,
      executablePath: options.executablePath ?? (process.env.PW_EXECUTABLE_PATH || undefined),
      headless: options.headless ?? true,
      strict: options.strict ?? false,
      pace: options.pace ?? 1,
      timeoutMs: options.timeoutMs ?? 8000,
      reducedMotion: options.reducedMotion ?? 'reduce',
    };
    mkdirSync(opts.outDir, { recursive: true });
    const tmp = path.join(opts.outDir, '.tmp-' + opts.tutorial);
    rmSync(tmp, { recursive: true, force: true });
    // Chromium's screencast frames are CSS-px sized; forcing the device scale factor makes the phone preset sharp.
    const args = p.deviceScaleFactor !== 1 ? [`--force-device-scale-factor=${p.deviceScaleFactor}`] : [];
    const browser = await chromium.launch({ executablePath: opts.executablePath, headless: opts.headless, args });
    const context = await browser.newContext({
      viewport: p.viewport,
      deviceScaleFactor: p.deviceScaleFactor,
      isMobile: p.mobile,
      hasTouch: p.mobile,
      locale: 'mn-MN',
      timezoneId: 'Asia/Ulaanbaatar',
      reducedMotion: opts.reducedMotion,
      recordVideo: { dir: tmp, size: p.video },
    });
    if (options.cookies?.length) await context.addCookies(options.cookies);
    const page = await context.newPage();
    const rec = new Recorder(browser, context, page, opts);
    rec.t0 = performance.now();
    page.setDefaultTimeout(opts.timeoutMs);
    // Native confirm() dialogs are accepted (organizer phase buttons ask before changing state).
    page.on('dialog', (d) => void d.accept());
    await rec.sync();
    return rec;
  }

  /** ms since the recording started. */
  now() {
    return Math.round(performance.now() - this.t0);
  }

  private log(e: TimelineEvent) {
    this.events.push(e);
  }

  /**
   * A solid sync frame at the very start: the render step finds the first frame of this colour in the video and
   * uses it to correct the small offset between this clock and the video's own start.
   */
  private async sync() {
    // Warm up the screencast first: Chromium may deliver its first frames late, or at a smaller size anchored
    // top-left, so a sync frame painted right away can be missing from the video. An animated neutral page makes
    // it emit frames until it runs at full size.
    await this.page.setContent(
      '<html><body style="margin:0;background:#f3e9d7"><div style="width:8px;height:8px;background:#e6dccb;' +
        'animation:w .2s linear infinite alternate"></div><style>@keyframes w{to{transform:translateX(40px)}}</style></body></html>',
    );
    await sleep(1200);
    await this.page.setContent(`<html><body style="margin:0;background:${SYNC_COLOR}"></body></html>`);
    await this.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    this.syncAt = this.now();
    // Long enough to survive a slow first screencast frame.
    await sleep(900);
    await this.page.setContent('<html><body style="margin:0;background:#f3e9d7"></body></html>');
  }

  private warn(message: string) {
    if (this.opts.strict) throw new Error(message);
    const text = `[${this.opts.tutorial}] ${message}`;
    console.warn('warn:', text);
    this.warnings.push(message);
    this.log({ type: 'warn', t: this.now(), message });
  }

  /** Run a step; in soft mode a failure becomes a timeline warning. Returns false when the step failed. */
  async step(name: string, fn: () => Promise<unknown>): Promise<boolean> {
    try {
      await fn();
      return true;
    } catch (e) {
      this.warn(`${name}: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
      return false;
    }
  }

  /** Start a scene (ends the previous one). Scene ids must match `video/config/<tutorial>.json`. */
  async scene(id: string, title?: string) {
    this.sceneOpen = true;
    this.log({ type: 'scene', t: this.now(), id, title });
  }

  async goto(url: string) {
    await this.step('goto ' + url, async () => {
      await this.page.goto(url, { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
    });
  }

  async pause(ms: number) {
    const t = this.now();
    await sleep(ms * this.opts.pace);
    this.log({ type: 'pause', t, end: this.now() });
  }

  private async resolve(target: Target, label?: string): Promise<{ point: Point; box?: Box } | null> {
    if (!('click' in target)) return { point: target };
    const loc = target.first();
    await loc.waitFor({ state: 'visible' });
    await loc.scrollIntoViewIfNeeded();
    await sleep(120);
    const box = await loc.boundingBox();
    if (!box) throw new Error(`${label ?? 'element'} has no box`);
    const tag = await loc.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
    // Text fields: aim at the left part, where a person would click to type.
    const textLike = tag === 'input' || tag === 'textarea';
    const point = {
      x: Math.round(textLike ? box.x + Math.min(48, box.width / 4) : box.x + box.width / 2),
      y: Math.round(box.y + box.height / 2),
    };
    return { point, box: { x: box.x, y: box.y, width: box.width, height: box.height } };
  }

  /** Animate the real mouse to the target with ease-in-out, and log the move. */
  async moveTo(target: Target, opts: StepOptions = {}) {
    return this.step('move ' + (opts.label ?? 'point'), async () => {
      const r = await this.resolve(target, opts.label);
      if (!r) return;
      await this.glide(r.point, opts, r.box);
    });
  }

  private async glide(to: Point, opts: StepOptions, box?: Box) {
    const from = this.cursor;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.round((opts.durationMs ?? Math.min(1100, 380 + dist * 0.55)) * this.opts.pace);
    const t = this.now();
    if (dist >= 1 && duration > 0) {
      const steps = Math.max(8, Math.round(duration / 16));
      const start = performance.now();
      for (let i = 1; i <= steps; i++) {
        const p = ease('inOut', i / steps);
        await this.page.mouse.move(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p);
        const due = start + (duration * i) / steps;
        const wait = due - performance.now();
        if (wait > 0) await sleep(wait);
      }
    }
    this.cursor = to;
    this.log({ type: 'move', t, end: this.now(), from, to, label: opts.label, box });
  }

  /** Move to the element and click it with the real mouse. */
  async click(target: Target, opts: StepOptions = {}) {
    return this.step('click ' + (opts.label ?? 'point'), async () => {
      const r = await this.resolve(target, opts.label);
      if (!r) return;
      await this.glide(r.point, opts, r.box);
      await sleep(90 * this.opts.pace);
      this.log({ type: 'click', t: this.now(), x: r.point.x, y: r.point.y, label: opts.label, box: r.box });
      await this.page.mouse.down();
      await sleep(70);
      await this.page.mouse.up();
      await sleep(250 * this.opts.pace);
    });
  }

  /** Click a field and type like a person. `secret` text is never written to the timeline. */
  async type(target: Locator, text: string, opts: StepOptions & { secret?: boolean; perCharMs?: number; clear?: boolean } = {}) {
    return this.step('type ' + (opts.label ?? 'field'), async () => {
      const r = await this.resolve(target, opts.label);
      if (!r) return;
      await this.glide(r.point, opts, r.box);
      this.log({ type: 'click', t: this.now(), x: r.point.x, y: r.point.y, label: opts.label, box: r.box });
      await target.first().click();
      if (opts.clear !== false) await target.first().fill('');
      const t = this.now();
      await this.page.keyboard.type(text, { delay: (opts.perCharMs ?? 55) * this.opts.pace });
      this.log({ type: 'type', t, end: this.now(), label: opts.label, box: r.box, chars: text.length, secret: opts.secret || undefined });
      await sleep(200 * this.opts.pace);
    });
  }

  /** Choose an option in a native <select>. The picker itself is not drawn in headless video; the value is. */
  async select(target: Locator, option: string | { index: number } | { label: string }, opts: StepOptions = {}) {
    return this.step('select ' + (opts.label ?? 'select'), async () => {
      const r = await this.resolve(target, opts.label);
      if (!r) return;
      await this.glide(r.point, opts, r.box);
      this.log({ type: 'click', t: this.now(), x: r.point.x, y: r.point.y, label: opts.label, box: r.box });
      await target.first().selectOption(option);
      await sleep(350 * this.opts.pace);
    });
  }

  /** Tick a checkbox by clicking it with the mouse. */
  async check(target: Locator, opts: StepOptions = {}) {
    return this.step('check ' + (opts.label ?? 'checkbox'), async () => {
      if (await target.first().isChecked().catch(() => false)) return;
      const ok = await this.click(target, opts);
      if (ok && !(await target.first().isChecked())) await target.first().check();
    });
  }

  /** Press a key (e.g. Enter to submit a focused form). */
  async press(key: string) {
    return this.step('press ' + key, async () => {
      await this.page.keyboard.press(key);
      await sleep(300 * this.opts.pace);
    });
  }

  /** Reload the page (after a background step changed server state) and let it settle. */
  async reload() {
    await this.step('reload', async () => {
      await this.page.reload({ waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
    });
  }

  /** Log an element box without moving (zoom target `mark:<name>`). */
  async mark(name: string, target: Locator) {
    return this.step('mark ' + name, async () => {
      const r = await this.resolve(target, name);
      if (r?.box) this.log({ type: 'mark', t: this.now(), name, box: r.box });
    });
  }

  /** Smooth wheel scroll (positive = down). */
  async scroll(dy: number, durationMs = 700) {
    const t = this.now();
    const steps = Math.max(6, Math.round((durationMs * this.opts.pace) / 30));
    let done = 0;
    for (let i = 1; i <= steps; i++) {
      const target = Math.round(dy * ease('inOut', i / steps));
      await this.page.mouse.wheel(0, target - done);
      done = target;
      await sleep((durationMs * this.opts.pace) / steps);
    }
    this.log({ type: 'scroll', t, end: this.now(), dy });
  }

  /** Wait for a server round-trip after an action (mutating /api/ request), without failing the take. */
  async waitForSave(action: () => Promise<unknown>, label: string) {
    const response = this.page
      .waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/api/'), { timeout: this.opts.timeoutMs })
      .catch(() => null);
    await action();
    const res = await response;
    if (!res) this.warn(`${label}: no save request seen`);
    else if (!res.ok()) this.warn(`${label}: server answered ${res.status()}`);
    await sleep(400 * this.opts.pace);
  }

  /** Close the browser, move the video into place and write the timeline. */
  async finish(): Promise<{ video: string; timeline: string; warnings: string[] }> {
    const end = this.now();
    const vp = PRESETS[this.opts.preset];
    const video = this.page.video();
    await this.context.close();
    const tmpPath = video ? await video.path() : null;
    await this.browser.close();
    const scenes = this.events
      .filter((e): e is Extract<TimelineEvent, { type: 'scene' }> => e.type === 'scene')
      .map((s, i, all) => ({ id: s.id, title: s.title, start: s.t, end: i + 1 < all.length ? all[i + 1].t : end }));
    if (!this.sceneOpen) this.warnings.push('no scenes were logged');
    const timeline: Timeline & { sync: { t: number; color: string } } = {
      version: 1,
      tutorial: this.opts.tutorial,
      preset: this.opts.preset,
      viewport: vp.viewport,
      video: vp.video,
      cursorStart: this.events.find((e): e is Extract<TimelineEvent, { type: 'move' }> => e.type === 'move')?.from ?? this.cursor,
      startedAt: new Date(Date.now() - end).toISOString(),
      durationMs: end,
      events: this.events,
      scenes,
      warnings: this.warnings,
      sync: { t: this.syncAt, color: SYNC_COLOR },
    };
    const videoOut = path.join(this.opts.outDir, this.opts.tutorial + '.webm');
    const timelineOut = path.join(this.opts.outDir, this.opts.tutorial + '.timeline.json');
    if (!tmpPath || !existsSync(tmpPath)) throw new Error('Playwright did not write a video');
    renameSync(tmpPath, videoOut);
    rmSync(path.dirname(tmpPath), { recursive: true, force: true });
    writeFileSync(timelineOut, JSON.stringify(timeline, null, 2) + '\n');
    return { video: videoOut, timeline: timelineOut, warnings: this.warnings };
  }

  /** Abort without keeping a video (used on fatal errors). */
  async abort() {
    await this.context.close().catch(() => undefined);
    await this.browser.close().catch(() => undefined);
  }
}

/** Default Chromium: PW_EXECUTABLE_PATH, else the first Playwright-managed Chromium under /opt/pw-browsers. */
export function defaultChromium(): string | undefined {
  if (process.env.PW_EXECUTABLE_PATH) return process.env.PW_EXECUTABLE_PATH;
  const base = '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  for (const dir of readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
    for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const exe = path.join(base, dir, sub, 'chrome');
      if (existsSync(exe)) return exe;
    }
  }
  return undefined;
}
