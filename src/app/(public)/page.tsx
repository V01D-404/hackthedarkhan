import Image from 'next/image';
import Link from 'next/link';
import { ASSETS } from '@/components/brand/assets';
import { EntryAction } from '@/features/landing/entry-action';
import { TarvagaGuide } from '@/features/guide/tarvaga-guide';

const tracks = [
  ['Дижитал ба хиймэл оюун', 'Программ, тоглоом, өгөгдөл, дижитал хэрэгсэл.'],
  ['Шинэ бүтээл ба инженерчлэл', 'Робот, төхөөрөмж, гараар угсарсан загвар.'],
  ['Нээлттэй инновац', 'Хүнс, бүтээгдэхүүн, орон нутгийн асуудлыг шийдэх санаа.'],
];

const founders = [
  ['N', 'Nero', 'Үүсгэн байгуулагч, ерөнхий удирдагч', 'Алсын хараа, түншлэл, бүтээгдэхүүний чиглэл, зохион байгуулалт.'],
  ['Х', 'Хүслэн', 'Хамтран үүсгэн байгуулагч, технологийн ахлагч', 'Платформын хөгжүүлэлт, техникийн үйл ажиллагаа.'],
  ['Б', 'Бат-Очир', 'Хамтран үүсгэн байгуулагч, маркетингийн ахлагч', 'Маркетинг, харилцаа холбоо, бүтээгчдийн нийгэмлэг.'],
];

export default function Home() {
  return (
    <div className="bg-cream">
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-12 sm:px-10 lg:grid-cols-[1.15fr_.85fr] lg:py-20" aria-labelledby="workshop-title">
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-widest text-cobalt">Дархан · 2027 оны нэгдүгээр сард төлөвлөж байна</p>
          <h1 id="workshop-title" className="font-display text-[clamp(3.6rem,10vw,9rem)] leading-[.8] font-black uppercase">Hack the<br />Darkhan</h1>
          <p className="mt-7 font-display text-4xl leading-none font-extrabold text-orange-ink">Санаагаа авчир. Хамтдаа бүтээе.</p>
          <p className="mt-4 max-w-lg text-base leading-relaxed">Дарханд нэг өдөр цуглаж, санаагаа бодит бүтээл болгоно. Танхимаар · 12–15 цаг төлөвлөсөн · Багт 4 хүртэл хүн.</p>
          <EntryAction />
        </div>
        <div className="relative mx-auto grid w-full max-w-md place-items-center overflow-hidden rounded-2xl border-2 border-charcoal bg-orange-soft p-6 shadow-[7px_7px_0_var(--color-charcoal)] lg:p-9">
          <Image alt="" src={ASSETS.mark.src} width={ASSETS.mark.w} height={ASSETS.mark.h} className="pointer-events-none absolute top-3 -right-8 w-3/5 opacity-45" />
          <Image src={ASSETS.mascot.src} width={ASSETS.mascot.w} height={ASSETS.mascot.h} alt="Улбар шар малгайтай, хэлхээний хавтан барьсан бүтээгч тарвага" priority className="relative h-auto w-[57%] max-w-60 motion-safe:animate-[workshop-arrive_.55s_ease-out]" />
          <span className="relative mt-3 -rotate-2 rounded-sm border-2 border-charcoal bg-paper px-3 py-1 font-bold">Дарханы бүтээгчдийн цех</span>
        </div>
      </section>
      <section id="tracks" className="border-y border-charcoal bg-paper">
        <div className="mx-auto max-w-7xl px-5 py-9 sm:px-10">
          <h2 className="font-display text-4xl font-black">Юу бүтээж болох вэ?</h2>
          <ul className="mt-5 grid gap-px overflow-hidden rounded-lg border border-charcoal bg-charcoal md:grid-cols-3">
            {tracks.map(([title, copy]) => <li key={title} className="bg-paper px-5 py-5"><h3 className="text-lg font-bold text-cobalt">{title}</h3><p className="mt-1">{copy}</p></li>)}
          </ul>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl items-center gap-6 px-5 py-10 sm:px-10 md:grid-cols-2">
        <Image src={ASSETS.badges.src} width={ASSETS.badges.w} height={ASSETS.badges.h} alt="Тарвагатай бэйж, наалт, хувцасны загвар" className="aspect-[2/1] rounded-xl border border-charcoal object-cover" />
        <div><h2 className="font-display text-4xl font-black">Цехийн бэйж, наалт, хувцас</h2><p className="mt-2">Өөрсдийн тэмдэг, тарвагатай анхны загварууд.</p><p className="mt-2 text-sm font-semibold text-orange-ink">Загварын жишээ · Үйлдвэрлээгүй</p></div>
      </section>
      <section id="founders" className="border-y border-charcoal bg-paper">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-10">
          <h2 className="font-display text-4xl font-black">Үүсгэн байгуулагчид</h2>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {founders.map(([initial, name, role, copy]) => <li key={name} className="border-t-2 border-charcoal pt-4"><span aria-hidden className="inline-grid size-12 place-items-center rounded-md bg-orange text-xl font-black">{initial}</span><h3 className="mt-2 text-xl font-bold">{name}</h3><p className="text-sm font-bold text-cobalt">{role}</p><p className="mt-1 text-sm">{copy}</p></li>)}
          </ul>
        </div>
      </section>
      <section id="partners" className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-10 md:grid-cols-2">
        <div className="rounded-xl bg-charcoal p-6 text-paper"><h2 className="font-display text-4xl font-black">Анхны дугаарыг хамт бүтээе</h2><p className="my-3">Бүтээгчдийн нэг өдрийг танхим, хоол, тоног төхөөрөмж, менторын дэмжлэгээр бодит болгоход хамтарна.</p><Link href="/about#proposal" className="btn btn-primary">Хамтын ажиллагааны санал</Link></div>
        <div>
          <h2 className="font-display text-4xl font-black">Түгээмэл асуулт</h2>
          <details className="border-b border-line py-3"><summary className="cursor-pointer font-bold">Анх удаа оролцож болох уу?</summary><p className="mt-2">Болно. Янз бүрийн туршлагатай хүмүүст зориулж байна. Нас, зөвшөөрлийн нөхцөлийг журмаар зарлана.</p></details>
          <details className="border-b border-line py-3"><summary className="cursor-pointer font-bold">Зөвхөн код бичих үү?</summary><p className="mt-2">Үгүй. Биет загвар, бизнесийн санаа, хүнсний шинэ бүтээгдэхүүн зэрэг бүтээл байж болно.</p></details>
          <Link href="/faq" className="mt-4 inline-flex min-h-11 items-center font-bold text-cobalt underline">Бүх асуултыг үзэх</Link>
        </div>
      </section>
      <TarvagaGuide />
    </div>
  );
}
