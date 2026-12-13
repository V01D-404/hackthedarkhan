'use client';
import { useState } from 'react';
import { sound } from '@/components/motion/sound';

type Criterion = { key: string; label: string; weight: number };

// Keep numeric controls for keyboard entry. The strip and typed input share a single form value.
export function ScoreStrip({ criteria, values }: { criteria: Criterion[]; values?: Record<string, number> | null }) {
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(criteria.map((c) => [c.key, String(values?.[c.key] ?? '')])),
  );
  const valid = criteria.filter((c) => /^(?:[0-9]|10)$/.test(scores[c.key]));
  const total = valid.reduce((sum, c) => sum + (Number(scores[c.key]) * c.weight) / 10, 0);
  return (
    <div className="desk-rubric">
      <div className="desk-total">
        <span>
          Миний оноо{' '}
          <small>
            {valid.length} / {criteria.length} шалгуур
          </small>
        </span>
        <strong aria-live="polite">
          {Number(total.toFixed(1))} <span>/ 100</span>
        </strong>
      </div>
      {criteria.map((c) => {
        const select = (score: string) => setScores((prev) => ({ ...prev, [c.key]: score }));
        return (
          <div className="desk-score" key={c.key}>
            <label>
              <span>
                {c.label} <b>{c.weight}%</b>
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={10}
                placeholder="0–10"
                name={'score-' + c.key}
                value={scores[c.key]}
                onChange={(e) => select(e.target.value)}
              />
            </label>
            <div role="group" aria-label={c.label}>
              {Array.from({ length: 11 }, (_, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={String(i) === scores[c.key]}
                  onClick={() => {
                    select(String(i));
                    sound('next');
                  }}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
