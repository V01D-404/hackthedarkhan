'use client';

import Link from 'next/link';
import { LIVE } from '@/lib/app-mode';
import { useDemo } from '@/lib/demo/store';

export function EntryAction() {
  const { extra, user } = useDemo();
  const open = LIVE && extra?.applicationsOpen;
  const full = open && !!extra && extra.trackSeats.reduce((sum, track) => sum + track.used, 0) >= extra.capacity;
  const href = !LIVE ? '/demo' : open && !full ? user ? '/apply' : extra?.signupOpen ? '/register' : '/login' : '/about#proposal';
  return <>
    <Link href={href} className="btn btn-primary btn-lg mt-6">{!LIVE ? 'Туршилтын аялал эхлүүлэх' : open && !full ? 'Оролцох' : 'Төслийн саналтай танилцах'}</Link>
    <p className="mt-3 text-sm text-muted">{full ? 'Бүх суудал дүүрсэн.' : open ? 'Хакатоны бүртгэл нээлттэй.' : 'Бодит бүртгэл хаалттай. Огноо, байршлыг баталгаажсаны дараа зарлана.'}</p>
  </>;
}
