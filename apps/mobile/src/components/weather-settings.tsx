import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Card, Col, Divided, Row } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { Alert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useLanguage } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { findPlaces } from '@/lib/open-meteo'
import { useWeather } from '@/weather/weather-provider'

// Which town's weather to show. Off until one is chosen.
export function WeatherSettings() {
  const texts = useMobileTexts()
  const { language } = useLanguage()
  const { place, setPlace } = useWeather()
  const [name, setName] = useState('')
  const search = useMutation({ mutationFn: () => findPlaces(name.trim(), language) })
  const find = () => {
    if (name.trim()) search.mutate()
  }

  return (
    <Card title={texts.weather.title} description={texts.weather.text}>
      <Col gap={12}>
        {place && (
          <Row between>
            <T size="base" weight="bold" style={{ flex: 1 }}>{place.name}</T>
            <Button size="sm" variant="outline" onPress={() => setPlace(null)}>{texts.weather.off}</Button>
          </Row>
        )}
        <Row gap={8}>
          <Input style={{ flex: 1 }} accessibilityLabel={texts.weather.town} placeholder={texts.weather.town} autoCorrect={false}
            value={name} onChangeText={setName} returnKeyType="search" onSubmitEditing={find} />
          <Button variant="secondary" loading={search.isPending} disabled={name.trim() === ''} onPress={find}>{texts.weather.find}</Button>
        </Row>
        {search.isError && <Alert destructive>{texts.weather.failed}</Alert>}
        {search.data?.length === 0 && <T color="mutedForeground">{texts.weather.none}</T>}
        {search.data && search.data.length > 0 && (
          <Divided>
            {search.data.map((found) => (
              <LinkRow key={`${found.latitude},${found.longitude}`} title={found.name} subtitle={found.country} onPress={() => {
                setPlace({ name: found.name, latitude: found.latitude, longitude: found.longitude })
                setName('')
                search.reset()
              }} />
            ))}
          </Divided>
        )}
      </Col>
    </Card>
  )
}
