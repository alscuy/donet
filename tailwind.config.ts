import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}', './shared/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Monochrome DONET palette
        ink: '#F5F5F3',
        muted: '#8E8E8E',
        charcoal: '#0B0B0B',
        surface: '#141414',
        'surface-2': '#1A1A1A',
        'surface-3': '#222222',
        border: '#292929',
        paper: '#FAFAF8',
        'paper-soft': '#F4F4F2',
        // Accent tokens kept for compatibility, mapped to monochrome
        violet: '#F2F2F0',
        blue: '#9AA3AD',
        coral: '#D9857A',
        mint: '#7FC8A9',
        ring: '#F2F2F0',
        background: '#0B0B0B',
        foreground: '#F5F5F3',
        primary: { DEFAULT: '#F5F5F3', foreground: '#0B0B0B' },
        secondary: { DEFAULT: '#1F1F1F', foreground: '#F5F5F3' },
        destructive: { DEFAULT: '#D9857A', foreground: '#1A0B09' },
        accent: { DEFAULT: '#1F1F1F', foreground: '#F5F5F3' },
        card: { DEFAULT: '#141414', foreground: '#F5F5F3' },
        popover: { DEFAULT: '#161616', foreground: '#F5F5F3' },
        input: '#292929',
        success: '#7FC8A9',
      },
      fontFamily: {
        sans: ['Inter', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
        '3xl': '22px',
      },
      boxShadow: {
        soft: '0 10px 40px -20px rgba(0,0,0,.8)',
        card: '0 24px 60px -30px rgba(0,0,0,.9)',
        glow: '0 0 46px -14px rgba(255,255,255,.22)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #FFFFFF 0%, #A9A9A6 100%)',
        'brand-gradient-soft': 'linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.04))',
        'coral-gradient': 'linear-gradient(135deg, #E4E4E0 0%, #A5A5A1 100%)',
        'mint-gradient': 'linear-gradient(135deg, #F5F5F3 0%, #B9B9B5 100%)',
      },
      keyframes: {
        'gradient-pan': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'marquee': {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' },
        },
        'marquee-reverse': {
          from: { transform: 'translateX(-50%)' },
          to: { transform: 'translateX(0)' },
        },
        'drift-slow': {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(2%, -3%, 0) scale(1.06)' },
        },
      },
      animation: {
        'gradient-pan': 'gradient-pan 12s ease infinite',
        float: 'float 6s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 3s ease-in-out infinite',
        shimmer: 'shimmer 1.8s infinite',
        'fade-up': 'fade-up .45s ease-out',
        marquee: 'marquee 34s linear infinite',
        'marquee-reverse': 'marquee-reverse 34s linear infinite',
        'drift-slow': 'drift-slow 18s ease-in-out infinite',
      },
    },
  },
  plugins: [animate],
} satisfies Config
