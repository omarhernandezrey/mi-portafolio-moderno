/** @type {import('tailwindcss').Config} */

// Tailwind 3 no puede aplicar `/alpha` directamente a colores definidos como
// `var(--color)`. `color-mix()` sí permite generar variantes translúcidas sin
// duplicar canales RGB por cada paleta.
const withAlpha = (variable) =>
  `color-mix(in srgb, var(${variable}) calc(<alpha-value> * 100%), transparent)`;

module.exports = {
  darkMode: "class", // Habilita el modo oscuro basado en una clase
  content: [
    // Rutas corregidas para la estructura src/
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    // Mantener compatibilidad con estructura raíz si es necesario
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Colores personalizados para trabajar con las variables CSS
      colors: {
        // Variables CSS dinámicas (con soporte real para /alpha)
        primary: withAlpha("--primary-color"),
        accent: withAlpha("--accent-color"),
        background: withAlpha("--background-color"),
        "secondary-bg": withAlpha("--secondary-background-color"),
        "text-main": withAlpha("--text-color"),
        "text-muted": withAlpha("--muted-color"),
        "card-bg": withAlpha("--card-bg-color"),
        "white-custom": withAlpha("--white-color"),
        // Superficies semánticas exclusivas del panel admin
        "admin-bg": withAlpha("--admin-bg"),
        "admin-surface": withAlpha("--admin-surface"),
        "admin-raised": withAlpha("--admin-raised"),
        "admin-line": withAlpha("--admin-line"),
        "admin-ink": withAlpha("--admin-ink"),
        "admin-muted": withAlpha("--admin-muted"),
        "admin-success": withAlpha("--admin-success"),
        "admin-warning": withAlpha("--admin-warning"),
        "admin-danger": withAlpha("--admin-danger"),
        "admin-info": withAlpha("--admin-info"),
        // Color oficial de WhatsApp (fijo, fuera de las paletas): solo su icono.
        whatsapp: withAlpha("--whatsapp-color"),
        // Paleta de datos. Fija a propósito (ver globals.css): un color de
        // serie que se mueve con la paleta activa no puede garantizar
        // contraste ni separación bajo daltonismo.
        "chart-1": withAlpha("--chart-1"),
        "chart-2": withAlpha("--chart-2"),
        "chart-3": withAlpha("--chart-3"),
        "chart-4": withAlpha("--chart-4"),
        "chart-5": withAlpha("--chart-5"),
        "chart-6": withAlpha("--chart-6"),
        "chart-7": withAlpha("--chart-7"),
        "chart-8": withAlpha("--chart-8"),
        "chart-grid": withAlpha("--chart-grid"),
        "chart-axis": withAlpha("--chart-axis"),
      },
      // Familias del sistema. Salen de las variables de `globals.css`, que a su
      // vez leen las de `next/font`. Una variable que no existe invalida la
      // declaración entera, así que aquí no se citan fuentes que no se cargan.
      fontFamily: {
        sans: ["var(--main-font-family)", "sans-serif"],
        mono: ["var(--mono-font-family)", "monospace"],
        main: ["var(--main-font-family)", "sans-serif"],
      },
      // Animaciones mejoradas
      animation: {
        fadeIn: "fadeIn 0.7s ease-in-out forwards",
        fadeInUp: "fadeInUp 1s ease-out",
        pulse: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        bounce: "bounce 1s infinite",
        gradient: "gradient 5s ease infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        fadeInUp: {
          "0%": {
            opacity: "0",
            transform: "translateY(20px)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0)",
          },
        },
        gradient: {
          "0%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      },
      // Efectos especiales para las paletas
      boxShadow: {
        neon: "var(--neon-glow, 0 0 10px rgba(255, 0, 255, 0.5))",
        leaf: "var(--leaf-shadow, 0 4px 6px rgba(76, 175, 80, 0.2))",
        wave: "var(--wave-shadow, 0 4px 8px rgba(0, 180, 216, 0.3))",
        royal: "var(--royal-glow, 0 0 10px rgba(156, 39, 176, 0.5))",
        "custom-primary":
          "0 8px 25px color-mix(in srgb, var(--primary-color) 30%, transparent)",
        "custom-accent":
          "0 4px 15px color-mix(in srgb, var(--accent-color) 25%, transparent)",
        // Escala de elevación. `e3` canoniza la sombra que estaba escrita a
        // mano en AdminCard; el spread negativo es intencional: la tarjeta se
        // hunde en la superficie en vez de flotar con un halo duro.
        e1: "var(--elev-1)",
        e2: "var(--elev-2)",
        e3: "var(--elev-3)",
        e4: "var(--elev-4)",
      },
      // Gradientes dinámicos
      backgroundImage: {
        "gradient-primary":
          "linear-gradient(135deg, var(--primary-color), var(--accent-color))",
        "gradient-sunset":
          "var(--sunset-gradient, linear-gradient(135deg, #ff6b6b, #ffb347))",
        "gradient-gold":
          "var(--gold-gradient, linear-gradient(135deg, #c5961f, #ffd65a))",
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
      },
      // Radio nombrado — evita el `rounded-[32px]` arbitrario que había
      // suelto y da una escala con intención semántica.
      borderRadius: {
        field: "var(--radius-field)",
        chip: "var(--radius-chip)",
        card: "var(--radius-card)",
        panel: "var(--radius-panel)",
        canvas: "var(--radius-canvas)",
      },
      // Escala tipográfica por rol. El dashboard necesita cifras grandes que
      // respiren en móvil y no desborden: de ahí los clamp().
      fontSize: {
        kicker: [
          "0.6875rem",
          { lineHeight: "1", letterSpacing: "0.2em", fontWeight: "600" },
        ],
        label: ["0.8125rem", { lineHeight: "1.2", letterSpacing: "0.01em" }],
        metric: [
          "clamp(1.75rem, 1.2rem + 2.4vw, 2.75rem)",
          { lineHeight: "0.95", letterSpacing: "-0.03em", fontWeight: "700" },
        ],
        "metric-sm": [
          "clamp(1.25rem, 1rem + 1.2vw, 1.75rem)",
          { lineHeight: "1", letterSpacing: "-0.02em", fontWeight: "700" },
        ],
        section: [
          "clamp(1.125rem, 1rem + 0.6vw, 1.5rem)",
          { lineHeight: "1.15", letterSpacing: "-0.015em", fontWeight: "600" },
        ],
        // Pasos micro (T-24): oficializan los text-[9/10/11px] que el panel
        // ya usaba como literales. Cadenas simples a propósito — un objeto
        // con lineHeight cambiaría el render respecto al literal, que solo
        // fijaba font-size; así la migración es idéntica píxel a píxel.
        "2xs": "0.6875rem",
        "3xs": "0.625rem",
        "4xs": "0.5625rem",
      },
      // Duraciones y easings tokenizados (antes: 0.3s en body y un
      // cubic-bezier suelto en el hero).
      transitionDuration: {
        fast: "var(--dur-fast)",
        base: "var(--dur-base)",
        slow: "var(--dur-slow)",
      },
      transitionTimingFunction: {
        "out-expo": "var(--ease-out-expo)",
        "in-out-soft": "var(--ease-in-out-soft)",
      },
      // Radios de glow: el portafolio ilumina con blur, no con box-shadow.
      blur: {
        "glow-sm": "var(--glow-sm)",
        "glow-md": "var(--glow-md)",
        "glow-lg": "var(--glow-lg)",
      },
      // Espaciado personalizado
      spacing: {
        18: "4.5rem",
        88: "22rem",
        128: "32rem",
      },
      // Tamaños de pantalla adicionales
      screens: {
        xs: "475px",
        "3xl": "1600px",
      },
      // Transiciones suaves
      transitionProperty: {
        height: "height",
        spacing: "margin, padding",
        colors:
          "color, background-color, border-color, text-decoration-color, fill, stroke",
      },
      // Filtros especiales
      backdropBlur: {
        xs: "2px",
      },
      // Z-index organizados
      zIndex: {
        60: "60",
        70: "70",
        80: "80",
        90: "90",
        100: "100",
      },
    },
  },
  plugins: [
    // Requerido por las clases `prose`/`prose-*` (usadas en /proposal y otras
    // vistas de documento largo) — estaba instalado en package.json pero
    // nunca registrado aquí, así que esas clases no hacían nada.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- config CommonJS
    require("@tailwindcss/typography"),

    // Plugin para formularios (opcional, comenta si no lo usas)
    // require("@tailwindcss/forms"),

    // Plugin personalizado para utilidades adicionales
    function ({ addUtilities }) {
      addUtilities({
        ".text-shadow": {
          textShadow: "0 2px 4px rgba(0,0,0,0.5)",
        },
        ".text-shadow-lg": {
          textShadow: "0 4px 8px rgba(0,0,0,0.5)",
        },
        ".bg-glass": {
          backgroundColor: "rgba(255, 255, 255, 0.1)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(255, 255, 255, 0.2)",
        },
        ".scrollbar-hide": {
          "-ms-overflow-style": "none",
          "scrollbar-width": "none",
          "&::-webkit-scrollbar": {
            display: "none",
          },
        },
      });
    },
  ],
};
