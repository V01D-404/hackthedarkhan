import type { Metadata } from 'next';
import { Container } from '@/components/public/sections';
import { ProjectGallery, ProjectsIntro } from '@/features/projects/project-gallery';

export const metadata: Metadata = { title: 'DEMO төслүүд / DEMO projects' };

export default function ProjectsPage() {
  return (
    <>
      <section className="border-b border-charcoal">
        <Container className="py-14 lg:py-20">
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
