import { esUrlHttps, type Tarjeta } from '@/lib/bot/tarjetas';

/**
 * Qué tarjetas mostró el bot con un mensaje, una línea por tarjeta. Sobrio a propósito: es registro, no
 * reproducción. El enlace de un proyecto solo se pinta si la demo es `https:`.
 */
export default function TarjetasMensaje({ tarjetas }: { tarjetas: readonly Tarjeta[] }) {
  if (tarjetas.length === 0) return null;
  return (
    <ul aria-label="Tarjetas mostradas" className="mt-1.5 space-y-1 border-l-2 border-admin-line pl-3 text-sm text-text-muted">
      {tarjetas.map((t, i) =>
        t.tipo === 'proyecto' ? (
          <li key={`p-${t.id}-${i}`} className="break-words">
            Tarjeta de proyecto:{' '}
            {esUrlHttps(t.demo) ? (
              <a
                href={t.demo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {t.titulo}
              </a>
            ) : (
              t.titulo
            )}
          </li>
        ) : (
          <li key={`c-${t.servicio}-${i}`} className="break-words">
            Tarjeta de cotización: {t.nombre} — <span className="admin-num">{t.precio}</span>
          </li>
        ),
      )}
    </ul>
  );
}
