import { createContext, Fragment, type ReactNode, useContext, useLayoutEffect, useMemo, useState } from 'react'
import { View } from 'react-native'

// Windows, menus and panels are drawn here, above the page and the floating button. Plain views
// instead of the system's Modal, because iOS can't open one Modal while another one closes, and
// "details, then receive" does exactly that.
type Host = { set: (key: number, node: ReactNode) => void; remove: (key: number) => void }

const HostContext = createContext<Host | null>(null)
let nextKey = 1

export function PortalHost({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<{ key: number; node: ReactNode }[]>([])
  const host = useMemo<Host>(() => ({
    set: (key, node) => setEntries((current) =>
      current.some((entry) => entry.key === key)
        ? current.map((entry) => (entry.key === key ? { key, node } : entry))
        : [...current, { key, node }]),
    remove: (key) => setEntries((current) => current.filter((entry) => entry.key !== key)),
  }), [])

  return (
    <HostContext value={host}>
      <View style={{ flex: 1 }}>
        {children}
        {entries.map(({ key, node }) => <Fragment key={key}>{node}</Fragment>)}
      </View>
    </HostContext>
  )
}

export function Portal({ children }: { children: ReactNode }) {
  const host = useContext(HostContext)
  if (host === null) throw new Error('Portal must be used inside <PortalHost>')
  const [key] = useState(() => nextKey++)
  // The host keeps the order things were opened in, so a menu lies above its window.
  useLayoutEffect(() => host.set(key, children), [host, key, children])
  useLayoutEffect(() => () => host.remove(key), [host, key])
  return null
}
