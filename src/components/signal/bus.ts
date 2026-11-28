// Tiny shared state between React and the WebGL sculpture. Module-level on purpose: it survives
// client-side navigation, so the opening sequence plays once per visit, not on every route change.
export const signalBus = {
  /** The opening choreography has already been shown in this visit. */
  opened: false,
  /** Selected track (0–2) for the "row" pose. */
  active: 0,
  /** Last measured render stats (read by QA tooling). */
  stats: { fps: 0, dpr: 0, frames: 0 },
};

/** Selects the track whose ray steps forward in the exhibition scene. */
export function setActiveTrack(i: number) {
  signalBus.active = i;
}
