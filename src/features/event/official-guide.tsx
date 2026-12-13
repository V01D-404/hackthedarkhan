// Official rules summary and preparation guide for the participant portal («Дүрэм», «Юу авчрах вэ?»).
// Presentation only: the text lives in the plain module `@/lib/official-guide` (and the day's schedule in
// `@/lib/demo/config`), so server components can import the same values. No hooks, no client state.
import { pick, type Lang } from '@/lib/i18n/core';
import { SCHEDULE } from '@/lib/demo/config';
import { BRING_LIST, DRAFT_NOTICE, EMERGENCY_NUMBERS, OFFICIAL_RULES, PREPARATION_CHECKLIST } from '@/lib/official-guide';

export function OfficialRules({ lang = 'mn' }: { lang?: Lang }) {
  return (
    <section aria-labelledby="official-rules-title">
      <h2 id="official-rules-title">{lang === 'mn' ? 'Албан ёсны дүрмийн товч' : 'Official rules summary'}</h2>
      <p className="notice" role="note">
        {pick(DRAFT_NOTICE, lang)}
      </p>
      {OFFICIAL_RULES.map((section) => (
        <details key={section.id} id={'rules-' + section.id}>
          <summary>{pick(section.title, lang)}</summary>
          <ul className="list-disc pl-5">
            {section.items.map((item) => (
              <li key={item.en} className="my-2">
                {pick(item, lang)}
              </li>
            ))}
          </ul>
        </details>
      ))}
      <h3 id="official-rules-emergency">{lang === 'mn' ? 'Яаралтай утас' : 'Emergency numbers'}</h3>
      <ul aria-labelledby="official-rules-emergency" className="flex flex-wrap gap-x-6 gap-y-2 p-0">
        {EMERGENCY_NUMBERS.map((e) => (
          <li key={e.number} className="list-none">
            {pick(e.label, lang)} ·{' '}
            <a className="link-underline font-bold" href={'tel:' + e.number}>
              {e.number}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PreparationGuide({ lang = 'mn' }: { lang?: Lang }) {
  return (
    <section aria-labelledby="prep-title">
      <h2 id="prep-title">{lang === 'mn' ? 'Бэлтгэлийн шалгах хуудас' : 'Preparation checklist'}</h2>
      <ol className="list-decimal pl-5">
        {PREPARATION_CHECKLIST.map((item) => (
          <li key={item.en} className="my-2">
            {pick(item, lang)}
          </li>
        ))}
      </ol>
      <h3 id="prep-bring">{lang === 'mn' ? 'Авчрах зүйлс' : 'What to bring'}</h3>
      <ul aria-labelledby="prep-bring" className="list-disc pl-5">
        {BRING_LIST.map((item) => (
          <li key={item.en} className="my-2">
            {pick(item, lang)}
          </li>
        ))}
      </ul>
      <h3 id="prep-day">{lang === 'mn' ? 'Өдрийн хуваарь · төсөл' : 'The day · draft'}</h3>
      <ol aria-labelledby="prep-day" className="p-0">
        {SCHEDULE.map((item) => (
          <li key={item.time} className="grid list-none grid-cols-[4.5rem_1fr] gap-3 border-t border-line-strong py-2">
            <time className="font-bold tabular-nums">{item.time}</time>
            <span>{pick(item.title, lang)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm">{pick(DRAFT_NOTICE, lang)}</p>
    </section>
  );
}
