'use client';

import QRCode from 'qrcode';
import { useMemo } from 'react';
import { BrandMark } from '@/components/brand/brand';
import { cx, DemoTag, StatusTag, TrackTag } from '@/components/ui/primitives';
import type { Applicant } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

/** Real, scannable QR (4-module quiet zone) rendered as SVG from the local `qrcode` library. Encodes ONLY the opaque token. */
export function QrCode({ value, size = 168, className }: { value: string; size?: number; className?: string }) {
  const { t } = useLang();
  const { path, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    let d = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (data[r * count + c]) d += `M${c} ${r}h1v1h-1z`;
    return { path: d, n: count };
  }, [value]);
  return (
    <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} width={size} height={size} role="img" aria-label={t(`QR код, агуулга: ${value}`, `QR code, contents: ${value}`)} className={cx('block rounded-xs bg-white', className)} shapeRendering="crispEdges">
      <rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" />
      <path d={path} fill="#171717" />
    </svg>
  );
}

export function checkInLabel(a: Applicant): { tone: 'success' | 'neutral' | 'info'; label: L } {
  if (a.checkIn.checkedOutAt) return { tone: 'info', label: l(`Гарсан ${a.checkIn.checkedOutAt}`, `Left ${a.checkIn.checkedOutAt}`) };
  if (a.checkIn.checkedInAt) return { tone: 'success', label: l(`Check-in ${a.checkIn.checkedInAt}`, `Check-in ${a.checkIn.checkedInAt}`) };
  return { tone: 'neutral', label: l('Check-in хүлээгдэж буй', 'Check-in pending') };
}

/** Badge-style ticket. Shows role + display name only (BRAND_GUIDE: badge with role and display name). */
export function TicketCard({ applicant, compact = false }: { applicant: Applicant; compact?: boolean }) {
  const { t } = useLang();
  const ci = checkInLabel(applicant);
  return (
    <article aria-label={t(`${applicant.displayName}-ийн DEMO тасалбар`, `DEMO ticket for ${applicant.displayName}`)} className="relative overflow-hidden rounded-lg border border-line-strong bg-paper">
      <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-line-strong px-4 py-3">
        <div className="flex items-center gap-2">
          <BrandMark size={26} />
          <p className="font-display text-sm leading-[0.85] font-extrabold uppercase">
            Hack the
            <br />
            Darkhan
          </p>
        </div>
        <DemoTag>{t('DEMO тасалбар', 'DEMO ticket')}</DemoTag>
      </div>
      <div className={cx('grid gap-4 p-4', compact ? 'grid-cols-[1fr_auto] items-center' : 'sm:grid-cols-[1fr_auto] sm:items-center')}>
        <div className="min-w-0">
          <p className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">Builder</p>
          <p className="mt-1 text-lg font-bold">{applicant.displayName}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <TrackTag id={applicant.category} />
            <StatusTag tone="neutral">{applicant.ageBand}</StatusTag>
            <StatusTag tone={applicant.status === 'accepted' ? 'success' : 'warning'}>{applicant.status === 'accepted' ? t('Хүлээн авсан', 'Accepted') : applicant.status === 'waitlist' ? t('Хүлээлгэд', 'Waitlisted') : t('Хянагдаж буй', 'In review')}</StatusTag>
          </div>
          <p className="mt-4 font-mono text-[15px] font-semibold tracking-wider" aria-label={t(`Токен ${applicant.ticketToken.split('').join(' ')}`, `Token ${applicant.ticketToken.split('').join(' ')}`)}>
            {applicant.ticketToken}
          </p>
          <p className="mt-1 text-xs text-muted">{t('QR зөвхөн энэ зохиомол токеныг агуулна — нэр, хувийн мэдээлэлгүй.', 'The QR holds only this fictional token — no name or personal data.')}</p>
        </div>
        <div className="flex flex-col items-center gap-2 justify-self-center">
          <QrCode value={applicant.ticketToken} size={compact ? 120 : 156} className="border border-line" />
          <StatusTag tone={ci.tone}>{t(ci.label)}</StatusTag>
        </div>
      </div>
      <span aria-hidden className="absolute right-3 bottom-3 grid grid-cols-2 gap-0.5 opacity-80">
        <span className="size-1.5 bg-cobalt" />
        <span className="size-1.5" />
        <span className="size-1.5" />
        <span className="size-1.5 bg-cobalt" />
      </span>
    </article>
  );
}
