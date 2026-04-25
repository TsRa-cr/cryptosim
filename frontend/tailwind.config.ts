import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#080b10",
        panel: "#111722",
        panelSoft: "#16202d",
        line: "#263244",
        mint: "#31d7a1",
        amber: "#f5b64a",
        danger: "#ff6868"
      },
      boxShadow: {
        soft: "0 16px 40px rgba(0, 0, 0, 0.22)"
      }
    }
  },
  plugins: []
};

export default config;
