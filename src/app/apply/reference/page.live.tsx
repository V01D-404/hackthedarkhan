import Link from 'next/link';
import { AnonymousApply } from '@/features/apply/anonymous-apply';
import { T } from '@/lib/i18n/lang';
import { portal } from '@/lib/darkhan';

export default function ReferenceCodePage() {
  return (
    <main id="main" className="mx-auto max-w-3xl space-y-4 px-5 py-12">
      <h1 className="font-display text-3xl font-black"><T mn="Өмнөх оролцох хүсэлт" en="Earlier participation request" /></h1>
      <p><T mn="Лавлах кодоороо ур чадвараа засах эсвэл хүсэлтээ цуцлаарай. Өмнөх хүсэлт нь суудал баталгаажуулахгүй." en="Use your reference code to update skills or withdraw. An earlier request does not reserve a seat." /></p>
      <AnonymousApply manageOnly />
      <Link className="btn btn-outline" href={portal ? '/event' : '/apply'}><T mn="Бүртгэлийн хуудас" en="Registration page" /></Link>
    </main>
  );
}
