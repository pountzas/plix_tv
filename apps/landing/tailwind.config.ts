import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        landing: {
          bg: "#0E0F13",
          surface: "#17181E",
          "surface-raised": "#1F2028",
          border: "#2E3039",
          text: "#F3F4F6",
          muted: "#9DA3AE",
          accent: "#C084FC",
          mock: "#6C727F",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      maxWidth: {
        content: "72rem",
      },
    },
  },
  plugins: [],
};

export default config;