import './wordmark.css';
import Image from 'next/image';
import type { Space } from '@/server/darkhan-access';
import {
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Boxes,
  ClipboardList,
  Cpu,
  Flag,
  FolderUp,
  Handshake,
  Info,
  Laptop,
  LayoutDashboard,
  Megaphone,
  ScanLine,
  School,
  Scale,
  ShieldCheck,
  Users,
  UserRound,
} from 'lucide-react';

const roles = {
  app: ['Builder', Laptop],
  mentor: ['Mentor', Users],
  judge: ['Judge', Scale],
  org: ['Organizer', Flag],
  checkin: ['Check-in', ScanLine],
  admin: ['Admin', ShieldCheck],
  sponsor: ['Partner', Handshake],
} as const;
const glyphs = {
  home: LayoutDashboard,
  review: ClipboardList,
  teams: Users,
  team: Users,
  profile: UserRound,
  booth: Boxes,
  stock: Cpu,
  schools: School,
  judge: Scale,
  rules: BookOpen,
  updates: Info,
  badges: BadgeCheck,
  logos: Handshake,
  briefings: Megaphone,
  results: Flag,
  project: FolderUp,
};
export function TabIcon({ id }: { id: string }) {
  const Icon = Object.hasOwn(glyphs, id) ? glyphs[id as keyof typeof glyphs] : ArrowUpRight;
  return <Icon aria-hidden size={18} strokeWidth={1.8} />;
}

export function Wordmark() {
  return (
    <span className="desk-wordmark">
      <Image unoptimized src="/brand/mark_transparent_derived.webp" alt="" width={44} height={43} />
      <span>
        HACK THE
        <br />
        DARKHAN
      </span>
      <span className="eyebrow">2027</span>
    </span>
  );
}
export function Identity({ role, title }: { role: Space; title: string }) {
  const [name, Icon] = roles[role];
  return (
    <div className="desk-id">
      <span className="eyebrow">
        <Icon size={16} aria-hidden />
        {name}
      </span>
      <strong>{title}</strong>
    </div>
  );
}

export function Steps({ step, labels }: { step: number; labels: string[] }) {
  return (
    <div className="desk-steps">
      <ol aria-label="Бүртгэлийн явц">
        {labels.map((item, i) => (
          <li key={item} aria-current={step === i ? 'step' : undefined} data-done={i < step}>
            <span className="eyebrow">{String(i + 1).padStart(2, '0')}</span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
      <h2 id="apply-step" tabIndex={-1}>
        {labels[step]}
      </h2>
    </div>
  );
}

export function Places({ left }: { left: number }) {
  return (
    <span className="desk-places">
      <span aria-hidden>
        {[0, 1, 2, 3].map((n) => (
          <i key={n} data-taken={n < 4 - left} />
        ))}
      </span>
      {left} сул байр
    </span>
  );
}
