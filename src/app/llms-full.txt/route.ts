import { buildLlmsFullTxt } from '@/lib/llms';
import { cargarDatosLlms, CABECERAS_LLMS } from '@/lib/llmsData';

// Una regeneración por hora como máximo, no una invocación por visita.
export const revalidate = 3600;

export async function GET() {
  return new Response(buildLlmsFullTxt(await cargarDatosLlms()), { headers: CABECERAS_LLMS });
}
