import React from 'react';

interface AdminCardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'normal' | 'large';
  radius?: '2xl' | '3xl' | '4xl';
  /**
   * @deprecated Sin efecto. El halo de esquina era decoración; el panel
   * marca la profundidad con filetes y pasos de superficie. Se conserva la
   * prop para no romper a quien la pase.
   */
  glow?: boolean;
}

/**
 * Panel del tablero: superficie de un paso sobre el fondo, filete de 1px y
 * esquina contenida. Los valores de `radius` se conservan por compatibilidad
 * y mapean a la escala de roles (card < panel < canvas), que dentro de
 * `.admin-shell` va de 8 a 12 px.
 */
export default function AdminCard({
  children,
  className = '',
  padding = 'normal',
  radius = '2xl',
}: AdminCardProps) {
  const paddingClass =
    padding === 'none' ? '' : padding === 'large' ? 'p-5 md:p-7' : 'p-4 md:p-5';
  const radiusClass =
    radius === '2xl'
      ? 'rounded-card'
      : radius === '4xl'
        ? 'rounded-canvas'
        : 'rounded-panel';

  return (
    <div
      className={`relative overflow-hidden border border-admin-line bg-card-bg shadow-e3 ${paddingClass} ${radiusClass} ${className}`}
    >
      {children}
    </div>
  );
}
