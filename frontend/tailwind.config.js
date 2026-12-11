/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      // Palette de couleurs
      colors: {
        brand: {
          navy: "#1A2C44",
          teal: "#0C9F8C",
        },

        primary: {
          DEFAULT: "#1A2C44",
          hover: "#263C56",
          light: "#526D82",
          outline: "#1A2C44",
          waiting: "#087F72",
        },

        accent: {
          DEFAULT: "#0C9F8C",
          light: "#E6F5F2",
          hover: "#087F72",
        },

        secondary: {
          DEFAULT: "#1A2C44",
          hover: "#263C56",
        },

        background: "rgb(var(--color-background) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        input: "rgb(var(--color-input) / <alpha-value>)",

        text: {
          primary: "rgb(var(--color-text-primary) / <alpha-value>)",
          secondary: "rgb(var(--color-text-secondary) / <alpha-value>)",
          muted: "rgb(var(--color-text-muted) / <alpha-value>)",
        },

        border: "rgb(var(--color-border) / <alpha-value>)",

        success: {
          DEFAULT: "#087F72",
          light: "#E6F5F2",
        },

        danger: {
          DEFAULT: "#DC2626",
          light: "#FEE2E2",
        },

        warning: {
          DEFAULT: "#D97706",
          light: "#FEF3C7",
        },
      },

      // Typographie
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        heading: ["Inter", "sans-serif"],
      },

      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },

      // Arrondis
      borderRadius: {
        card: "1rem",
        button: "0.625rem",
        input: "0.5rem",
      },

      // Ombres
      boxShadow: {
        card: "0 2px 8px rgb(26 44 68 / 6%)",
        dropdown: "0 8px 24px rgb(26 44 68 / 12%)",
      },

      // Espacements personnalisés
      spacing: {
        section: "1.5rem",
      },
    },
  },
  plugins: [],
};
