import typography from "@tailwindcss/typography";
import { themedColors, themePlugin } from "./theme.mjs";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Newsreader", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        ...themedColors,
        editorial: {
          bg: "var(--editorial-bg)",
          band: "var(--editorial-band)",
          surface: "var(--editorial-surface)",
          ink: "var(--editorial-ink)",
          muted: "var(--editorial-muted)",
          border: "var(--editorial-border)",
          accent: "var(--editorial-accent)",
          "accent-tint": "var(--editorial-accent-tint)",
          btn: "var(--editorial-btn)",
          "btn-ink": "var(--editorial-btn-ink)",
          "btn-edge": "var(--editorial-btn-edge)",
        },
        workspace: {
          bg: "var(--workspace-bg)",
          surface: "var(--workspace-surface)",
          ink: "var(--workspace-ink)",
          muted: "var(--workspace-muted)",
          border: "var(--workspace-border)",
        },
      },
    },
  },
  plugins: [typography, themePlugin],
};
