import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText, type TextProps as SvgTextProps } from 'react-native-svg'

import { Button } from '@/components/ui/button'
import { Col, Divided, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { formatDay, formatMoney, formatMonthDay } from '@/lib/format'
import type { DailySales } from '@/lib/sales-api'
import { chartNotes } from '@/pages/dashboard/chart-notes'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const HEIGHT = 256
const PAD = { top: 26, right: 10, bottom: 24, left: 50 }
const SERIES = [{ key: 'revenue', color: 'chart1' }, { key: 'profit', color: 'chart2' }] as const

type ChartRow = { index: number; day: string; revenue: number; profit: number }

// Round numbers for the axis: 0, 50, 100… up to just past the highest value.
function axisTicks(highest: number): number[] {
  if (highest <= 0) return [0, 1]
  const rough = highest / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? rough
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step)
}

// A handwritten note with a halo in the card's colour, so it stays readable where it crosses a line.
function Hand({ halo, children, ...props }: SvgTextProps & { halo: string; children: string }) {
  const font = { fontFamily: 'Caveat-600', fontSize: 19 }
  return (
    <G>
      <SvgText {...props} {...font} fill={halo} stroke={halo} strokeWidth={5} strokeLinejoin="round">{children}</SvgText>
      <SvgText {...props} {...font}>{children}</SvgText>
    </G>
  )
}

export function SalesChart({ days, currency }: { days: DailySales[]; currency: string }) {
  const t = useT()
  const colors = useColors()
  const [width, setWidth] = useState(0)
  const [touched, setTouched] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)

  const rows: ChartRow[] = days.map(({ day, revenue, profit }, index) => ({
    index, day, revenue: Number(revenue), profit: Number(profit),
  }))
  const last = rows.length - 1
  const notes = chartNotes(rows)
  const wholeMoney = new Intl.NumberFormat(currentLocale(), { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 })

  const ticks = axisTicks(Math.max(...rows.map((row) => row.revenue)))
  const lowest = Math.min(0, ...rows.map((row) => row.profit))
  const top = ticks[ticks.length - 1]
  const innerWidth = Math.max(0, width - PAD.left - PAD.right)
  const innerHeight = HEIGHT - PAD.top - PAD.bottom
  const x = (index: number) => PAD.left + (last > 0 ? (index / last) * innerWidth : innerWidth / 2)
  const y = (value: number) => PAD.top + innerHeight - ((value - lowest) / (top - lowest)) * innerHeight
  const indexOf = (day: string) => rows.findIndex((row) => row.day === day)
  // Straight lines, because a curve would draw values between days that never existed.
  const path = (key: 'revenue' | 'profit', from: number, to: number) =>
    rows.slice(from, to + 1).map((row, index) => `${index ? 'L' : 'M'}${x(row.index)} ${y(row[key])}`).join(' ')

  const best = notes.best && { ...notes.best, index: indexOf(notes.best.day) }
  const bestOnRight = best !== null && best.index > rows.length / 2
  const quiet = notes.quiet && { days: notes.quiet.days, start: x(indexOf(notes.quiet.from)), end: x(indexOf(notes.quiet.to)) }
  const labelEvery = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(innerWidth / 75))))

  const touch = (position: number) => {
    const index = Math.round(((position - PAD.left) / Math.max(1, innerWidth)) * last)
    setTouched(Math.max(0, Math.min(last, index)))
  }
  const shown = touched === null ? null : rows[touched]

  return (
    <Col gap={12}>
      <Row wrap gap={14} aria-label={t.chart.legend}>
        {SERIES.map(({ key, color }) => (
          <Row key={key} gap={6}>
            <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: colors[color] }} />
            <T size="xs" color="mutedForeground">{t.chart[key]}</T>
          </Row>
        ))}
        <T size="xs" color="mutedForeground">{t.chart.dashed}</T>
      </Row>

      <View
        style={{ height: HEIGHT, marginHorizontal: -8 }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={[
          t.chart.label,
          notes.best && t.chart.bestDayWords(formatMoney(notes.best.revenue, currency), formatDay(notes.best.day)),
          notes.quiet && t.chart.quietWords(notes.quiet.days, formatDay(notes.quiet.from), formatDay(notes.quiet.to)),
        ].filter(Boolean).join(' ')}
        // A finger on the chart reads out that day; scrolling the page away still works.
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent }) => touch(nativeEvent.locationX)}
        onResponderMove={({ nativeEvent }) => touch(nativeEvent.locationX)}
        onResponderRelease={() => setTouched(null)}
        onResponderTerminate={() => setTouched(null)}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT} style={{ pointerEvents: 'none' }}>
            {ticks.map((tick) => (
              <G key={tick}>
                <Line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={colors.border} strokeWidth={1} />
                <SvgText x={PAD.left - 7} y={y(tick) + 4} textAnchor="end" fontFamily="Nunito-400" fontSize={12} fill={colors.mutedForeground}>
                  {wholeMoney.format(tick)}
                </SvgText>
              </G>
            ))}
            {rows.filter((row) => row.index % labelEvery === 0).map((row) => (
              <SvgText key={row.day} x={x(row.index)} y={HEIGHT - 6}
                textAnchor={row.index === 0 ? 'start' : row.index === last ? 'end' : 'middle'}
                fontFamily="Nunito-400" fontSize={12} fill={colors.mutedForeground}>
                {formatMonthDay(row.day)}
              </SvgText>
            ))}

            {quiet && (
              <Rect x={quiet.start} y={PAD.top} width={Math.max(1, quiet.end - quiet.start)} height={innerHeight} rx={10}
                fill={colors.signal} fillOpacity={0.12} />
            )}

            {SERIES.map(({ key, color }) => (
              <G key={key}>
                <Path d={path(key, 0, Math.max(0, last - 1))} fill="none" stroke={colors[color]} strokeWidth={2} strokeLinejoin="round" />
                {/* Today isn't over, so its low number must not look like a collapse. */}
                {last > 0 && <Path d={path(key, last - 1, last)} fill="none" stroke={colors[color]} strokeWidth={2} strokeDasharray="4 4" />}
              </G>
            ))}

            {quiet && (
              <Hand halo={colors.card} fill={colors.warningForeground} textAnchor="middle" y={PAD.top + Math.min(56, innerHeight / 3)}
                x={Math.max(PAD.left + 48, Math.min(width - PAD.right - 48, (quiet.start + quiet.end) / 2))}>
                {t.chart.quiet(quiet.days)}
              </Hand>
            )}
            {best && (
              <G>
                <Circle cx={x(best.index)} cy={y(best.revenue)} r={13} fill="none" stroke={colors.destructive} strokeWidth={2.5}
                  strokeDasharray="62 20" strokeLinecap="round" />
                <Hand halo={colors.card} fill={colors.destructive} textAnchor={bestOnRight ? 'end' : 'start'}
                  x={x(best.index) + (bestOnRight ? -20 : 20)} y={y(best.revenue) + 6}>
                  {t.chart.bestDay(formatMoney(best.revenue, currency), formatMonthDay(best.day))}
                </Hand>
              </G>
            )}
            {rows[last] && (
              <Hand halo={colors.card} fill={colors.foreground} textAnchor="end" x={x(last) - 12} y={y(rows[last].revenue) - 18}>
                {t.chart.todaySoFar}
              </Hand>
            )}

            {shown && (
              <G>
                <Line x1={x(shown.index)} x2={x(shown.index)} y1={PAD.top} y2={PAD.top + innerHeight} stroke={colors.mutedForeground} strokeWidth={1} />
                {SERIES.map(({ key, color }) => (
                  <Circle key={key} cx={x(shown.index)} cy={y(shown[key])} r={4} fill={colors[color]} stroke={colors.card} strokeWidth={2} />
                ))}
              </G>
            )}
          </Svg>
        )}
        {shown && (
          <View style={{
            position: 'absolute', top: 0, ...(shown.index > last / 2 ? { left: PAD.left } : { right: PAD.right }),
            backgroundColor: colors.popover, borderWidth: 1, borderColor: alpha(colors.foreground, 0.1), borderRadius: RADIUS.lg,
            paddingHorizontal: 12, paddingVertical: 8, boxShadow: '0px 4px 12px rgba(45, 42, 38, 0.12)', pointerEvents: 'none',
          }}>
            <T size="xs" color="mutedForeground" style={{ marginBottom: 4 }}>{formatDay(shown.day)}</T>
            {SERIES.map(({ key, color }) => (
              <Row key={key} gap={8}>
                <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: colors[color] }} />
                <T size="xs" weight="medium" figures>{formatMoney(shown[key], currency)}</T>
                <T size="xs" color="mutedForeground">{t.chart[key]}</T>
              </Row>
            ))}
          </View>
        )}
      </View>

      <Row>
        <Button variant="ghost" size="sm" onPress={() => setShowTable(!showTable)}>{showTable ? t.chart.hideTable : t.chart.showTable}</Button>
      </Row>

      {showTable && (
        <View>
          <TableLine heading cells={[t.chart.day, t.chart.sales, t.chart.revenue, t.chart.profit]} />
          <Divided label={t.chart.tableCaption}>
            {[...days].reverse().map(({ day, sales, revenue, profit }) => (
              <TableLine key={day} cells={[formatMonthDay(day), String(sales), formatMoney(revenue, currency), formatMoney(profit, currency)]} />
            ))}
          </Divided>
        </View>
      )}
    </Col>
  )
}

function TableLine({ cells, heading }: { cells: string[]; heading?: boolean }) {
  return (
    <Row gap={8} style={{ paddingVertical: 8 }}>
      {cells.map((cell, index) => (
        <T key={index} size={heading ? 'xs' : 'sm'} weight={heading ? 'bold' : 'normal'} color={heading ? 'mutedForeground' : 'foreground'}
          figures align={index === 0 ? 'left' : 'right'} numberOfLines={1} style={{ flex: index === 1 ? 0.9 : 1.2 }}>
          {cell}
        </T>
      ))}
    </Row>
  )
}
