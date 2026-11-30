'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/primitives';

export function CameraScanner({ onCode }: { onCode: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(onCode);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { callback.current = onCode; }, [onCode]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    const node = video.current;
    async function start() {
      try {
        const { default: decode } = await import('jsqr');
        if (cancelled || !node) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
        if (cancelled) { stop(); return; }
        node.srcObject = stream;
        await node.play();
        const frame = document.createElement('canvas');
        frame.width = 480;
        const ctx = frame.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Camera canvas unavailable');
        function scan() {
          if (cancelled || !node || !ctx) return;
          if (node.readyState >= 2 && node.videoWidth) {
            frame.height = Math.max(1, Math.round(frame.width * node.videoHeight / node.videoWidth));
            ctx.drawImage(node, 0, 0, frame.width, frame.height);
            const pixels = ctx.getImageData(0, 0, frame.width, frame.height);
            const code = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })?.data;
            if (code && /^HTD-[A-Z0-9]{4}(?:-[A-Z0-9]{4}){2}$/.test(code)) {
              stop();
              setActive(false);
              callback.current(code);
              return;
            }
          }
          timer = setTimeout(scan, 150);
        }
        scan();
      } catch {
        if (!cancelled) {
          setError('Камер нээгдсэнгүй. Тасалбарын кодыг гараар оруулна уу.');
          setActive(false);
        }
        stop();
      }
    }
    void start();
    return stop;
  }, [active]);

  return <div className="space-y-2">
    <Button variant="outline" onClick={() => { setError(''); setActive(!active); }}>{active ? 'Камер хаах' : 'Камераар уншуулах'}</Button>
    {active && <video ref={video} className="max-h-60 w-full rounded-md bg-charcoal object-contain" muted playsInline aria-label="Тасалбар уншуулах камер" />}
    {error && <p role="status" className="text-sm text-warning">{error}</p>}
  </div>;
}
