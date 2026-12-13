'use client';

// Tutorials index — the rays frame the headline like the other inner pages; below, the closed state,
// the four request states, the fixed event facts and one card per role guide.
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { COVER, NextPage, PageHero, WIDE } from '@/components/public/page-kit';
import { SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { FACTS, STATES, TUTORIALS, type Tutorial } from './content';
import { ClosedNotice, UiLabel } from './parts';

export function TutorialIndex() {
  const { t } = useLang();
  const people = TUTORIALS.filter((x) => x.group === 'people');
  const staff = TUTORIALS.filter((x) => x.group === 'staff');
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        index="E"
        eyebrow={t('Заавар', 'Tutorials')}
        title={t('Алхам алхмаар.', 'Step by step.')}
        narrow="lg:max-w-[64%]"
        size="text-[14vw] md:text-[clamp(3rem,min(8.6vw,17svh),8.75rem)]"
        lede={t(
          'Оролцогч, ментор, ирцийн ажилтан, шүүгч, зохион байгуулагч, эрхийн админ, түнш бүрд зориулсан бодит дэлгэцийн нэртэй заавар. Жишээ өгөгдөл бүгд зохиомол.',
          'Guides for builders, mentors, check-in staff, judges, organisers, role admins and partners, using the real on-screen labels. All example data is synthetic.',
        )}
        stage={<SignalStage pose="row" className="pointer-events-none absolute inset-0 md:left-[56%]" />}
      >
        <dl className="grid grid-cols-3 border-y border-charcoal bg-cream/70">
          {[
            [t('Заавар', 'Guides'), TUTORIALS.length],
            [t('Сурагчийн суудал', 'Student seats'), 150],
            [t('Ментор', 'Mentors'), 20],
          ].map(([label, n], i) => (
            <div key={String(label)} className={cx('px-3 py-4', i > 0 && 'border-l border-charcoal')}>
              <dt className="eyebrow text-muted">{label}</dt>
              <dd className="font-display mt-1 text-5xl leading-none font-extrabold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </PageHero>

      <div className={COVER}>
        <ClosedNotice />

        <section aria-labelledby="states-h" className="border-b border-charcoal">
          <div className={cx(WIDE, 'py-14 lg:py-20')}>
            <h2 id="states-h" className="eyebrow text-muted">
              01 — {t('Хүсэлтийн төлөв', 'Request states')}
            </h2>
            <p className="font-display mt-3 max-w-4xl text-[clamp(2rem,4.4vw,3.75rem)] leading-[0.95] font-extrabold uppercase">
              {t('Хүсэлт илгээсэн нь эрх батлагдсан гэсэн үг биш.', 'A submitted request is not an admission.')}
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {STATES.map((s) => (
                <li key={s.key} className="flex flex-col border border-charcoal bg-paper p-5">
                  <StatusTag tone={s.tone} className="self-start">
                    {t(s.name)}
                  </StatusTag>
                  <p className="mt-4 text-sm font-semibold text-muted">{t('Дэлгэц дээр', 'On screen')}</p>
                  <p className="mt-1">
                    <UiLabel>{s.ui}</UiLabel>
                  </p>
                  <p className="mt-4 text-base leading-7">{t(s.body)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="guides-h" className="border-b border-charcoal">
          <div className={cx(WIDE, 'py-14 lg:py-20')}>
            <h2 id="guides-h" className="eyebrow text-muted">
              02 — {t('Оролцогч ба ментор', 'Builders and mentors')}
            </h2>
            <GuideGrid items={people} />
            <h2 className="eyebrow mt-14 text-muted">03 — {t('Ажилтан ба түнш', 'Staff and partners')}</h2>
            <p className="mt-3 max-w-3xl text-base leading-7">
              {t(
                'Ажилтан, түншийн дэлгэц зөвхөн зөвшөөрсөн, имэйлээ баталгаажуулсан, хоёр алхамт баталгаажуулалттай дансанд нээгдэнэ. Энд зөвхөн нийтэд ил заавар байна.',
                'Staff and partner screens open only for approved, email-verified accounts with two-step verification. Only public guidance is here.',
              )}
            </p>
            <GuideGrid items={staff} />
          </div>
        </section>

        <section aria-labelledby="facts-h" className="bg-paper">
          <div className={cx(WIDE, 'grid gap-x-8 gap-y-8 py-14 lg:grid-cols-12 lg:py-20')}>
            <div className="lg:col-span-4">
              <h2 id="facts-h" className="eyebrow text-muted">
                04 — {t('Тогтсон нөхцөл', 'Fixed conditions')}
              </h2>
              <p className="mt-3 text-base leading-7">
                {t('Огноог зохион байгуулагч сонгосон; байрны бичгээр өгөх зөвшөөрөл, шагналын санхүүжилт баталгаажаагүй.', 'The date is organizer-selected; written venue permission and award funding are not yet confirmed.')}
              </p>
            </div>
            <dl className="border-t border-charcoal lg:col-span-8">
              {FACTS.map((f) => (
                <div key={f.label.mn} className="grid gap-1 border-b border-charcoal py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                  <dt className="eyebrow pt-1 text-muted">{t(f.label)}</dt>
                  <dd>
                    <p className="text-lg leading-7 font-semibold">{t(f.value)}</p>
                    {f.note && <p className="mt-1 text-sm leading-6 text-muted">{t(f.note)}</p>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>

      <NextPage href="/faq" label="FAQ" kicker="D" />
    </div>
  );
}

function GuideGrid({ items }: { items: Tutorial[] }) {
  const { t } = useLang();
  return (
    <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {items.map((g) => (
        <li key={g.slug}>
          <Link href={`/tutorials/${g.slug}`} className="group flex h-full min-h-56 flex-col border border-charcoal bg-paper p-5 transition-colors hover:bg-charcoal hover:text-paper">
            <span className="flex items-start justify-between gap-3">
              <span className="font-display text-5xl leading-none font-extrabold tabular-nums">{g.index}</span>
              <ArrowUpRight aria-hidden className="size-6 shrink-0 text-orange" />
            </span>
            <span className="font-display mt-6 text-3xl leading-[0.95] font-extrabold uppercase">{t(g.title)}</span>
            <span className="mt-3 text-base leading-7">{t(g.short)}</span>
            <span className="mt-auto pt-4 font-mono text-xs font-semibold tracking-[0.06em] uppercase opacity-70">
              {g.steps.length} {t('алхам', 'steps')} · {g.staff ? t('Ажилтан', 'Staff') : t('Нийтийн', 'Public')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
