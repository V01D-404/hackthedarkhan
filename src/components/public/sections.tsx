'use client';

import { ArrowRight, Cpu, Lightbulb, Wrench } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ConceptLabel } from '@/components/brand/brand';
import { ASSETS } from '@/components/brand/assets';
import { cx, StatusTag, trackSwatch } from '@/components/ui/primitives';
import { CATEGORIES, categorySub, SCHEDULE, type ScheduleItem } from '@/lib/demo/config';
import type { CategoryId } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto w-full max-w-[1280px] px-4 md:px-8', className)}>{children}</div>;
}

// ---------------- Tracks ----------------
export const TRACK_COPY: Record<CategoryId, { icon: typeof Cpu; lede: L; examples: L[]; forYou: L }> = {
  digital: {
    icon: Cpu,
    lede: l('Вэб, апп, AI, өгөгдөл ашиглан бодит хэрэгцээг шийдэх програм хангамжийн бүтээл.', 'Software that solves a real need with the web, apps, AI or data.'),
    examples: [
      l('Сургуулийн хуваарийн туслах', 'School timetable helper'),
      l('Автобусны дүүргэлтийн самбар', 'Bus occupancy board'),
      l('Монгол хэлний сургалтын бот', 'Mongolian-language learning bot'),
    ],
    forYou: l('Код бичдэг, эсвэл дизайн, тест, илтгэлээр багт хувь нэмэр оруулах хүнд.', 'For people who code — or who contribute design, testing or pitching to a team.'),
  },
  engineering: {
    icon: Wrench,
    lede: l('Arduino, мэдрэгч, механик загвар, аюулгүй биет прототип — гараараа бүтээх инженерчлэл.', 'Arduino, sensors, mechanical models, safe physical prototypes — engineering with your hands.'),
    examples: [
      l('Хүлэмжийн чийгшлийн мэдрэгч', 'Greenhouse moisture sensor'),
      l('Цас түрэгч робот загвар', 'Snow-plough robot model'),
      l('Эрчим хүч хэмнэх гэрэлтүүлэг', 'Energy-saving lighting'),
    ],
    forYou: l('Гагнуур, 3D, электроник сонирхогч, юм задалж угсрах дуртай хүнд.', 'For people into soldering, 3D and electronics, who love taking things apart and rebuilding them.'),
  },
  open: {
    icon: Lightbulb,
    lede: l('Стартап санаа, нийгмийн шийдэл, бүтээгдэхүүн, бүтээлч загвар — кодгүй ч бүрэн эрхтэй.', 'Startup ideas, social solutions, products, creative models — full standing even without code.'),
    examples: [
      l('Дахин ашиглах савны цэг', 'Reusable container point'),
      l('Орон нутгийн аялалын бүтээгдэхүүн', 'Local tourism product'),
      l('Хоол хүнсний аюулгүй загвар (бэлтгэлгүй)', 'Food-safety model (no cooking)'),
    ],
    forYou: l('Бизнес, судалгаа, дизайн, нийгмийн асуудалд шийдэл хайдаг хүнд.', 'For people who look for solutions in business, research, design or social issues.'),
  },
};

export function TrackColumns({ compact = false }: { compact?: boolean }) {
  const { t } = useLang();
  return (
    <div className="grid border-t border-charcoal md:grid-cols-3">
      {CATEGORIES.map((c, i) => {
        const copy = TRACK_COPY[c.id];
        const Icon = copy.icon;
        return (
          <article key={c.id} className={cx('group relative flex flex-col border-b border-charcoal py-8 md:px-6 md:first:pl-0 md:last:pr-0', i > 0 && 'md:border-l')}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-muted">{c.index}</span>
              <span aria-hidden className={cx('grid size-11 place-items-center rounded-sm', trackSwatch[c.id], c.id === 'open' ? 'text-charcoal' : 'text-paper')}>
                <Icon className="size-5" />
              </span>
            </div>
            <h3 className="font-display mt-6 text-[2.1rem] leading-[0.92] font-extrabold uppercase">{c.name}</h3>
            <p className="mt-1 text-sm font-semibold text-muted">{t(categorySub(c))}</p>
            <p className="mt-4 text-[1.0625rem] leading-7">{t(copy.lede)}</p>
            {!compact && (
              <>
                <p className="eyebrow mt-6 text-muted">{t('Жишээ санаа', 'Example ideas')}</p>
                <ul className="mt-2 space-y-1.5 text-[0.9375rem]">
                  {copy.examples.map((e) => (
                    <li key={e.mn} className="flex gap-2">
                      <span aria-hidden className={cx('mt-2 size-1.5 shrink-0', trackSwatch[c.id])} />
                      {t(e)}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-auto flex items-center justify-between pt-6">
              <span className="text-sm text-muted">
                {t('Санал болгож буй суудал', 'Proposed seats')}: <strong className="text-charcoal tabular-nums">{c.proposedSeats}</strong>
              </span>
              <StatusTag tone="pending">{t('Санал', 'Proposed')}</StatusTag>
            </div>
          </article>
        );
      })}
    </div>
  );
}

// ---------------- Builder journey (Continuity) ----------------
export const JOURNEY: { n: string; title: L; text: L }[] = [
  { n: '01', title: l('Өргөдөл', 'Apply'), text: l('Ур чадвар, сонирхол, чиглэлээ сонгоно. Туршлага шаардахгүй.', 'Pick your skills, interests and track. No experience required.') },
  { n: '02', title: l('Баг', 'Team'), text: l('4 хүртэлх гишүүнтэй баг. Ур чадвараа нөхөх хүмүүстэйгээ сайн дураараа нэгдэнэ.', 'Teams of up to 4. Join people whose skills complement yours — by choice.') },
  { n: '03', title: l('QR check-in', 'QR check-in'), text: l('Тасалбараа уншуулж, бэйж, футболкоо авна.', 'Scan your ticket, collect your badge and T-shirt.') },
  { n: '04', title: l('Бүтээх', 'Build'), text: l('12 цагийн дотор ментор, maker zone, тоног төхөөрөмжтэй бүтээнэ.', 'Build within 12 hours with mentors, a maker zone and equipment.') },
  { n: '05', title: l('Илгээх', 'Submit'), text: l('Код эсвэл биет прототип — нотолгоогоо тайлбарлан илгээнэ.', 'Code or a physical prototype — submit it with your evidence.') },
  { n: '06', title: l('Экспо ба шүүлт', 'Expo & judging'), text: l('Хүн шүүгчид 100 онооны нэг шалгуураар үнэлнэ.', 'Human judges score everything on one 100-point rubric.') },
];

export function JourneyRail({ dark = false }: { dark?: boolean }) {
  const { t } = useLang();
  return (
    <ol className="relative grid gap-0 md:grid-cols-6" aria-label={t('Оролцогчийн 6 алхам', 'The participant’s 6 steps')}>
      {JOURNEY.map((s, i) => (
        <li key={s.n} className="relative flex gap-4 pb-8 md:flex-col md:gap-0 md:pr-5 md:pb-0">
          {/* connector: vertical on mobile, horizontal on desktop */}
          {i < JOURNEY.length - 1 && <span aria-hidden className={cx('absolute top-11 bottom-0 left-[21px] w-0.5 md:top-[21px] md:right-0 md:bottom-auto md:left-11 md:h-0.5 md:w-auto', dark ? 'bg-charcoal-3' : 'bg-line-strong')} />}
          <span
            className={cx(
              'relative z-10 grid size-11 shrink-0 place-items-center rounded-sm font-mono text-sm font-bold',
              i === 0 ? 'bg-orange text-charcoal' : dark ? 'border border-on-dark-muted bg-charcoal text-on-dark' : 'border-2 border-charcoal bg-cream text-charcoal',
            )}
          >
            {s.n}
          </span>
          <div className="md:mt-5">
            <h3 className="font-display text-2xl leading-none font-extrabold uppercase">{t(s.title)}</h3>
            <p className={cx('mt-2 text-[0.9375rem] leading-6', dark ? 'text-on-dark-muted' : 'text-muted')}>{t(s.text)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------- Schedule ----------------
const kindStyle: Record<ScheduleItem['kind'], { label: L; cls: string }> = {
  ops: { label: l('Ажиллагаа', 'Operations'), cls: 'bg-cobalt' },
  build: { label: l('Бүтээлт', 'Building'), cls: 'bg-orange' },
  break: { label: l('Хоол, амралт', 'Meals, breaks'), cls: 'bg-line-strong' },
  stage: { label: l('Тайз', 'Stage'), cls: 'bg-charcoal' },
};

export function ScheduleLegend() {
  const { t } = useLang();
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label={t('Хуваарийн тайлбар', 'Schedule legend')}>
      {Object.values(kindStyle).map((k) => (
        <li key={k.label.en} className="flex items-center gap-2">
          <span aria-hidden className={cx('size-3 rounded-[2px]', k.cls)} />
          {t(k.label)}
        </li>
      ))}
    </ul>
  );
}

export function ScheduleTimeline({ items = SCHEDULE, dense = false }: { items?: ScheduleItem[]; dense?: boolean }) {
  const { t } = useLang();
  return (
    <ol className="relative">
      {items.map((it, i) => (
        <li key={it.time} className={cx('relative grid grid-cols-[64px_20px_1fr] gap-x-3 sm:grid-cols-[84px_24px_1fr]', dense ? 'pb-4' : 'pb-6')}>
          <time className="font-display pt-0.5 text-xl leading-none font-bold tabular-nums sm:text-2xl">{it.time}</time>
          <span className="relative flex justify-center">
            <span aria-hidden className={cx('relative z-10 mt-1 size-3.5 rounded-[2px]', kindStyle[it.kind].cls)} />
            {i < items.length - 1 && <span aria-hidden className="absolute top-5 bottom-[-4px] w-px bg-line-strong" />}
          </span>
          <div>
            <p className="leading-6 font-semibold">
              {t(it.title)} <span className="sr-only">({t(kindStyle[it.kind].label)})</span>
            </p>
            {!dense && <p className="text-sm leading-6 text-muted">{t(it.detail)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------- Merch ----------------
export function MerchShowcase() {
  const { t } = useLang();
  const tile = (img: { src: string; w: number; h: number }, title: string, text: string, className: string, alt: string, sizes: string) => (
    <figure className={cx('group relative overflow-hidden rounded-md border border-charcoal bg-charcoal', className)}>
      <Image src={img.src} width={img.w} height={img.h} alt={alt} sizes={sizes} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]" />
      <ConceptLabel className="absolute top-3 left-3" />
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/90 to-transparent px-4 pt-10 pb-4 text-paper">
        <p className="font-display text-xl leading-none font-bold uppercase">{title}</p>
        <p className="mt-1 text-sm text-paper/85">{text}</p>
      </figcaption>
    </figure>
  );
  return (
    <div className="grid gap-3 md:grid-cols-12 md:grid-rows-2">
      {tile(
        ASSETS.shirt,
        t('Builder футболк', 'Builder T-shirt'),
        t('Бүх оролцогчид — санхүүжилтээс хамаарна', 'For every participant — depends on funding'),
        'aspect-[3/2] md:col-span-7 md:row-span-2 md:aspect-auto',
        t('Ар талдаа тарвага, гурван туяат тэмдэгтэй хар футболк өмссөн хүн — концепц mockup', 'A person wearing a black T-shirt with the marmot and three-ray mark on the back — concept mockup'),
        '(min-width: 768px) 58vw, 100vw',
      )}
      {tile(
        ASSETS.badges,
        t('Бэйж ба стикер', 'Badges and stickers'),
        t('BUILDER / CREW бэйж, тарвага стикер', 'BUILDER / CREW badges, marmot stickers'),
        'aspect-[3/2] md:col-span-5',
        t('Цайвар BUILDER, хар CREW бэйж болон тарвага стикер — концепц mockup', 'A light BUILDER badge, a black CREW badge and marmot stickers — concept mockup'),
        '(min-width: 768px) 40vw, 100vw',
      )}
      {tile(
        ASSETS.toteCap,
        t('Тор ба малгай', 'Tote and cap'),
        t('Нэмэлт — үйлдвэрлэл батлагдаагүй', 'Optional — production not confirmed'),
        'aspect-[3/2] md:col-span-5',
        t('Гурван туяат тэмдэгтэй даавуун тор, улбар шар малгай — концепц mockup', 'A canvas tote with the three-ray mark and an orange cap — concept mockup'),
        '(min-width: 768px) 40vw, 100vw',
      )}
    </div>
  );
}

export function LinkArrow({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-line-strong decoration-2 underline-offset-4 hover:decoration-orange">
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

// ---------------- FAQ ----------------
export interface FaqItem {
  q: L;
  a: L;
  status?: 'pending' | 'decided' | 'proposed';
}

export const FAQ: FaqItem[] = [
  {
    q: l('Хэзээ, хаана болох вэ?', 'When and where is it?'),
    a: l(
      'Дархан хотод 2027 оны 1-р сард зохион байгуулахаар төлөвлөж байна. Яг өдөр, байршил албан ёсны зөвшөөрөл, танхимын баталгаажуулалтын дараа зарлагдана.',
      'It is planned for Darkhan in January 2027. The exact date and venue will be announced after official permission and venue confirmation.',
    ),
    status: 'pending',
  },
  {
    q: l('Онлайнаар оролцож болох уу?', 'Can I take part online?'),
    a: l('Үгүй. Тэмцээн 100% танхимаар, нэг өдөр болно. Онлайн уралдааны төрөл байхгүй.', 'No. The event is 100% onsite, on a single day. There is no online category.'),
    status: 'decided',
  },
  {
    q: l('Хэн оролцож болох вэ?', 'Who can take part?'),
    a: l(
      'Монгол даяарх бүх нас, бүх түвшний хүмүүст нээлттэй байх зорилготой. Насны бүлгийн дүрэм (Junior / Youth / Open), асран хамгаалагчийн зөвшөөрөл, хяналтын журам одоогоор батлагдаагүй.',
      'The goal is to be open to all ages and levels from across Mongolia. Age-band rules (Junior / Youth / Open), guardian consent and supervision procedures are not yet approved.',
    ),
    status: 'pending',
  },
  {
    q: l('Программчлал мэдэхгүй бол яах вэ?', 'What if I can’t code?'),
    a: l(
      'Асуудалгүй. Шинэ бүтээл, биет прототип, стартап санаа, бүтээлч шийдэл бүгд адил эрхтэй. Кодгүй төсөлд GitHub холбоос шаардахгүй.',
      'No problem. Inventions, physical prototypes, startup ideas and creative solutions all have equal standing. Projects without code do not need a GitHub link.',
    ),
    status: 'decided',
  },
  {
    q: l('Баг хэдэн хүнтэй байх вэ?', 'How big can a team be?'),
    a: l('Хамгийн ихдээ 4 хүн. Ганцаараа оролцох эсэх нь эцсийн дүрмээр шийдэгдэнэ.', 'Up to 4 people. Whether solo entries are allowed will be decided in the final rules.'),
    status: 'pending',
  },
  {
    q: l('Оролцоо үнэгүй юу?', 'Is it free to take part?'),
    a: l('Үнэгүй байлгах нь зорилго. Энэ нь санхүүжилт, ивээн тэтгэлэг батлагдахаас хамаарна.', 'Keeping it free is the goal. That depends on funding and sponsorship being confirmed.'),
    status: 'pending',
  },
  {
    q: l('Хэдэн хүн оролцох вэ?', 'How many people will take part?'),
    a: l(
      'Анхны дугаарт 50–80 builder-ийг зорилт болгож байна (нөөц бүрдвэл 120 хүртэл). 80 гэдэг нь төлөвлөлтийн жишиг тоо, бүртгэлийн тоо биш.',
      'The first edition targets 50–80 builders (up to 120 if resources allow). 80 is a planning benchmark, not a registration count.',
    ),
    status: 'proposed',
  },
  {
    q: l('Шагнал байх уу?', 'Will there be prizes?'),
    a: l(
      'Чиглэл тус бүрд нэг ялагч болон Grand Prize санал болгож байна. Шагналын сан санхүүжилт батлагдахаас өмнө зарлагдахгүй.',
      'One winner per track plus a Grand Prize are proposed. No prize fund will be announced before funding is confirmed.',
    ),
    status: 'pending',
  },
  {
    q: l('Хэрхэн шүүх вэ?', 'How is judging done?'),
    a: l(
      'Хүн шүүгчид 100 онооны нийтлэг шалгуураар (прототип 30, шинэлэг 25, үнэ цэнэ 20, хэрэгжих 15, демо 10) бие даан үнэлнэ. AI зөвхөн нотолгоо цэгцлэхэд туслах ба нэмэлт оноо өгөхгүй.',
      'Human judges score independently on a shared 100-point rubric (prototype 30, innovation 25, value 20, feasibility 15, demo 10). AI only helps organise evidence and never adds points.',
    ),
    status: 'proposed',
  },
  {
    q: l('Ивээн тэтгэгчид хэн бэ?', 'Who are the sponsors?'),
    a: l('Одоогоор баталгаажсан ивээн тэтгэгч, албан ёсны дэмжигч байхгүй. Хамтын ажиллагаа — хэлэлцэж буй.', 'There are no confirmed sponsors or official supporters yet. Partnerships are under discussion.'),
    status: 'pending',
  },
  {
    q: l('Хоол, хонох газар байх уу?', 'Will there be meals and accommodation?'),
    a: l(
      'Хонох хөтөлбөр байхгүй (08:00–20:00 орчим, санал). Хоол санхүүжилтээс хамаарна. Зорчих, буудлын зардлыг тусгай санхүүжилтгүйгээр амлахгүй.',
      'There is no overnight programme (about 08:00–20:00, proposed). Meals depend on funding. Travel and hotel costs will not be promised without dedicated funding.',
    ),
    status: 'pending',
  },
  {
    q: l('Яаж бүртгүүлэх вэ?', 'How do I register?'),
    a: l(
      'Платформд бүртгэл үүсгэж, имэйл хаягаа баталгаажуулна. Хакатоны бүртгэл нээгдсэн үед өөрийн самбараас хүсэлтээ илгээнэ. Батлагдсан дүрэм, зөвшөөрлийн нөхцөл үйлчилнэ.',
      'Create an account and verify your email. Once event enrollment opens, apply from your workspace. The approved rules and consent requirements apply.',
    ),
    status: 'decided',
  },
];

export function statusTone(s?: FaqItem['status']) {
  return s === 'decided'
    ? { tone: 'success' as const, label: l('Шийдсэн', 'Decided') }
    : s === 'proposed'
      ? { tone: 'info' as const, label: l('Санал', 'Proposed') }
      : { tone: 'pending' as const, label: l('Хүлээгдэж буй', 'Pending') };
}
