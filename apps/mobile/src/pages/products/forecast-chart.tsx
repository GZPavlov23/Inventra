import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg'

import { Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { currentLocale } from '@/i18n/language'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { addDays, formatMonthDay, formatQuantity, today } from '@/lib/format'
import type { ProductUnit } from '@/lib/products-api'
import { useColors } from '@/theme/theme-provider'

const HEIGHT = 180
const PAD = { top: 10, right: 6, bottom: 22, left: 32 }

// What sold each day, and what is expected from today on, on one line of days.
export function ForecastChart({ sold, ahead, unit }: { sold: number[]; ahead: number[]; unit: ProductUnit }) {
  const texts = useMobileTexts()
  const colors = useColors()
  const [width, setWidth] = useState(0)
  const count = sold.length + ahead.length
  const highest = Math.max(1, ...sold, ...ahead)
  const x = (index: number) => PAD.left + (index / Math.max(1, count - 1)) * Math.max(0, width - PAD.left - PAD.right)
  const y = (value: number) => HEIGHT - PAD.bottom - (value / highest) * (HEIGHT - PAD.top - PAD.bottom)
  const path = (points: [number, number][]) => points.map(([index, value], step) => `${step ? 'L' : 'M'}${x(index)} ${y(value)}`).join(' ')

  const past = sold.map((value, index): [number, number] => [index, value])
  // The forecast starts from the last real day, so the lines join up.
  const future = ahead.map((value, index): [number, number] => [sold.length + index, value])
  if (past.length > 0 && future.length > 0) future.unshift(past[past.length - 1])
  const labels = [0, sold.length, count - 1].filter((index, position, list) => index >= 0 && index < count && list.indexOf(index) === position)
  const dayAt = (index: number) => addDays(today(), index - sold.length)
  const number = new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 })
  const sum = (values: number[]) => formatQuantity(Math.round(values.reduce((total, value) => total + value, 0) * 10) / 10, unit)

  return (
    <Col gap={10}>
      <Row wrap gap={14}>
        <Key color={colors.chart1} text={texts.product.sold} />
        {ahead.length > 0 && <Key color={colors.chart2} text={texts.product.expected} />}
      </Row>
      <View style={{ height: HEIGHT, marginHorizontal: -8 }} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        accessible accessibilityRole="image"
        accessibilityLabel={`${texts.product.sold}: ${sum(sold)}. ${ahead.length > 0 ? `${texts.product.expected}: ${sum(ahead)}.` : ''}`}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {[0, highest / 2, highest].map((value) => (
              <Line key={value} x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)} stroke={colors.border} />
            ))}
            {[0, highest].map((value) => (
              <SvgText key={value} x={PAD.left - 6} y={y(value) + 4} textAnchor="end" fontFamily="Nunito-400" fontSize={11} fill={colors.mutedForeground}>
                {number.format(value)}
              </SvgText>
            ))}
            {labels.map((index) => (
              <SvgText key={index} x={x(index)} y={HEIGHT - 5} textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
                fontFamily="Nunito-400" fontSize={11} fill={colors.mutedForeground}>
                {formatMonthDay(dayAt(index))}
              </SvgText>
            ))}
            {ahead.length > 0 && (
              <Line x1={x(sold.length)} x2={x(sold.length)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke={colors.mutedForeground} strokeDasharray="3 4" />
            )}
            <Path d={path(past)} fill="none" stroke={colors.chart1} strokeWidth={2} strokeLinejoin="round" />
            <Path d={path(future)} fill="none" stroke={colors.chart2} strokeWidth={2.4} strokeLinejoin="round" />
          </Svg>
        )}
      </View>
    </Col>
  )
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: color }} />
      <T size="xs" color="mutedForeground">{text}</T>
    </Row>
  )
}
