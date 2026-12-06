import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { business, isOpenNow } from '../business'
import {
  PICK_TIME,
  applyAnswer,
  nextId,
  phoneLooksValid,
  stepFor,
  summaryLines,
  summarySubject,
  summaryText,
  type Answers,
  type JobType,
  type StepId,
} from '../chat/flow'
import { prefersReducedMotion } from '../hooks'
import { sound } from '../sound'
import { ArrowUp, CheckIcon, CopyIcon, MailIcon, MessageIcon, PhoneIcon } from './Icons'
import Sheet from './Sheet'

type Msg = { from: 'us' | 'me'; text: string }
type Saved = { msgs: Msg[]; step: StepId; answers: Answers }

const STORE = 'mcc-quote'
const JOB_LABEL: Record<Exclude<JobType, 'other'>, string> = {
  post: 'Post-construction cleanup',
  commercial: 'Commercial cleaning',
  pressure: 'Pressure washing',
}

// Phones and tablets can open their texting app with the request filled in.
const canText = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
// The pause is the "someone's there" beat; shorter when the visitor asked for less motion.
const beat = () => (prefersReducedMotion() ? 300 : 650)

function load(): Saved | null {
  try {
    const raw = sessionStorage.getItem(STORE)
    return raw ? (JSON.parse(raw) as Saved) : null
  } catch {
    return null
  }
}

type Props = { open: boolean; onClose: () => void; presetJob: Exclude<JobType, 'other'> | null }

export default function Chat({ open, onClose, presetJob }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [step, setStep] = useState<StepId>('job')
  const [answers, setAnswers] = useState<Answers>({})
  const [typing, setTyping] = useState(false)
  const [ready, setReady] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const started = useRef(false)
  const busy = useRef(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const current = stepFor(step, answers)
  const finished = step === 'done' || step === 'call'

  const say = useCallback(async (lines: string[], instant = false) => {
    for (const text of lines) {
      if (!instant) {
        setTyping(true)
        await wait(beat())
        setTyping(false)
        sound.reply()
      }
      setMsgs((m) => [...m, { from: 'us', text }])
      instant = false
    }
  }, [])

  const begin = useCallback(
    async (job: Exclude<JobType, 'other'> | null) => {
      busy.current = true
      setReady(false)
      setMsgs([])
      let a: Answers = {}
      let id: StepId = 'job'
      if (job) {
        a = applyAnswer('job', JOB_LABEL[job], {})
        id = 'detail'
        setAnswers(a)
        setStep(id)
        const [first, ...rest] = stepFor(id, a).say
        await say([`${JOB_LABEL[job]}. ${first}`, ...rest], true)
      } else {
        setAnswers(a)
        setStep(id)
        await say(stepFor(id, a).say, true)
      }
      setReady(true)
      busy.current = false
    },
    [say],
  )

  // First open: resume a saved conversation, or start one. A service card can hand in the job type.
  useEffect(() => {
    if (!open) return
    const saved = load()
    const savedIsFresh = !saved || saved.msgs.length <= 1
    if (!started.current) {
      started.current = true
      if (saved && !(presetJob && savedIsFresh)) {
        setMsgs(saved.msgs)
        setStep(saved.step)
        setAnswers(saved.answers)
        setReady(true)
      } else {
        void begin(presetJob)
      }
      return
    }
    // Reopened from a service card before answering anything: restart on that job.
    if (presetJob && msgs.length <= 1 && answers.job !== presetJob && !busy.current) void begin(presetJob)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetJob])

  useEffect(() => {
    if (!started.current || !ready) return
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ msgs, step, answers } satisfies Saved))
    } catch {
      /* private mode: the chat still works, it just won't resume */
    }
  }, [msgs, step, answers, ready])

  useEffect(() => {
    const el = bodyRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [msgs, typing, ready, open])

  const answer = async (text: string, viaChip: boolean) => {
    const clean = text.trim()
    if (!clean || busy.current || finished) return
    busy.current = true
    if (viaChip) {
      setPicked(clean)
      await wait(140)
    }
    setReady(false)
    setPicked(null)
    setDraft('')
    setMsgs((m) => [...m, { from: 'me', text: clean }])

    if (step === 'phone' && !phoneLooksValid(clean)) {
      await say(['That number looks short. Full number with area code?'])
      setReady(true)
      busy.current = false
      return
    }

    const a = applyAnswer(step, clean, answers)
    const id = nextId(step, a, !canText)
    setAnswers(a)
    let lines = [...stepFor(id, a).say]
    // A laptop can't hand off to the Messages app the way a phone does.
    if (id === 'done' && !canText) lines = [`Not sent yet. Send it by email, or call ${business.phoneDisplay}, and we’ll confirm the time.`]
    if (id === 'call' && !isOpenNow()) {
      lines.push(`We’re closed right now. Hours are ${business.hoursLabel}. Text it and we’ll call you back.`)
    }
    await say(lines)
    setStep(id)
    setReady(true)
    busy.current = false
    if (id === 'done' || id === 'call') sound.shine()
    // Don't pop the phone keyboard for chip-only steps.
    if (stepFor(id, a).input && window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true })
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void answer(draft, false)
  }

  const restart = () => {
    try {
      sessionStorage.removeItem(STORE)
    } catch {
      /* ignore */
    }
    void begin(null)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(answers))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked: the text and call buttons still work */
    }
  }

  const smsHref = `${business.smsHref}?&body=${encodeURIComponent(summaryText(answers))}`
  const mailHref = `mailto:${business.email}?subject=${encodeURIComponent(summarySubject(answers))}&body=${encodeURIComponent(summaryText(answers))}`
  const placeholder = current.input?.placeholder ?? 'Or type it'

  return (
    <Sheet open={open} onClose={onClose} id="quote" title="Get a quote" sub="Takes about a minute" pinToKeyboard>
      <div className="sheet-body chat-body" ref={bodyRef}>
        <div className="chat-intro">
          <img src="/logo-mark.webp" alt="" width={44} height={44} />
          <p>
            {business.name}
            <span>
              {business.city} · {business.hoursLabel}
            </span>
          </p>
        </div>
        <div className="log" role="log" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`bubble ${m.from}`}>
              {m.text}
            </div>
          ))}
          {typing && (
            <div className="bubble us typing" aria-label="Typing">
              <i />
              <i />
              <i />
            </div>
          )}
          {finished && ready && (
            <div className="summary glass">
              <dl>
                {summaryLines(answers).map(([k, v], i) => (
                  <div key={k} className="row" style={{ ['--d' as string]: `${i * 50}ms` }}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 grid gap-2">
                {step === 'done' && canText ? (
                  <>
                    <a className="btn btn-red" href={smsHref} data-autofocus>
                      <MessageIcon /> Send by text
                    </a>
                    <a className="btn glass" href={mailHref}>
                      <MailIcon /> Send by email
                    </a>
                    <a className="btn glass tnum" href={business.phoneHref}>
                      <PhoneIcon /> Call {business.phoneDisplay}
                    </a>
                  </>
                ) : step === 'done' ? (
                  <>
                    <a className="btn btn-red" href={mailHref} data-autofocus>
                      <MailIcon /> Send by email
                    </a>
                    <a className="btn glass tnum" href={business.phoneHref}>
                      <PhoneIcon /> Call {business.phoneDisplay}
                    </a>
                  </>
                ) : (
                  <>
                    <a className="btn btn-red tnum" href={business.phoneHref} data-autofocus>
                      <PhoneIcon /> Call {business.phoneDisplay}
                    </a>
                    {canText && (
                      <a className="btn glass" href={smsHref}>
                        <MessageIcon /> Send by text
                      </a>
                    )}
                    <a className="btn glass" href={mailHref}>
                      <MailIcon /> Send by email
                    </a>
                  </>
                )}
                <button className="btn glass" onClick={copy}>
                  {copied ? <CheckIcon /> : <CopyIcon />} {copied ? 'Copied' : 'Copy details'}
                </button>
              </div>
            </div>
          )}
        </div>
        {ready && !finished && current.chips && (
          <div className="chips">
            {current.chips.map((c, i) => (
              <button
                key={c}
                className={`chip ${picked === c ? 'picked' : ''} ${c === PICK_TIME ? 'primary' : ''}`}
                style={{ ['--d' as string]: `${i * 40}ms` }}
                onClick={() => void answer(c, true)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {ready && finished && (
          <div className="chips">
            <button className="chip" onClick={restart}>
              Start over
            </button>
          </div>
        )}
      </div>
      {!finished && (
        <form className="composer" onSubmit={onSubmit}>
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            type={current.input?.type ?? 'text'}
            autoComplete={current.input?.autoComplete ?? 'off'}
            enterKeyHint="send"
                        data-autofocus={window.matchMedia('(pointer: fine)').matches ? '' : undefined}
          />
          <button className="send" type="submit" disabled={!draft.trim()} aria-label="Send">
            <ArrowUp size={20} />
          </button>
        </form>
      )}
    </Sheet>
  )
}
