/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'sp-bg': '#0f0f13',
        'sp-surface': '#1a1a24',
        'sp-surface-2': '#242436',
        'sp-border': '#2e2e44',
        'sp-primary': '#6c5ce7',
        'sp-primary-hover': '#7c6ff0',
        'sp-accent': '#00cec9',
        'sp-text': '#e8e8f0',
        'sp-text-secondary': '#8888a8',
        'sp-success': '#00b894',
        'sp-warning': '#fdcb6e',
        'sp-danger': '#e17055',
      },
      fontFamily: {
        'sans': ['Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-in': 'slideIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-20px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      }
    },
  },
  plugins: [],
}
