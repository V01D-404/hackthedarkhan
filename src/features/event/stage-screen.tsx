'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import Image from 'next/image';
import { Wordmark } from './visuals';
import './stage.css';

const subscribe = () => () => {};

export function StageScreen({ children, edition }: { children: ReactNode; edition: string }) {
  const [full, toggle] = useState(false);
  const available = useSyncExternalStore(
    subscribe,
    () => !!document.fullscreenEnabled,
    () => false,
  );
  const [failed, fail] = useState(false);
  useEffect(() => {
    const changed = () => toggle(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const Icon = full ? Minimize : Maximize;
  return (
    <main id="main" className="htd-stage">
      <Image
        className="stage-imprint"
        unoptimized
        src="/brand/mark_transparent_derived.webp"
        alt=""
        width={800}
        height={780}
      />
      <header>
        <Wordmark />
        <div className="eyebrow">{edition}</div>
        {available && !failed && (
          <button
            type="button"
            aria-label={full ? 'Дэлгэцийг багасгах' : 'Бүтэн дэлгэц'}
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
              } catch {
                fail(true);
              }
            }}
          >
            <Icon aria-hidden />
          </button>
        )}
      </header>
      {children}
    </main>
  );
}
