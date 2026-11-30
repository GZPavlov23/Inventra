import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, type LucideIcon, Snowflake, Sun, ThermometerSun } from 'lucide-react-native'
import { View } from 'react-native'

import { Col, Panel, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { Toggle } from '@/components/ui/toggle'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { formatShortWeekday } from '@/lib/format'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'
import { useWeather } from '@/weather/weather-provider'

// The weather services' shared codes (WMO).
function iconOf(code: number): LucideIcon {
  if (code === 0) return Sun
  if (code <= 2) return CloudSun
  if (code === 3) return Cloud
  if (code <= 48) return CloudFog
  if (code <= 67 || (code >= 80 && code <= 82)) return CloudRain
  if (code <= 77 || code === 85 || code === 86) return Snowflake
  return CloudLightning
}

export const signed = (percent: number) => `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`

// The coming days, and what they may do to sales. Not there at all without a town or a connection.
export function WeatherCard() {
  const texts = useMobileTexts()
  const colors = useColors()
  const { place, days, impact, applied, setApplied } = useWeather()
  if (!place || !days || !impact) return null
  const Icon = { heat: ThermometerSun, cold: Snowflake, rain: CloudRain, calm: CloudSun }[impact.kind]

  return (
    <Panel style={{ padding: 18, gap: 14 }}>
      <Row gap={12} align="flex-start">
        <Icon size={24} color={impact.kind === 'heat' ? colors.warningForeground : colors.mutedForeground} />
        <Col style={{ flex: 1 }}>
          <T size="base" weight="bold">{texts.weather.titles[impact.kind](impact.measure)}</T>
          <T color="mutedForeground">{texts.weather.details[impact.kind](impact.days)}</T>
        </Col>
      </Row>
      <Row between gap={4}>
        {days.map(({ day, max, code }) => {
          const DayIcon = iconOf(code)
          return (
            <Col key={day} gap={4} style={{ flex: 1, alignItems: 'center' }}>
              <T size="xs" color="mutedForeground">{formatShortWeekday(day)}</T>
              <DayIcon size={18} color={colors.foreground} />
              <T weight="bold" figures>{Math.round(max)}°</T>
            </Col>
          )
        })}
      </Row>
      {impact.percent !== 0 && (
        <View style={{ borderRadius: RADIUS.lg, backgroundColor: colors.background, padding: 12 }}>
          <Row between>
            <Col style={{ flex: 1 }}>
              <T weight="bold">{texts.weather.adjust(signed(impact.percent))}</T>
              <T size="xs" color="mutedForeground">{texts.weather.onlyHere}</T>
            </Col>
            <Toggle value={applied} onChange={setApplied} label={texts.weather.adjust(signed(impact.percent))} />
          </Row>
        </View>
      )}
      <T size="xs" color="mutedForeground">{place.name} · Open-Meteo</T>
    </Panel>
  )
}
