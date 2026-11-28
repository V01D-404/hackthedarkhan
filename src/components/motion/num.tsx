'use client';

/** A number that ticks when its value changes (dashboards). Screen readers just get the value. */
export function Num({ value }: { value: number | string }) {
  return (
    <span key={String(value)} className="num-tick tabular-nums">
      {value}
    </span>
  );
}
