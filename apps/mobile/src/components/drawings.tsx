import Svg, { Path } from 'react-native-svg'

import { useColors } from '@/theme/theme-provider'

// The website's small ink drawings. They are decoration, so screen readers skip them.

export function CaughtUpDrawing() {
  const colors = useColors()
  const pen = { stroke: colors.foreground, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const
  return (
    <Svg viewBox="0 0 190 130" width={164} height={112}>
      <Path {...pen} d="M 10 116 L 180 116" />
      <Path {...pen} d="M 52 62 L 58 112 Q 59 116 64 116 L 104 116 Q 109 116 110 112 L 116 62 Z" />
      <Path {...pen} d="M 116 74 C 136 72, 138 98, 113 100" />
      <Path {...pen} d="M 70 50 C 64 40, 78 34, 72 22" />
      <Path {...pen} d="M 86 48 C 80 36, 94 30, 88 16" />
      <Path {...pen} d="M 102 50 C 96 40, 110 34, 104 24" />
      <Path {...pen} d="M 132 116 L 132 84 L 168 84 L 168 116" />
      <Path {...pen} d="M 138 84 L 138 74 L 162 74 L 162 84" />
      <Path {...pen} d="M 142 96 L 158 96 M 142 104 L 154 104" />
      <Path {...pen} d="M 24 112 C 26 98, 34 92, 40 90 C 38 100, 32 108, 24 112 Z" fill={colors.good} fillOpacity={0.25} stroke={colors.good} />
    </Svg>
  )
}

// The greeting's hand-drawn underline.
export function Underline() {
  const colors = useColors()
  return (
    <Svg width={240} height={14} viewBox="0 0 240 14">
      <Path d="M3 9 C 55 2, 104 13, 152 6 S 218 4, 237 8" fill="none" stroke={colors.signal} strokeWidth={5} strokeLinecap="round" />
    </Svg>
  )
}
