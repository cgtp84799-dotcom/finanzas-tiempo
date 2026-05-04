import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#0b0f0e",
          elevated: "#11171a",
          subtle: "#161e22",
          hover: "#1c252a",
        },
        border: {
          DEFAULT: "#1f2a30",
          strong: "#2a363d",
        },
        fg: {
          DEFAULT: "#e8efea",
          muted: "#9ba8a4",
          subtle: "#6e7a76",
        },
        accent: {
          DEFAULT: "#3ecf8e",
          hover: "#5dd9a0",
          subtle: "#3ecf8e15",
        },
        holy: {
          DEFAULT: "#c4a574",
          hover: "#d4b88c",
          subtle: "#c4a57415",
        },
        success: "#3ecf8e",
        warning: "#f5a623",
        danger: "#e5484d",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      borderRadius: {
        DEFAULT: "8px",
        md: "10px",
        lg: "14px",
        xl: "20px",
      },
      animation: {
        "fade-in": "fadeIn 0.2s ease-out",
        "slide-up": "slideUp 0.3s ease-out",
        "pulse-soft": "pulseSoft 1.4s ease-in-out infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
