/**
 * Tailwind CSS configuration: scanned folders and the theme.
 *
 * Colours come from CSS variables (src/app/globals.css) so light and dark use the same class
 * names: slate (warm neutrals; 50 = canvas, 900 = ink), white (card surface), primary (teal accent),
 * emerald / rose / amber / sky / blue / violet (status tints), tile-1..4 (pastel KPI tiles).
 * The older token names (canvas, surface, ink, line, accent, info, warn, danger) stay available.
 */
import type { Config } from 'tailwindcss';

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const ramp = (name: string) => Object.fromEntries(STEPS.map((s) => [s, `rgb(var(--c-${name}-${s}) / <alpha-value>)`]));
const one = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/pages/**/*.{js,ts,jsx,tsx,mdx}', './src/components/**/*.{js,ts,jsx,tsx,mdx}', './src/app/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        white: one('white'),
        slate: ramp('slate'),
        gray: ramp('slate'),
        primary: ramp('primary'),
        brand: { light: 'rgb(var(--c-primary-400) / <alpha-value>)', DEFAULT: 'rgb(var(--c-primary-600) / <alpha-value>)', dark: 'rgb(var(--c-primary-700) / <alpha-value>)' },
        emerald: ramp('emerald'),
        green: ramp('emerald'),
        rose: ramp('rose'),
        red: ramp('rose'),
        amber: ramp('amber'),
        yellow: ramp('amber'),
        sky: ramp('sky'),
        blue: ramp('blue'),
        violet: ramp('violet'),
        tile: { 1: one('tile-1'), 2: one('tile-2'), 3: one('tile-3'), 4: one('tile-4') },
        canvas: { DEFAULT: 'var(--ins-canvas)', tint: 'var(--ins-canvas-tint)' },
        surface: { DEFAULT: 'var(--ins-surface)', solid: 'var(--ins-surface-solid)', sunken: 'var(--ins-surface-sunken)' },
        ink: { DEFAULT: 'var(--ins-ink)', muted: 'var(--ins-muted)', faint: 'var(--ins-faint)' },
        line: { DEFAULT: 'var(--ins-line)', strong: 'var(--ins-line-strong)' },
        accent: { DEFAULT: 'var(--ins-accent)', strong: 'var(--ins-accent-strong)', soft: 'var(--ins-accent-soft)', on: 'var(--ins-on-accent)' },
        info: { DEFAULT: 'var(--ins-info)', soft: 'var(--ins-info-soft)' },
        warn: { DEFAULT: 'var(--ins-warn)', soft: 'var(--ins-warn-soft)' },
        danger: { DEFAULT: 'var(--ins-danger)', soft: 'var(--ins-danger-soft)' },
      },
      // 13px instead of Tailwind's 12px: the smallest common text size stays easy to read.
      fontSize: { xs: ['0.8125rem', { lineHeight: '1.25rem' }] },
      borderRadius: { card: 'var(--ins-radius-card)', tile: 'var(--ins-radius-tile)' },
      boxShadow: { card: 'inset 0 0 0 1px var(--line), var(--shadow)', lift: 'inset 0 0 0 1px var(--line), var(--shadow-lg)', ring: 'inset 0 0 0 1px var(--line)' },
      fontFamily: { sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};

export default config;
