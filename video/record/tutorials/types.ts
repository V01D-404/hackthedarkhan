import type { Recorder } from '../recorder';
import type { UI } from '../selectors';
import type { Person, Take } from '../seed';
import type * as seed from '../seed';
import type { PresetName } from '../../lib/types';

export interface ScriptContext {
  rec: Recorder;
  ui: UI;
  /** App origin, e.g. http://127.0.0.1:3338 */
  base: string;
  take: Take;
  /** Server-side background steps (never on camera). */
  bg: Pick<typeof seed, 'admit' | 'requestToJoin' | 'acceptInvite' | 'assignMentor' | 'setPhase'>;
  /** Replace the browser session with a fresh one for another synthetic account. */
  signInAs: (p: Person) => Promise<void>;
  /** Sign in through the real login form (email + synthetic password). */
  loginForm: (p: Person) => Promise<void>;
}

export interface TutorialScript {
  slug: string;
  /** Default capture preset (overridable with --preset). */
  preset: PresetName;
  /** `session`: start signed in as take.user; `none`: start signed out. */
  start: 'session' | 'none';
  run: (ctx: ScriptContext) => Promise<void>;
}
