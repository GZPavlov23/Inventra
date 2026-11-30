import { Image } from 'react-native'

import logoMark from '@/assets/logo-mark.png'
import { Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { APP_NAME } from '@/config/app'

export function Brand() {
  return (
    <Row gap={10}>
      <Image source={logoMark} style={{ width: 32, height: 32 }} accessible={false} />
      <T size="xl" weight="bold" font="heading">{APP_NAME}</T>
    </Row>
  )
}
