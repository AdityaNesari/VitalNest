/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#192f35',
        muted: '#748389',
        brand: { 50: '#eef8f5', 100: '#d9eee7', 500: '#218878', 600: '#147565', 700: '#125e52' },
      },
      fontFamily: { sans: ['"Inter"', '"Segoe UI"', 'sans-serif'] },
      boxShadow: { card: '0 4px 24px -12px rgb(22 53 46 / 12%)' },
    },
  },
  plugins: [],
};
