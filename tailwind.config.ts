import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#04050a',
          900: '#070910',
          850: '#0a0d16',
          800: '#0d111b',
          700: '#141a27',
          600: '#1c2434',
        },
        mint: {
          300: '#7df8d3',
          400: '#4ef2c0',
          500: '#22d3a0',
          600: '#10b981',
        },
        plum: {
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
        },
        gold: '#f7c948',
        coral: '#ff6b6b',
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        display: [
          'var(--font-display)',
          'Space Grotesk',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 60px -18px rgba(34,211,160,0.55)',
        'glow-plum': '0 0 60px -18px rgba(139,92,246,0.55)',
        card: '0 24px 60px -30px rgba(0,0,0,0.9)',
        lift: '0 30px 70px -34px rgba(0,0,0,0.95), 0 1px 0 0 rgba(255,255,255,0.05) inset',
      },
      backgroundImage: {
        'grid-fade':
          'linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px)',
        'mint-sheen': 'linear-gradient(100deg, transparent 25%, rgba(255,255,255,0.5) 48%, transparent 72%)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)', filter: 'blur(5px)' },
          '100%': { opacity: '1', transform: 'translateY(0)', filter: 'blur(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(34,211,160,0.5)' },
          '70%': { boxShadow: '0 0 0 10px rgba(34,211,160,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(34,211,160,0)' },
        },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateX(24px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        confetti: {
          '0%': { transform: 'translateY(-10px) rotate(0deg)', opacity: '1' },
          '100%': { transform: 'translateY(320px) rotate(540deg)', opacity: '0' },
        },
        'sheet-up': {
          '0%': { transform: 'translateY(100%)', opacity: '0.7' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)', filter: 'blur(6px)' },
          '70%': { opacity: '1', transform: 'scale(1.008)', filter: 'blur(0)' },
          '100%': { opacity: '1', transform: 'scale(1)', filter: 'blur(0)' },
        },
        aurora: {
          '0%, 100%': { transform: 'translate3d(-4%, -2%, 0) scale(1)' },
          '50%': { transform: 'translate3d(5%, 3%, 0) scale(1.14)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        orbit: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        glow: {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '1' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'step-in': {
          '0%': { opacity: '0', transform: 'translateX(16px) scale(0.99)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        'count-pop': {
          '0%': { transform: 'scale(0.92)', opacity: '0.4' },
          '60%': { transform: 'scale(1.03)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        // Motion added for the loading screens, hero and confirmation flows.
        sheen: {
          '0%': { transform: 'translateX(-140%) skewX(-12deg)' },
          '100%': { transform: 'translateX(260%) skewX(-12deg)' },
        },
        bob: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        ripple: {
          '0%': { transform: 'scale(0.82)', opacity: '0.65' },
          '100%': { transform: 'scale(1.75)', opacity: '0' },
        },
        scan: {
          '0%': { transform: 'translateY(-40%)', opacity: '0' },
          '35%': { opacity: '0.8' },
          '100%': { transform: 'translateY(520%)', opacity: '0' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.2' },
        },
        tick: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'bar-indeterminate': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(320%)' },
        },
        // Route-level entrance used by app/dashboard/template.tsx. Short and
        // horizontal-free so it feels like the page settled, not slid.
        'page-in': {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.996)', filter: 'blur(3px)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
        },
        'row-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)', filter: 'blur(2px)' },
          '100%': { opacity: '1', transform: 'translateY(0)', filter: 'blur(0)' },
        },
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateY(-14px) scale(0.94)', filter: 'blur(8px)' },
          '70%': { opacity: '1', transform: 'translateY(2px) scale(1.006)', filter: 'blur(0)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
        },
        'toast-progress': {
          '0%': { transform: 'scaleX(1)' },
          '100%': { transform: 'scaleX(0)' },
        },
        'toast-out': {
          '0%': { opacity: '1', transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
          '100%': { opacity: '0', transform: 'translateY(-10px) scale(0.96)', filter: 'blur(4px)' },
        },
        'pop-out': {
          '0%': { opacity: '1', transform: 'scale(1)' },
          '100%': { opacity: '0', transform: 'scale(0.96)' },
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        'option-pop': {
          '0%': { transform: 'scale(0.985)' },
          '55%': { transform: 'scale(1.012)' },
          '100%': { transform: 'scale(1)' },
        },
        'glow-breathe': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-5px)' },
          '75%': { transform: 'translateX(5px)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s cubic-bezier(0.22,1,0.36,1) both',
        shimmer: 'shimmer 2.4s linear infinite',
        'pulse-ring': 'pulse-ring 2s infinite',
        'slide-in': 'slide-in 0.35s cubic-bezier(0.22,1,0.36,1) both',
        marquee: 'marquee 40s linear infinite',
        confetti: 'confetti 1.6s ease-out forwards',
        'sheet-up': 'sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both',
        'pop-in': 'pop-in 0.2s cubic-bezier(0.22,1,0.36,1) both',
        aurora: 'aurora 16s ease-in-out infinite',
        float: 'float 6s ease-in-out infinite',
        orbit: 'orbit 22s linear infinite',
        glow: 'glow 3s ease-in-out infinite',
        rise: 'rise 0.5s cubic-bezier(0.22,1,0.36,1) both',
        'step-in': 'step-in 0.38s cubic-bezier(0.22,1,0.36,1) both',
        'count-pop': 'count-pop 0.45s cubic-bezier(0.22,1,0.36,1) both',
        sheen: 'sheen 2.6s ease-in-out infinite',
        bob: 'bob 3.2s ease-in-out infinite',
        ripple: 'ripple 2.4s ease-out infinite',
        scan: 'scan 4.5s ease-in-out infinite',
        blink: 'blink 1.6s ease-in-out infinite',
        tick: 'tick 0.34s cubic-bezier(0.22,1,0.36,1) both',
        'bar-indeterminate': 'bar-indeterminate 1.5s ease-in-out infinite',
        'page-in': 'page-in 0.34s cubic-bezier(0.22,1,0.36,1) both',
        // `backwards`, not `both`: filling forward would keep the final
        // transform on the element and cancel the :active press scale.
        'row-in': 'row-in 0.26s cubic-bezier(0.22,1,0.36,1) backwards',
        'toast-in': 'toast-in 0.42s cubic-bezier(0.22,1,0.36,1) both',
        'toast-progress': 'toast-progress linear forwards',
        'toast-out': 'toast-out 0.22s cubic-bezier(0.4,0,1,1) forwards',
        'pop-out': 'pop-out 0.2s cubic-bezier(0.4,0,1,1) forwards',
        'fade-out': 'fade-out 0.4s ease-out forwards',
        'option-pop': 'option-pop 0.24s cubic-bezier(0.22,1,0.36,1)',
        'glow-breathe': 'glow-breathe 3.4s ease-in-out infinite',
        shake: 'shake 0.24s ease-in-out',
      },
    },
  },
  plugins: [],
};

export default config;
