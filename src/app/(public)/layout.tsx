import { PublicFooter } from '@/components/layout/public-footer';
import { PublicHeader } from '@/components/layout/public-header';
import { TourBar, TourSpacer } from '@/components/layout/tour-bar';
import { PageTransition } from '@/components/motion/page-transition';
import { PageEnter } from '@/components/motion/reveal';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main id="main" tabIndex={-1} className="min-h-[calc(100svh-4rem)] outline-none">
        <PageEnter>{children}</PageEnter>
      </main>
      <PublicFooter />
      <TourSpacer />
      <TourBar />
      <PageTransition />
    </>
  );
}
