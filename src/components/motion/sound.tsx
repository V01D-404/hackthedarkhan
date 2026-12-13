'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

// A short plucked fifth, with the octave reserved for the three-ray signature.
const motifs = {
  intro: [440, 660, 880],
  next: [660],
  back: [440],
  saved: [587, 880],
  repeat: [494, 494],
  error: [330, 247],
};
const preference = 'htd-sound';
let enabled = false;
let audio: AudioContext | undefined;

export function sound(cue: keyof typeof motifs) {
  if (!enabled || !audio || audio.state !== 'running') return;
  const ctx = audio;
  motifs[cue].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.085;
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();
    osc.frequency.setValueAtTime(hz * 1.02, at);
    osc.frequency.exponentialRampToValueAtTime(hz, at + 0.02);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.065, at + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    osc.connect(envelope).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.2);
  });
}

function storedPreference() {
  try {
    return localStorage.getItem(preference) === 'on';
  } catch {
    return enabled;
  }
}
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener('htd:sound', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('htd:sound', refresh);
  };
}

export function SoundSwitch({ label = 'Дуу' }: { label?: string }) {
  const on = useSyncExternalStore(subscribe, storedPreference, () => false);
  const supported = useSyncExternalStore(
    subscribe,
    () => !!window.AudioContext,
    () => false,
  );
  const [unsupported, disable] = useState(false);
  useEffect(() => {
    enabled = supported && on;
    if (!enabled) return;
    const unlock = () => {
      if (!enabled) return;
      try {
        audio ??= new AudioContext();
        if (audio.state === 'suspended') void audio.resume().catch(() => disable(true));
      } catch {
        disable(true);
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [on, supported]);

  const toggle = async () => {
    enabled = !on;
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off');
    } catch {
      /* Session only. */
    }
    window.dispatchEvent(new Event('htd:sound'));
    if (!enabled) return;
    try {
      audio ??= new AudioContext();
      await audio.resume();
      sound('intro');
    } catch {
      enabled = false;
      disable(true);
    }
  };
  if (unsupported || !supported) return null;
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      className="htd-sound inline-flex min-h-11 items-center gap-2 px-3 font-semibold"
      aria-pressed={on}
      onClick={toggle}
    >
      <Icon size={18} aria-hidden />
      {label}
    </button>
  );
}
