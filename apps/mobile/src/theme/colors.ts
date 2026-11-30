// The website's palette (apps/web/src/index.css), with its oklch colours written as hex, which is
// what React Native understands. Change a colour there and here together.

const light = {
  // Warm paper and a soft brown-black ink: a desk in a small shop, not a screen.
  background: '#fff9ed',
  foreground: '#2d2926',
  card: '#ffffff',
  popover: '#ffffff',
  paper: '#fef3e2',
  primary: '#2d2926',
  primaryForeground: '#fff9ed',
  good: '#377249',
  signal: '#f5ae39',
  secondary: '#f1e6d6',
  muted: '#f1e6d6',
  mutedForeground: '#6a6257',
  destructive: '#c3441c',
  warning: '#fbe9c6',
  warningForeground: '#7e4f04',
  border: '#e9dcc8',
  input: '#e2d6c2',
  ring: '#d3721e',
  chart1: '#2d2a26',
  chart2: '#c47f0e',
  chart3: '#238ea9',
  // The "You sold" card: dark in both themes.
  ink: '#2d2926',
  inkForeground: '#fff9ed',
}

export type Colors = typeof light
export type ColorName = keyof Colors

// Evening desk: the same desk with the lamp on.
const dark: Colors = {
  background: '#1f1b17',
  foreground: '#f3e9da',
  card: '#2b251f',
  popover: '#2b251f',
  paper: '#332c25',
  primary: '#f3e9da',
  primaryForeground: '#1f1b17',
  good: '#6fbf8b',
  signal: '#f2b134',
  secondary: '#3a322a',
  muted: '#3a322a',
  mutedForeground: '#b8ac9b',
  destructive: '#ef7a55',
  warning: '#4a3a18',
  warningForeground: '#f6cf7a',
  border: '#3a322a',
  input: '#4a4036',
  ring: '#f2b134',
  chart1: '#f3e9da',
  chart2: '#f2b134',
  chart3: '#7fb3d5',
  ink: '#14110e',
  inkForeground: '#f3e9da',
}

export const PALETTES = { light, dark }

// alpha('#c3441c', 0.12) is what "bg-destructive/12" is on the website.
export function alpha(hex: string, opacity: number): string {
  return hex + Math.round(opacity * 255).toString(16).padStart(2, '0')
}

// Cards rest on the page with a soft shadow instead of a hard outline.
export const softShadow = (colors: Colors) =>
  `0px 1px 0px ${colors.border}, 0px 10px 30px rgba(120, 80, 30, 0.06)`
// The lit half of a pill row.
export const pillShadow = '0px 1px 2px rgba(120, 80, 30, 0.12)'

export const RADIUS = { sm: 10, md: 13, lg: 16, xl: 22, '2xl': 28, '3xl': 35, full: 999 } as const
