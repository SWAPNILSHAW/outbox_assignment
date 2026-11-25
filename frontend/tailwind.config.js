/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          green: '#00A651',
          greenHover: '#008f45',
          softMint: '#E8F5EE',
          lightBg: '#F5F6F8',
          border: '#E5E7EB',
          amberPill: '#FFF3E0',
          amberText: '#F59E0B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
