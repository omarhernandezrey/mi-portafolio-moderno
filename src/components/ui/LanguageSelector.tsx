"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';
import { useI18n } from '@/contexts/I18nContext';
import { FaGlobe, FaChevronDown } from 'react-icons/fa';

interface Language {
  code: string;
  name: string;
  flag: string;
  nativeName: string;
}

const languages: Language[] = [
  {
    code: 'es',
    name: 'Spanish',
    flag: '🇪🇸',
    nativeName: 'Español',
  },
  {
    code: 'en',
    name: 'English',
    flag: '🇺🇸',
    nativeName: 'English',
  },
];

interface LanguageSelectorProps {
  isMobile?: boolean;
}

const LanguageSelector: React.FC<LanguageSelectorProps> = ({ isMobile = false }) => {
  const { language, setLanguage } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const currentLanguage = languages.find(lang => lang.code === language) || languages[0];


  // Calcular posición del dropdown
  const updateDropdownPosition = useCallback(() => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();

      if (isMobile) {
        // Para móvil, posicionar relativo al contenedor padre
        setDropdownPosition({
          top: rect.bottom + 8,
          left: rect.left,
          width: rect.width
        });
      } else {
        // Para desktop, usar coordenadas de viewport (no añadir scroll)
        const dropdownHeight = 120; // Altura estimada del dropdown
        const dropdownWidth = Math.max(rect.width, 140);

        let finalTop = rect.bottom + 8;
        let finalLeft = rect.left;

        // Si se sale por abajo, posicionar arriba del botón
        if (finalTop + dropdownHeight > window.innerHeight) {
          finalTop = rect.top - dropdownHeight - 8;
        }

        // Si se sale por la derecha, ajustar hacia la izquierda
        if (finalLeft + dropdownWidth > window.innerWidth) {
          finalLeft = window.innerWidth - dropdownWidth - 16;
        }

        // Asegurar que no se salga por la izquierda
        if (finalLeft < 16) {
          finalLeft = 16;
        }

        // Asegurar que no se salga por arriba
        if (finalTop < 16) {
          finalTop = rect.bottom + 8;
        }

        setDropdownPosition({
          top: finalTop,
          left: finalLeft,
          width: dropdownWidth
        });
      }
    }
  }, [isMobile]);
  // Cerrar dropdown al hacer clic fuera y manejar scroll
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      
      // Para desktop con portal, necesitamos verificar de forma diferente
      if (!isMobile && isOpen) {
        // En desktop, el dropdown está en un portal, así que verificamos si el clic fue en el botón
        if (buttonRef.current && buttonRef.current.contains(target)) {
          return; // No cerrar si se hace clic en el botón
        }
        
        // Verificar si el clic fue en algún elemento del dropdown del portal
        const portalDropdown = document.querySelector('[role="listbox"][aria-label="Language selection"]');
        if (portalDropdown && portalDropdown.contains(target)) {
          return; // No cerrar si se hace clic dentro del dropdown
        }
        
        // Cerrar si el clic fue fuera del botón y del dropdown
        setIsOpen(false);
      } else if (isMobile) {
        // Para móvil, usar la lógica original
        if (
          dropdownRef.current && 
          !dropdownRef.current.contains(target) &&
          buttonRef.current &&
          !buttonRef.current.contains(target)
        ) {
          setIsOpen(false);
        }
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Este Escape cierra solo el desplegable: sin esto llegaba también al
        // menú móvil (que escucha en `window`) y lo cerraba a la vez.
        event.stopPropagation();
        setIsOpen(false);
      }
    };

    const handleScroll = () => {
      if (isOpen) {
        if (isMobile) {
          // En móvil, cerrar el dropdown al hacer scroll
          setIsOpen(false);
        } else {
          // En desktop, actualizar posición del dropdown
          updateDropdownPosition();
        }
      }
    };

    const handleResize = () => {
      if (isOpen) {
        updateDropdownPosition();
      }
    };

    if (isOpen) {
      // Para móvil, también escuchar en el document para clics fuera
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
      
      // Añadir listeners para scroll y resize - múltiples elementos
      window.addEventListener('scroll', handleScroll, { passive: true });
      document.addEventListener('scroll', handleScroll, { passive: true });
      window.addEventListener('resize', handleResize);
    }
    // El selector móvil solo vive dentro del menú móvil, que ya bloquea el
    // scroll del fondo mientras está abierto. Aquí no se toca `body.overflow`:
    // hacerlo desbloqueaba el fondo al cerrar el desplegable con el menú abierto.

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, isMobile, updateDropdownPosition]);

  const handleLanguageChange = async (langCode: string) => {
    if (isAnimating) return;
    setIsOpen(false);
    if (langCode === language) return;

    setIsAnimating(true);

    try {
      await setLanguage(langCode);
      // Pequeño delay para asegurar que el cambio se complete
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (error) {
      console.error('LanguageSelector: Error changing language:', error);
    } finally {
      setIsAnimating(false);
    }
  };

  const toggleDropdown = () => {
    if (!isAnimating) {
      if (!isOpen) {
        // Actualizar posición inmediatamente antes de abrir
        updateDropdownPosition();
        // Pequeño delay para asegurar que la posición se calcule correctamente
        requestAnimationFrame(() => {
          updateDropdownPosition();
        });
      }
      setIsOpen(!isOpen);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Botón principal */}
      <button
        ref={buttonRef}
        type="button"
        className="site-btn site-btn--ghost group relative !min-w-11 gap-1.5 !px-2.5 disabled:opacity-60"
        style={{
          backgroundColor: isOpen
            ? 'color-mix(in srgb, var(--primary-color) 9%, transparent)'
            : undefined,
          borderColor: isOpen ? 'var(--primary-color)' : undefined,
        }}
        onClick={toggleDropdown}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleDropdown();
          }
        }}
        disabled={isAnimating}
        aria-label={`Current language: ${currentLanguage.nativeName}`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        {/* Icono de globo */}
        <div className="flex items-center gap-1">
          <FaGlobe 
            size={12} 
            style={{ color: 'var(--primary-color)' }}
          />
          
          {/* Solo bandera en móvil, bandera + nombre en desktop */}
          <div className="flex items-center gap-1">
            <span className="text-sm" role="img" aria-label={currentLanguage.name}>
              {currentLanguage.flag}
            </span>
            <span className="hidden lg:block text-sm font-medium">
              {currentLanguage.nativeName}
            </span>
          </div>
        </div>

        {/* Flecha */}
        <div
          className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : 'rotate-0'}`}
        >
          <FaChevronDown 
            size={10} 
            style={{ color: 'var(--site-ink-soft)' }}
          />
        </div>
      </button>

      {/* Dropdown con Portal o posicionamiento relativo */}
      {isMobile ? (
        // Para móvil: dropdown relativo dentro del mismo contenedor
        <AnimatePresence>
          {isOpen && (
            <div
              role="listbox"
              aria-label="Language selection"
              className="absolute bottom-full right-0 mb-2 py-1 rounded-card border overflow-hidden shadow-e3"
              style={{
                width: Math.max(dropdownPosition.width, 160),
                backgroundColor: 'var(--card-bg-color)',
                borderColor: 'var(--site-line-strong)',
                zIndex: 2147483647, // Máximo z-index posible
                animation: 'fadeIn 0.2s ease-out'
              }}
            >
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={lang.code === language}
                  className="w-full min-h-11 flex items-center gap-2 px-3 py-2 transition-colors duration-fast"
                  style={{
                    backgroundColor: lang.code === language 
                      ? `color-mix(in srgb, var(--primary-color) 10%, transparent)`
                      : 'transparent',
                    color: lang.code === language 
                      ? 'var(--site-accent-ink)'
                      : 'var(--text-color)',
                  }}
                  onMouseEnter={(e) => {
                    if (lang.code !== language) {
                      e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--primary-color) 9%, transparent)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (lang.code !== language) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                  onClick={() => handleLanguageChange(lang.code)}
                  disabled={isAnimating}
                >
                  {/* Bandera */}
                  <span 
                    className="text-sm" 
                    role="img" 
                    aria-label={lang.name}
                  >
                    {lang.flag}
                  </span>

                  {/* Información del idioma */}
                  <div className="flex flex-col items-start">
                    <span className="text-sm font-medium">
                      {lang.nativeName}
                    </span>
                    <span 
                      className="text-xs"
                      style={{ color: 'var(--site-ink-faint)' }}
                    >
                      {lang.name}
                    </span>
                  </div>

                  {/* Indicador de selección */}
                  {lang.code === language && (
                    <div className="ml-auto flex items-center">
                      <div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--primary-color)' }}
                      />
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </AnimatePresence>
      ) : (
        // Para desktop: dropdown con portal
        typeof window !== 'undefined' && createPortal(
          <AnimatePresence>
            {isOpen && (
              <div
                role="listbox"
                aria-label="Language selection"
                className="fixed py-1 rounded-card border overflow-hidden shadow-e3"
                style={{
                  top: dropdownPosition.top,
                  left: dropdownPosition.left,
                  width: dropdownPosition.width,
                  backgroundColor: 'var(--card-bg-color)',
                  borderColor: 'var(--site-line-strong)',
                  zIndex: 2147483647, // Máximo z-index posible
                  animation: 'fadeIn 0.2s ease-out',
                  pointerEvents: 'auto' // Asegurar que reciba eventos
                }}
                onMouseDown={(e) => {
                  // Prevenir que el evento mousedown se propague y cause el cierre del dropdown
                  e.stopPropagation();
                }}
              >
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    role="option"
                    aria-selected={lang.code === language}
                    className="w-full min-h-11 flex items-center gap-2 px-3 py-2 transition-colors duration-fast"
                    style={{
                      backgroundColor: lang.code === language 
                        ? `color-mix(in srgb, var(--primary-color) 10%, transparent)`
                        : 'transparent',
                      color: lang.code === language 
                        ? 'var(--site-accent-ink)'
                        : 'var(--text-color)',
                    }}
                    onMouseEnter={(e) => {
                      if (lang.code !== language) {
                        e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--primary-color) 9%, transparent)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (lang.code !== language) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleLanguageChange(lang.code);
                    }}
                    onMouseDown={(e) => {
                      // Prevenir propagación del mousedown
                      e.stopPropagation();
                    }}
                    disabled={isAnimating}
                  >
                    {/* Bandera */}
                    <span 
                      className="text-sm" 
                      role="img" 
                      aria-label={lang.name}
                    >
                      {lang.flag}
                    </span>

                    {/* Información del idioma */}
                    <div className="flex flex-col items-start">
                      <span className="text-sm font-medium">
                        {lang.nativeName}
                      </span>
                      <span 
                        className="text-xs"
                        style={{ color: 'var(--site-ink-faint)' }}
                      >
                        {lang.name}
                      </span>
                    </div>

                    {/* Indicador de selección */}
                    {lang.code === language && (
                      <div className="ml-auto flex items-center">
                        <div
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--primary-color)' }}
                        />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </AnimatePresence>,
          document.body
        )
      )}

      {/* Loading overlay */}
      {isAnimating && (
        <div
          className="absolute inset-0 flex items-center justify-center rounded-field"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--background-color) 80%, transparent)',
          }}
        >
          <div
            className="w-3 h-3 border-2 border-transparent rounded-full animate-spin"
            style={{
              borderTopColor: 'var(--primary-color)',
              borderRightColor: 'var(--primary-color)',
            }}
          />
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;