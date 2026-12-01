'use client';

// ABOUT — what the hackathon is, who it is for, who organizes it and how to support it.
// Short on purpose: details live on the tracks, schedule and FAQ pages.
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Reveal } from '@/components/motion/reveal';
import { NextPage, PageHero, SceneHead } from '@/components/public/page-kit';
import { MarkFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { EVENT } from '@/lib/demo/config';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const CORE = [
  { name: 'Nero', now: l('Чиглэл, түншлэл, илтгэл ба нотолгоо, платформын бүтээгдэхүүн эзэмшигч', 'Direction, partnerships, pitch and evidence; platform product owner') },
  { name: 'Khuslen', now: l('Платформын хөгжүүлэлт, техникийн дэд бүтэц ба найдвартай ажиллагаа', 'Platform engineering, infrastructure and reliability') },
  { name: 'Batochir', now: l('Илтгэл, маркетинг, оролцогч татах төлөвлөгөөнд туслах', 'Supports the pitch, marketing and participant outreach plan') },
];

const ASKS = [
  { t: l('Албан ёсны дэмжлэг', 'Official support'), d: l('Зарчмын дэмжлэг, байгууллага хоорондын уялдаа, бичгээр өгөх дараагийн алхам.', 'Support in principle, coordination between institutions and a written next step.') },
  { t: l('Танхим', 'Venue'), d: l('Хүчин чадал, аюулгүй байдал, тоног төхөөрөмжийн зээлийн журамтай орчин.', 'A space with the right capacity, safety and an equipment-loan procedure.') },
  { t: l('Боловсролын байгууллагууд', 'Education institutions'), d: l('ЕБС, их сургууль, коллежид сайн дурын урилга түгээх — албадлагагүй.', 'Share a voluntary invitation with schools, universities and colleges — never mandatory.') },
  { t: l('Ивээн тэтгэгчтэй холбох', 'Sponsor introductions'), d: l('Санхүүжилт, тоног төхөөрөмж, merch, шагнал — бэлэн эсвэл in-kind.', 'Funding, equipment, merch and prizes — cash or in-kind.') },
];

const INCLUSION = [
  [l('Бүх насныханд', 'For all ages'), l('Junior (13-аас доош), Youth (13–17), Open (18+) — насны бүлгийн дүрэм батлагдана.', 'Junior (under 13), Youth (13–17), Open (18+) — age-band rules to be approved.')],
  [l('Бусад аймгаас', 'From other provinces'), l('Дарханы сургуулиас гадна нээлттэй суудал нөөцлөх санал.', 'A proposal to reserve open seats beyond Darkhan schools.')],
  [l('Анх оролцогчдод', 'For first-timers'), l('Баг бүрдүүлэх тусламж, ментор, ойлгомжтой дүрэм.', 'Help forming teams, mentors and clear rules.')],
  [l('Хүүхэд хамгаалал', 'Child safeguarding'), l('Насанд хүрсэн хариуцагч, асран хамгаалагчийн зөвшөөрөл, аюулгүй тарах журам.', 'Responsible adults, guardian consent and a safe dismissal procedure.')],
] as const;

export function AboutContent() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        title={t('Хакатоны тухай', 'About the hackathon')}
        lede={t(
          `${EVENT.organizer}-ийн санаачилсан, Монгол даяар нээлттэй, нэг өдрийн танхимын инновацын хакатон.`,
          `A one-day, onsite innovation hackathon initiated by ${EVENT.organizer} and open to all of Mongolia.`,
        )}
        stage={<SignalStage pose="mark" fallback={<MarkFallback />} className="absolute top-1/2 right-[4%] aspect-square w-[min(24vw,17rem)] -translate-y-1/2" />}
      />

      {/* Mission */}
      <section aria-labelledby="mission-h" className="z-over relative bg-cream">
        <div className="wrap grid gap-8 py-14 lg:grid-cols-[.8fr_1.2fr] lg:gap-16 lg:py-20">
          <SceneHead id="mission-h" title={t('Санааг бүтээл болгох өдөр', 'A day to turn ideas into builds')} />
          <Reveal stagger className="space-y-5 text-[1.0625rem] leading-8">
            <p>
              {t(
                'Сурагч, оюутан, бүтээгчдэд санаагаа хэрэгжүүлэх орчин, баг, тоног төхөөрөмж дутдаг. Бид эдгээрийг нэг өдөр, нэг танхимд цуглуулж, бодит прототип гаргах боломж олгоно.',
                'Students and makers often lack the space, team and equipment to build their ideas. We bring those together for one day in one hall, so a real prototype can come out of it.',
              )}
            </p>
            <p className="text-muted">
              {t(
                'Програмчлал, AI, инженерчлэл, шинэ бүтээл, стартап — бүгд адил эрхтэй. Онлайн төрөл байхгүй: хүмүүс биечлэн уулзаж, хамтдаа бүтээнэ.',
                'Programming, AI, engineering, inventions and startups have equal standing. There is no online category: people meet in person and build together.',
              )}
            </p>
          </Reveal>
        </div>
      </section>

      {/* Who it is for */}
      <section aria-labelledby="incl-h" className="z-over relative border-t border-line bg-paper">
        <div className="wrap py-14 lg:py-20">
          <SceneHead id="incl-h" title={t('Хэнд зориулсан бэ?', 'Who is it for?')} className="mb-8" />
          <Reveal as="ul" stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INCLUSION.map(([title, d]) => (
              <li key={title.en} className="surface bg-cream p-5">
                <h3 className="h-card">{t(title)}</h3>
                <p className="mt-1.5 text-[0.9375rem] leading-6 text-muted">{t(d)}</p>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Organizers */}
      <section aria-labelledby="team-h" className="z-over relative border-t border-line bg-cream">
        <div className="wrap grid gap-8 py-14 lg:grid-cols-[.8fr_1.2fr] lg:gap-16 lg:py-20">
          <div>
            <SceneHead id="team-h" title={t('Зохион байгуулагчид', 'Organizers')} />
            <p className="mt-4 max-w-sm leading-7 text-muted">{t('Зохион байгуулагчид шагналын төлөө өрсөлдөхгүй.', 'Organizers do not compete for prizes.')}</p>
          </div>
          <Reveal as="ul" stagger className="divide-y divide-line border-y border-line">
            {CORE.map((c) => (
              <li key={c.name} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]">
                <p className="font-semibold">{c.name}</p>
                <p className="leading-7 text-muted">{t(c.now)}</p>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Partnership */}
      <section id="partner" aria-labelledby="partner-h" className="z-over relative scroll-mt-20 border-t border-line bg-paper">
        <span id="proposal" className="absolute -top-20" />
        <div className="wrap py-14 lg:py-20">
          <div className="mb-8 max-w-2xl">
            <SceneHead id="partner-h" title={t('Хамтран ажиллах', 'Partner with us')} />
            <p className="mt-4 leading-7 text-muted">
              {t(
                'Танхим, санхүүжилт, тоног төхөөрөмж, хүүхэд хамгааллын нөхцөлийг түнш байгууллагуудтай хамтран баталгаажуулна. Батлагдсан мэдээллийг энэ платформоор нийтэлнэ.',
                'We confirm the venue, funding, equipment and safeguarding arrangements together with partner organizations. Approved information is published on this platform.',
              )}
            </p>
          </div>
          <Reveal as="ol" stagger className="grid gap-4 sm:grid-cols-2">
            {ASKS.map((a, i) => (
              <li key={a.t.en} className="surface flex gap-4 bg-cream p-5">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-paper text-sm font-semibold tabular-nums">
                  {i + 1}
                </span>
                <div>
                  <h3 className="h-card">{t(a.t)}</h3>
                  <p className="mt-1 text-[0.9375rem] leading-6 text-muted">{t(a.d)}</p>
                </div>
              </li>
            ))}
          </Reveal>
          <Link href={entry.href} className="btn btn-lg btn-primary mt-8">
            {entry.label} <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      </section>

      <NextPage href="/tracks" label={t('Чиглэлүүд', 'Tracks')} />
    </div>
  );
}
