import { OMAR_PROFILE } from '@/data/omarProfile';
import { serviciosProgramaticos } from '@/data/servicios';
import { getAllPosts } from '@/lib/blog';
import { getProjects } from '@/lib/portfolio/repository';
import type { LlmsData, LlmsProject } from '@/lib/llms';

export const SITE_ORIGIN = 'https://omarhernandezrey.com';

/**
 * Carga los datos de /llms.txt. Si falla la lectura de proyectos o de posts,
 * esa sección se omite: el endpoint nunca responde 500 por una fuente caída.
 */
export async function cargarDatosLlms(): Promise<LlmsData> {
  let projects: LlmsProject[] = [];
  try {
    projects = await getProjects();
  } catch (e) {
    console.error(`[llms] proyectos omitidos: ${e instanceof Error ? e.message : String(e)}`);
  }

  let posts: LlmsData['posts'] = [];
  try {
    posts = await getAllPosts();
  } catch (e) {
    console.error(`[llms] posts omitidos: ${e instanceof Error ? e.message : String(e)}`);
  }

  return {
    siteUrl: SITE_ORIGIN,
    profile: OMAR_PROFILE,
    services: serviciosProgramaticos,
    posts,
    projects,
  };
}

export const CABECERAS_LLMS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=600',
} as const;
