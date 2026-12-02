/** @type {import('tailwindcss').Config} */
// Classic, warm neutral scale mapped for light theme legibility
const warmScale = {
  50: '#252525',
  100: '#252525',
  200: '#3D3C38',
  300: '#52514C',
  400: '#686761',
  500: '#92918A',
  600: '#B8B6AE',
  700: '#D5D2C9',
  800: '#E2E0D9',
  900: '#EEECE6',
  950: '#F5F3EE',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        dark: {
          bg: '#F5F3EE',
          surface: '#EEECE6',
          card: '#FFFFFF',
          cardHover: '#EAE8E1',
          elevated: '#FAF9F6',
          border: '#E2E0D9',
          borderLight: '#D5D2C9',
        },
        text: {
          primary: '#252525',
          secondary: '#686761',
          muted: '#92918A',
        },
        brand: {
          ...warmScale,
          accent: '#252525',
          cyan: '#686761',
          emerald: '#252525',
          amber: '#686761',
          rose: '#686761',
        },
        slate: warmScale,
        gray: warmScale,
        zinc: warmScale,
        neutral: warmScale,
        purple: warmScale,
        violet: warmScale,
        indigo: warmScale,
        blue: warmScale,
        sky: warmScale,
        cyan: warmScale,
        emerald: warmScale,
        green: warmScale,
        amber: warmScale,
        yellow: warmScale,
        orange: warmScale,
        rose: warmScale,
        red: warmScale,
        pink: warmScale,
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        'xl': '12px',
        '2xl': '14px',
      },
      boxShadow: {
        'subtle': '0 1px 2px rgba(37, 37, 37, 0.05)',
        'card': '0 4px 16px rgba(37, 37, 37, 0.06)',
        'elevated': '0 10px 28px rgba(37, 37, 37, 0.08)',
        'glow-purple': '0 0 0 1px rgba(37, 37, 37, 0.12)',
        'glow-blue': '0 0 0 1px rgba(37, 37, 37, 0.12)',
        'glow-cyan': '0 0 0 1px rgba(37, 37, 37, 0.10)',
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-out forwards',
        'slide-up': 'slideUp 0.25s ease-out forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
