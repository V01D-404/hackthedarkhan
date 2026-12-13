'use client';

import { useLang } from '@/lib/i18n/lang';
import type { Tutorial } from './content';

export function LessonFilm({ tutorial }: { tutorial: Tutorial }) {
  const { t } = useLang();
  if (tutorial.slug === 'admin' || tutorial.slug === 'sponsor') return null;
  // One continuous lesson covers the scanner, EXPO and scoring.
  const file = '/media/tutorials/' + (tutorial.slug === 'checkin' ? 'judge' : tutorial.slug);
  return (
    <section aria-labelledby="lesson-film" className="border-b border-charcoal bg-charcoal text-cream">
      <div className="mx-auto grid max-w-[1440px] items-center gap-6 px-4 py-8 md:px-8 lg:grid-cols-[1fr_2fr] xl:px-12">
        <div>
          <p className="eyebrow text-on-dark-muted">HTD 2027 / {tutorial.index}</p>
          <h2 id="lesson-film" className="mt-3 font-display text-4xl font-extrabold uppercase md:text-6xl">
            {t('Видео заавар', 'Video guide')}
          </h2>
          <p className="mt-4 max-w-sm text-base text-on-dark-muted">
            {t(
              'Туршилтын бүртгэлээр үзүүлэв. Монгол дуу, хадмалтай.',
              'Recorded with test accounts. Mongolian audio and captions.',
            )}
          </p>
          <a
            className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
            href={file + '.mn.srt'}
            download
          >
            {t('Хадмал татах', 'Download captions')} · SRT
          </a>
        </div>
        <video
          aria-label={t(tutorial.title)}
          className="aspect-video w-full border border-charcoal-3 bg-charcoal"
          controls
          playsInline
          preload="none"
          poster={file + '.webp'}
          src={file + '.mp4'}
        >
          <track kind="captions" srcLang="mn" label="Монгол" src={file + '.mn.vtt'} />
          <a href={file + '.mp4'}>{t('Видеог татах', 'Download video')}</a>
        </video>
      </div>
    </section>
  );
}
