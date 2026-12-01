import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowUp, MessageCircle, RotateCcw, X } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import logoMark from '@/assets/logo-mark.png'
import { useCan } from '@/auth/use-auth'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { bg } from '@/i18n/bg'
import { en, type Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { type AssistantSource, assistantApi, type ChatTurn } from '@/lib/assistant-api'

// The same limits as the server: longer questions and conversations are refused there.
const MAX_QUESTION = 2000
const MAX_TURNS = 20

type Page = Exclude<keyof Messages['nav'], 'main'>

const PAGE_PATHS: Record<Page, string> = {
  dashboard: '/',
  products: '/products',
  inventory: '/inventory',
  deliveries: '/deliveries',
  suppliers: '/suppliers',
  sales: '/sales',
  orders: '/orders',
  forecast: '/forecast',
  month: '/month',
  settings: '/settings',
}

type Message = ChatTurn & { sources?: AssistantSource[] }

// The last turns that still start with a question, as the server wants them.
function recent(messages: ChatTurn[]): ChatTurn[] {
  const last = messages.slice(-MAX_TURNS)
  return last[0]?.role === 'assistant' ? last.slice(1) : last
}

// The assistant writes page names as [[Inventory]]: here they become links. A name in the other
// language counts too, in case the model slips.
function pageNamed(name: string): Page | undefined {
  const wanted = name.trim().toLowerCase()
  return (Object.keys(PAGE_PATHS) as Page[]).find((page) =>
    [en, bg].some((messages) => messages.nav[page].toLowerCase() === wanted),
  )
}

// Every page an answer points to: the reports it used, then the pages it names, each once.
function pagesOf(message: Message): Page[] {
  const named = [...message.text.matchAll(/\[\[([^\]]+)\]\]/g)]
    .map((match) => pageNamed(match[1]))
    .filter((page): page is Page => page !== undefined)
  return [...new Set<Page>([...(message.sources ?? []), ...named])]
}

// **bold** and [[Page]] inside a line, drawn as React elements: the model's text never becomes
// HTML, so it can't add anything to the page but words and our own links.
function inline(line: string, t: Messages, onNavigate: () => void): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index} className="font-bold">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('[[') && part.endsWith(']]')) {
      const name = part.slice(2, -2)
      const page = pageNamed(name)
      return page ? (
        <Link key={index} to={PAGE_PATHS[page]} onClick={onNavigate} className="font-bold underline underline-offset-2">
          {t.nav[page]}
        </Link>
      ) : name
    }
    return part
  })
}

// Paragraphs and "- " lists, the only formatting the assistant is asked to use.
function Formatted({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const t = useT()
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (list.length === 0) return
    blocks.push(
      <ul key={blocks.length} className="flex list-disc flex-col gap-1 pl-5">
        {list.map((item, index) => <li key={index}>{inline(item, t, onNavigate)}</li>)}
      </ul>,
    )
    list = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (/^[-•*]\s+/.test(line)) {
      list.push(line.replace(/^[-•*]\s+/, ''))
      continue
    }
    flush()
    if (line) blocks.push(<p key={blocks.length}>{inline(line, t, onNavigate)}</p>)
  }
  flush()
  return <div className="flex flex-col gap-2">{blocks}</div>
}

// "Ask Inventra": a round button in the bottom right corner opens a small chat window above it.
// The page stays in view and usable next to it. Shown only when the server has it set up.
export function Assistant() {
  const t = useT()
  const can = useCan()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const bottom = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  const status = useQuery({ queryKey: ['assistant', 'status'], queryFn: assistantApi.status, staleTime: Infinity })

  const ask = useMutation({
    mutationFn: (conversation: ChatTurn[]) => assistantApi.ask(recent(conversation)),
    onSuccess: (answer) =>
      setMessages((current) => [...current, { role: 'assistant', text: answer.answer, sources: answer.sources }]),
  })

  // The newest message stays in view as the conversation grows.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [messages, ask.isPending, ask.isError, open])

  // Opening puts the cursor in the box; Escape closes and gives the focus back to the button.
  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        opener.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  if (!status.data?.available) return null

  const send = (question: string) => {
    const text = question.trim().slice(0, MAX_QUESTION)
    if (!text || ask.isPending) return
    const conversation: Message[] = [...messages, { role: 'user', text }]
    setMessages(conversation)
    setDraft('')
    ask.mutate(conversation.map(({ role, text }) => ({ role, text })))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    send(draft)
  }

  // Enter sends, Shift+Enter starts a new line, as in most chat apps.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send(draft)
    }
  }

  // The question that failed is still the last message: asking again resends the same turns.
  const retry = () => ask.mutate(messages.map(({ role, text }) => ({ role, text })))

  const startOver = () => {
    ask.reset()
    setMessages([])
    input.current?.focus()
  }

  // On a phone the window covers the screen, so following a link closes it; on a computer the
  // page changes next to it and the conversation stays open.
  const onNavigate = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setOpen(false)
  }

  const suggestions = can('see_finances') ? t.assistant.ownerSuggestions : t.assistant.staffSuggestions

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby="assistant-title"
          data-state="open"
          className="fixed inset-x-3 top-20 bottom-24 z-40 flex origin-bottom-right flex-col overflow-hidden rounded-3xl border border-border/70 bg-background shadow-[0_24px_60px_rgb(45_42_38/0.28)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:slide-in-from-bottom-4 sm:inset-x-auto sm:top-auto sm:right-6 sm:bottom-24 sm:h-[min(36rem,calc(100svh-8rem))] sm:w-[24rem]"
        >
          <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
            <div className="min-w-0">
              <h2 id="assistant-title" className="flex items-center gap-2 font-heading text-base font-bold">
                <img src={logoMark} alt="" className="size-5 rounded-md" />
                {t.assistant.title}
              </h2>
              <p className="text-xs text-muted-foreground">{t.assistant.description}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {messages.length > 0 && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={t.assistant.newChat} title={t.assistant.newChat} onClick={startOver}>
                  <RotateCcw />
                </Button>
              )}
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t.common.close} onClick={() => setOpen(false)}>
                <X />
              </Button>
            </div>
          </header>

          <div className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4" aria-live="polite" aria-label={t.assistant.conversation}>
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">{t.assistant.intro}</p>
                <p className="text-xs font-bold text-muted-foreground">{t.assistant.tryAsking}</p>
                <div className="flex flex-col items-start gap-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => send(suggestion)}
                      className="cursor-pointer rounded-2xl bg-secondary px-3 py-2 text-left text-sm transition-colors hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_8%)]"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => {
                if (message.role === 'user') {
                  return (
                    <div key={index} className="flex justify-end">
                      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                        <span className="sr-only">{t.assistant.you}: </span>
                        {message.text}
                      </p>
                    </div>
                  )
                }
                const pages = pagesOf(message)
                return (
                  <div key={index} className="flex max-w-[92%] flex-col gap-2">
                    <div className="rounded-2xl rounded-bl-md bg-card px-3.5 py-2.5 text-sm leading-relaxed shadow-soft">
                      <Formatted text={message.text} onNavigate={onNavigate} />
                    </div>
                    {pages.length > 0 && (
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {t.assistant.seeIn}:
                        {pages.map((page) => (
                          <Link
                            key={page}
                            to={PAGE_PATHS[page]}
                            onClick={onNavigate}
                            className="rounded-full bg-secondary px-2 py-0.5 font-bold text-foreground hover:underline"
                          >
                            {t.nav[page]}
                          </Link>
                        ))}
                      </p>
                    )}
                  </div>
                )
              })
            )}

            {ask.isPending && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <span className="flex gap-1" aria-hidden>
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
                </span>
                {t.assistant.thinking}
              </p>
            )}

            {ask.isError && (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  {toApiError(ask.error).message}
                  <Button size="sm" variant="outline" onClick={retry}>{t.assistant.retry}</Button>
                </AlertDescription>
              </Alert>
            )}
            <div ref={bottom} />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-1.5 border-t p-3">
            <div className="flex items-end gap-2">
              <Textarea
                ref={input}
                rows={1}
                maxLength={MAX_QUESTION}
                aria-label={t.assistant.placeholder}
                placeholder={t.assistant.placeholder}
                className="max-h-32 min-h-10 resize-none"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
              />
              <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label={t.assistant.send} disabled={!draft.trim() || ask.isPending}>
                <ArrowUp />
              </Button>
            </div>
            <p className="px-1 text-[0.6875rem] leading-snug text-muted-foreground">{t.assistant.disclaimer}</p>
          </form>
        </section>
      )}

      <button
        ref={opener}
        type="button"
        aria-label={t.assistant.openLabel}
        aria-expanded={open}
        title={t.assistant.title}
        onClick={() => setOpen(!open)}
        className="fixed right-4 bottom-5 z-40 size-14 cursor-pointer rounded-[1.125rem] shadow-[0_12px_28px_rgb(20_60_45/0.35)] transition-transform outline-offset-4 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-ring sm:right-6"
      >
        {/* Our own logo, like an app icon, with a mustard chat bubble for the assistant. */}
        <img src={logoMark} alt="" className="size-full rounded-[1.125rem]" />
        {open ? (
          <span aria-hidden className="absolute inset-0 flex items-center justify-center rounded-[1.125rem] bg-[#0b2a22]/80 text-white">
            <X className="size-6" />
          </span>
        ) : (
          <span aria-hidden className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-signal text-[#2b2622] ring-2 ring-background">
            <MessageCircle className="size-3.5" strokeWidth={2.6} />
          </span>
        )}
      </button>
    </>
  )
}
