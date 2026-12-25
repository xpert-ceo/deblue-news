/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: { ink: "#101010", paper: "#f7f7f5", signal: "#d71920", muted: "#777777" },
      fontFamily: { sans: ["Arial", "Helvetica Neue", "sans-serif"], serif: ["Georgia", "serif"] }
    }
  },
  plugins: []
};
