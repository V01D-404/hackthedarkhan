import type { Metadata } from 'next';
import { Container } from '@/components/public/sections';
import { ProjectGallery, ProjectsIntro } from '@/features/projects/project-gallery';

import { LIVE } from '@/lib/app-mode';

export const metadata: Metadata = { title: LIVE ? 'Төслүүд' : 'DEMO төслүүд' };

export default function ProjectsPage() {
  return (
    <>
      <section className="border-b border-line">
        <Container className="pt-12 pb-10 lg:pt-16 lg:pb-14">
          <ProjectsIntro />
        </Container>
      </section>
      <section>
        <Container className="py-12 lg:py-16">
          <ProjectGallery />
        </Container>
      </section>
    </>
  );
}
