import React from "react";
import { draftMode } from "next/headers";
import { buildMetadata } from '@/lib/seo';
import { homeSeo } from '@/lib/seoHome';
import { Metadata } from "next";
import HeroSection from "@/components/sections/HeroSection";
import AboutSection from "@/components/sections/AboutSection";
import TechMarquee from "@/components/sections/TechMarquee";
import EducationSection from "@/components/sections/EducationSection";
import ServicesSection from "@/components/sections/ServicesSection";
import SkillSection from "@/components/sections/SkillSection";
import ProjectsSection from "@/components/sections/ProjectsSection";
import ContactForm from "@/components/sections/ContactForm";
import Footer from "@/components/shared/Footer";
import PreviewBanner from "@/components/preview/PreviewBanner";
import { getProjects } from "@/lib/portfolio/repository";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return buildMetadata(homeSeo(locale));
}

export default async function Home({ params }: Props) {
  const { locale } = await params;
  const { isEnabled: vistaPrevia } = await draftMode();
  // Import dinámico a propósito: `preview.ts` carga `supabaseServer`, que
  // lanza si faltan las variables de Supabase (ver su propio archivo). Un
  // `import` estático arriba del todo metería ese riesgo en CADA visita a
  // la home, aunque la vista previa nunca se use — con `await import(...)`
  // ese módulo solo se carga cuando el modo borrador está de verdad activo.
  const proyectos = vistaPrevia
    ? await import('@/lib/portfolio/preview').then((m) => m.leerProyectosConBorradores())
    : await getProjects();

  return (
    <>
      {vistaPrevia && <PreviewBanner volverA={`/${locale}`} />}
      <HeroSection />
      <AboutSection />
      <TechMarquee />
      <EducationSection />
      <SkillSection />
      <ProjectsSection projects={proyectos} />
      <ServicesSection />
      <ContactForm />
      <Footer />
    </>
  );
}
