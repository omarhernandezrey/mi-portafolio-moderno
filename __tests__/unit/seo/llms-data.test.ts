import { cargarDatosLlms } from '@/lib/llmsData';
import { getProjects } from '@/lib/portfolio/repository';
import { getAllPosts } from '@/lib/blog';
import { GET as getLlms } from '@/app/llms.txt/route';
import { GET as getLlmsFull } from '@/app/llms-full.txt/route';

jest.mock('@/lib/portfolio/repository', () => ({ getProjects: jest.fn() }));
jest.mock('@/lib/blog', () => ({ getAllPosts: jest.fn() }));

type Proyectos = Awaited<ReturnType<typeof getProjects>>;
type Posts = Awaited<ReturnType<typeof getAllPosts>>;

const proyectos = [
  {
    title: { es: 'Proyecto de prueba', en: 'Test project' },
    description: { es: 'Descripción de prueba', en: 'Test description' },
    technologies: ['Next.js', 'TypeScript'],
    repository: 'https://github.com/alguien/proyecto-de-prueba',
    demo: 'https://demo.example.com',
  },
] as unknown as Proyectos;

const posts = [
  { title: 'Post de prueba', slug: 'post-de-prueba', lang: 'es', description: 'Desc', date: '2026-01-02', tags: ['a'], author: 'Autor' },
] as unknown as Posts;

const mockProyectos = jest.mocked(getProjects);
const mockPosts = jest.mocked(getAllPosts);

describe('cargarDatosLlms', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('si fallan proyectos y posts, resuelve con listas vacías y conserva servicios y perfil', async () => {
    mockProyectos.mockRejectedValue(new Error('proyectos caídos'));
    mockPosts.mockRejectedValue(new Error('posts caídos'));

    const datos = await cargarDatosLlms();

    expect(datos.projects).toEqual([]);
    expect(datos.posts).toEqual([]);
    expect(datos.services.length).toBeGreaterThan(0);
    expect(datos.profile.name.length).toBeGreaterThan(0);
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it('si solo fallan los proyectos, los posts llegan intactos', async () => {
    mockProyectos.mockRejectedValue(new Error('proyectos caídos'));
    mockPosts.mockResolvedValue(posts);

    const datos = await cargarDatosLlms();

    expect(datos.projects).toEqual([]);
    expect(datos.posts).toEqual(posts);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('si solo fallan los posts, los proyectos llegan intactos', async () => {
    mockProyectos.mockResolvedValue(proyectos);
    mockPosts.mockRejectedValue(new Error('posts caídos'));

    const datos = await cargarDatosLlms();

    expect(datos.posts).toEqual([]);
    expect(datos.projects).toEqual(proyectos);
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('rutas /llms.txt y /llms-full.txt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProyectos.mockResolvedValue(proyectos);
    mockPosts.mockResolvedValue(posts);
  });

  async function leer(res: Response): Promise<string> {
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type') ?? '').toMatch(/^text\/plain/);
    expect(res.headers.get('Cache-Control')).toBeTruthy();
    return res.text();
  }

  it('/llms.txt responde 200 text/plain, empieza por H1 y NO incluye el stack', async () => {
    const cuerpo = await leer(await getLlms());
    expect(cuerpo.startsWith('# ')).toBe(true);
    expect(cuerpo).not.toContain('Stack:');
  });

  it('/llms-full.txt responde 200 text/plain, empieza por H1 e incluye el stack', async () => {
    const cuerpo = await leer(await getLlmsFull());
    expect(cuerpo.startsWith('# ')).toBe(true);
    expect(cuerpo).toContain('Stack: Next.js, TypeScript');
  });
});
