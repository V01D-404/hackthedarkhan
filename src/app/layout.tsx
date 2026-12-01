import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource/fira-sans-extra-condensed/600.css';
import '@fontsource/fira-sans-extra-condensed/700.css';
import '@fontsource/fira-sans-extra-condensed/800.css';
import '@fontsource/fira-sans-extra-condensed/900.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './globals.css';
import './motion.css';
import { RouteBar } from '@/components/motion/reveal';
import { MOTION_BOOT_SCRIPT } from '@/lib/boot-scripts';
import { DemoStoreProvider } from '@/lib/demo/store';
import { ToastProvider } from '@/components/ui/toast';
import { LIVE } from '@/lib/app-mode';
import { LangProvider, T } from '@/lib/i18n/lang';

export const metadata: Metadata = {
  title: {
    default: LIVE ? 'HACK THE DARKHAN 2027 — Бодит санаа. Бодит бүтээл.' : 'HACK THE DARKHAN 2027 — Бодит санаа. Бодит бүтээл. / Real ideas. Real builds. (concept demo)',
    template: LIVE ? '%s · HACK THE DARKHAN' : '%s · HACK THE DARKHAN (ТУРШИЛТ)',
  },
  description: LIVE ? 'Дарханд зохион байгуулахаар төлөвлөж буй танхимын инновацын хакатоны бүртгэл, баг, төсөл, хөтөлбөрийн нэгдсэн платформ.' :
    'Дарханд зохион байгуулахаар төлөвлөж буй үндэсний нээлттэй, 100% танхимын инновацын хакатоны концепц demo. Огноо, байршил, ивээн тэтгэгч баталгаажаагүй; бодит бүртгэл нээгдээгүй.',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/mark_transparent_derived.png' },
};

export const viewport: Viewport = {
  themeColor: '#FAF9F7',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${MOTION_BOOT_SCRIPT}` }} />
      </head>
      <body className="paper-grain min-h-dvh">
        <LangProvider>
          <RouteBar />
          <a href="#main" className="skip-link">
            <T mn="Үндсэн агуулга руу шилжих" en="Skip to main content" />
          </a>
          <DemoStoreProvider>
            <ToastProvider>{children}</ToastProvider>
          </DemoStoreProvider>
        </LangProvider>
      </body>
    </html>
  );
}
