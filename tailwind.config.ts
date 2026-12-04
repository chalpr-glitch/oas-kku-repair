import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Modern Forest & Sage Green Service-App Palette
        kku: {
          50: "#F2F7F4",
          100: "#E4F0E8",
          200: "#C5DFCE",
          300: "#99C7AA",
          400: "#63A87E",
          500: "#3D8B5E",
          600: "#246B45",
          700: "#1C5537",
          800: "#17432C",
          900: "#133624",
        },
        surface: {
          50: "#F7FAF8",
          100: "#EEF4F0",
          200: "#E1EAE4",
        },
      },
      fontFamily: {
        sans: ["var(--font-noto-sans-thai)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
