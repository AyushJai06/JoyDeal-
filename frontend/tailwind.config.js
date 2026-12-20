/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF8F4',
        surface: '#FFFFFF',
        charcoal: '#141414',
        graphite: '#2B2A28',
        muted: '#66615B',
        sand: '#E6E1D9',
        gold: {
          DEFAULT: '#B48A4E',
          dark: '#8F6B36',
          soft: '#F4EDE2',
        },
        crimson: '#B42318',
        forest: '#146C43',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 14px 36px -14px rgba(20, 20, 20, 0.14)',
        frame: '0 18px 36px -16px rgba(20, 20, 20, 0.28)',
      },
    },
  },
  plugins: [],
};
