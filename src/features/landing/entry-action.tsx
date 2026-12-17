'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { portal } from '@/lib/darkhan';
import { LIVE } from '@/lib/app-mode';
import { useDemo } from '@/lib/demo/store';

export function useRegistrationEntry() {
  const { extra, user, hydrated, offline } = useDemo();
  const open = LIVE && !!extra?.applicationsOpen;
  const acceptingRequests = LIVE && extra?.lifecycle === 'INTERNAL_TESTING' && !open;
  const full = open && !!extra && (
    extra.trackSeats.filter((track) => !track.archived).reduce((sum, track) => sum + track.used, 0) >= extra.capacity ||
    (extra.trackSeats.length > 0 && extra.trackSeats.every((track) => track.archived || track.used >= track.capacity))
  );
  const status = !LIVE ? 'Туршилтын хувилбар' : !hydrated || offline ? 'Бүртгэл одоогоор боломжгүй'
    : full ? 'Суудал дүүрсэн' : open ? 'Бүртгэл нээлттэй' : acceptingRequests ? 'Оролцох хүсэлт нээлттэй' : 'Бүртгэл хаалттай';
  if (!LIVE) return { href: '/demo', label: 'Туршилтын аялал', status };
  if (portal) return { href: '/event?apply=builder', label: 'Бүртгэл', status: extra?.applicationsOpen ? 'Бүртгэл нээлттэй' : 'Бүртгэл хаалттай' };
  if (open && !full) return { href: user ? '/apply' : extra?.signupOpen ? '/register' : '/login', label: 'Бүртгүүлэх', status };
  if (acceptingRequests && hydrated && !offline) return { href: '/apply', label: 'Оролцох хүсэлт', status };
  if (!user && hydrated && !offline && extra?.signupOpen) return { href: '/register', label: 'Бүртгэл үүсгэх', status };
  return { href: user ? '/workspace' : '/login', label: user ? 'Миний самбар' : 'Нэвтрэх', status };
}

export function EntryAction() {
  const { href, label } = useRegistrationEntry();
  return <Link href={href} className="btn btn-lg btn-primary">{label} <ArrowRight className="size-5" aria-hidden /></Link>;
}
