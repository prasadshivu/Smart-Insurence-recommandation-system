/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // main text / dark shades
        dark: {
          DEFAULT: "#1F2937",
          light: "#374151",
        },
        // page background
        page: "#F4F6F9",
        // primary brand colour (blue)
        brand: {
          DEFAULT: "#1D4ED8",
          light: "#E8F0FE",
          dark: "#1E3A8A",
          mid: "#3B82F6",
        },
        // warning / pending (orange)
        warn: {
          DEFAULT: "#C2610C",
          light: "#FEF3E2",
        },
        // error / high risk (red)
        danger: {
          DEFAULT: "#C62828",
          light: "#FDECEC",
        },
        // success (green) - used for approved / low risk
        good: {
          DEFAULT: "#15803D",
          light: "#E7F6EC",
        },
        // secondary grey text
        muted: {
          DEFAULT: "#6B7280",
          light: "#9CA3AF",
        },
        line: "#E3E7ED",
      },
      fontFamily: {
        sans: ["'Poppins'", "Arial", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,0.08)",
        lift: "0 2px 6px rgba(0,0,0,0.12)",
        glow: "0 0 0 2px rgba(29,78,216,0.25)",
      },
    },
  },
  plugins: [],
};
