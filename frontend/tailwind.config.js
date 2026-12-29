/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: '#FFFFFF',
          dark: '#161619',
        },
        canvas: {
          DEFAULT: '#F6F5F2',
          dark: '#0C0C0E',
        },
        sidebar: {
          DEFAULT: '#FAF9F6',
          dark: '#111114',
        },
        hairline: {
          DEFAULT: '#E6E4DE',
          dark: '#26262B',
        },
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(17, 17, 17, 0.04)',
        elevated: '0 4px 16px rgba(17, 17, 17, 0.06), 0 1px 3px rgba(17, 17, 17, 0.04)',
        'elevated-dark': '0 12px 32px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.04) inset',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        pop: {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'slide-r': {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        rise: 'rise 0.2s cubic-bezier(0.22, 1, 0.36, 1) both',
        pop: 'pop 0.14s cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-r': 'slide-r 0.2s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
