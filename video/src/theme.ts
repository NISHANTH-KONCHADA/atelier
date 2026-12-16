import { Easing, interpolate } from 'remotion'

export const COLOR = {
  text: '#ffffff',
  muted: '#a4a4a8',
  faint: '#6c6c72',
  line: 'rgba(255, 255, 255, 0.14)',
  surface: 'rgba(13, 13, 16, 0.86)',
  block: '#1c1c20',
  rose: '#e3a9ad',
  plum: '#a35f78',
  lilac: '#b9aeea',
  green: '#7fd6a8',
  amber: '#f2b866',
  red: '#ff7a85',
  blue: '#7fb2ff',
  paper: '#fbfbf9',
  ink: '#1c1c1a',
}

export const FONT = {
  pixel: "'Doto Variable', monospace",
  sans: "'Inter Variable', 'Segoe UI', sans-serif",
  mono: "'Cascadia Code', Consolas, monospace",
  serif: "Georgia, 'Times New Roman', serif",
}

export const EASE = Easing.bezier(0.22, 1, 0.36, 1)

export const tween = (frame: number, [start, end]: [number, number], [from, to]: [number, number] = [0, 1], easing = EASE): number =>
  interpolate(frame, [start, Math.max(end, start + 1)], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing })
