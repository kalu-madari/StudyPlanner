/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: {
          primary: 'var(--color-bg-primary)',
          secondary: 'var(--color-bg-secondary)',
          tertiary: 'var(--color-bg-tertiary)',
        },
        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          tertiary: 'var(--color-text-tertiary)',
        },
        accent: {
          main: 'var(--color-accent-main)',
          text: 'var(--color-accent-text)',
          hover: 'var(--color-accent-hover)',
          foreground: 'var(--color-accent-foreground)',
        },
        status: {
          error: '#ef4444',
          success: '#10b981',
        },
        // Mapped StudyPlanner specific colors to Kaku variables for smooth integration
        sp: {
          bg: 'var(--color-bg-primary)',
          surface: 'var(--color-bg-secondary)',
          'surface-2': 'var(--color-bg-tertiary)',
          text: 'var(--color-text-primary)',
          'text-secondary': 'var(--color-text-secondary)',
          border: 'var(--color-bg-tertiary)',
          danger: '#ef4444',
          success: '#10b981',
          warning: '#f59e0b',
        }
      },
      fontFamily: {
        ui: ['Inter', 'system-ui', 'sans-serif'],
        editor: ['Merriweather', 'serif'],
        editorSans: ['Inter', 'sans-serif'],
      },
      spacing: {
        '0': '0',
        '1': '4px',
        '2': '8px',
        '3': '12px',
        '4': '16px',
        '5': '20px',
        '6': '24px',
        '8': '32px',
        '10': '40px',
        '12': '48px',
        '16': '64px',
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '6px',
        md: '6px',
        lg: '8px',
      }
    },
  },
  plugins: [require("tailwindcss-animate")],
}
