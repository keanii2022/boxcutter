import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { business, statusLine } from './business'
import BeforeAfter from './components/BeforeAfter'
import Chat from './components/Chat'
import { CameraIcon, MoonIcon, PhoneIcon, SoundOffIcon, SoundOnIcon, SunIcon } from './components/Icons'
import LogoStage from './components/LogoStage'
import PhotoAsk from './components/PhotoAsk'
import Services from './components/Services'
import Welcome from './components/Welcome'
import Why from './components/Why'
import { beforeAfter, madeBy, photoSlots, promises, type Service } from './content'
import { prefersReducedMotion, useCurrentSection, useOnScreen, useReveal, useScrolled } from './hooks'
import { setSound, sound, useSound } from './sound'
import { toggleTheme, useTheme } from './theme'

type SheetState = { kind: 'chat'; job: Service['id'] | null } | null

const NAV = [
  { id: 'services', label: 'Services' },
  { id: 'contact', label: 'Contact' },
]
const NAV_IDS = NAV.map((n) => n.id)

export default function App() {
  const [sheet, setSheet] = useState<SheetState>(null)
  const [pairBroken, setPairBroken] = useState(false)
  const onPairFail = useCallback(() => setPairBroken(true), [])
  const scrolled = useScrolled()
  const current = useCurrentSection(NAV_IDS)
  const heroCta = useRef<HTMLDivElement>(null)
  const heroCtaOnScreen = useOnScreen(heroCta)
  const contactRef = useRef<HTMLElement>(null)
  const contactOnScreen = useOnScreen(contactRef, '-30% 0px')
  const status = useMemo(() => statusLine(), [])
  const theme = useTheme()
  // The switch only ever offers dark or not-dark; whether not-dark is the day or the dusk look is the sky's call.
  const otherTheme = theme === 'dark' ? 'light' : 'dark'
  const ThemeIcon = theme === 'dark' ? SunIcon : MoonIcon
  const soundOn = useSound()
  useReveal()

  // Sheets live in browser history so the phone's back button closes them.
  const openSheet = useCallback((next: NonNullable<SheetState>) => {
    if (history.state?.sheet) history.replaceState({ sheet: next }, '', '#quote')
    else history.pushState({ sheet: next }, '', '#quote')
    setSheet(next)
  }, [])
  const closeSheet = useCallback(() => {
    if (history.state?.sheet) history.back()
    else setSheet(null)
  }, [])

  useEffect(() => {
    const onPop = (e: PopStateEvent) => setSheet((e.state?.sheet as SheetState) ?? null)
    window.addEventListener('popstate', onPop)
    // A shared link to #quote opens the chat; closing it lands on the page.
    if (location.hash === '#quote') {
      history.replaceState(null, '', location.pathname)
      openSheet({ kind: 'chat', job: null })
    }
    return () => window.removeEventListener('popstate', onPop)
  }, [openSheet])

  useEffect(() => {
    document.body.classList.toggle('locked', !!sheet)
  }, [sheet])

  const jump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }

  const quote = (job: Service['id'] | null = null) => openSheet({ kind: 'chat', job })
  const showDock = !heroCtaOnScreen && !contactOnScreen && !sheet
  const pair = !pairBroken && beforeAfter.before && beforeAfter.after ? { before: beforeAfter.before, after: beforeAfter.after } : null
  const slots = pair ? photoSlots.filter((slot) => slot.kind !== 'pair') : photoSlots

  return (
    <>
      <a className="skip" href="#services" onClick={(e) => jump(e, 'services')}>
        Skip to services
      </a>

      <div inert={!!sheet}>
        <header className={`bar ${scrolled ? 'scrolled' : ''}`}>
          <div className="wrap bar-in">
            <a href="#top" onClick={(e) => jump(e, 'top')} className="flex min-w-0 items-center gap-2.5" aria-label={business.name}>
              <img src="/logo-mark.webp" alt="" width={36} height={36} className="h-9 w-9 flex-none object-contain" />
              <span className="bar-name truncate text-[17px] font-semibold tracking-tight">
                MCC SF
              </span>
            </a>
            <nav className="bar-links ml-auto hidden items-center gap-7 md:flex" aria-label="Sections">
              {NAV.map((n) => (
                <a key={n.id} href={`#${n.id}`} onClick={(e) => jump(e, n.id)} className={current === n.id ? 'current' : ''}>
                  {n.label}
                </a>
              ))}
              <a href={business.phoneHref} className="tnum font-semibold !text-[color:var(--ink)]">
                {business.phoneDisplay}
              </a>
            </nav>
            <a href={business.phoneHref} className="bar-phone tnum ml-auto md:hidden" aria-label={`Call ${business.phoneDisplay}`}>
              <PhoneIcon />
              {business.phoneDisplay}
            </a>
            <button className="btn btn-red pill hidden md:inline-flex" onClick={() => quote()}>
              Get a quote
            </button>
            <div className="bar-switches">
              <button className="icon-btn sound-btn" data-sound="none" onClick={() => setSound(!soundOn)} aria-pressed={soundOn} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}>
                {soundOn ? <SoundOnIcon size={20} /> : <SoundOffIcon size={20} />}
              </button>
              <button className="icon-btn theme-btn" onClick={toggleTheme} aria-label={`Switch to ${otherTheme} mode`}>
                <ThemeIcon size={19} />
              </button>
            </div>
          </div>
        </header>

        <main id="top">
          {/* ---------- hero ---------- */}
          <section className="wrap grid items-center gap-1 pb-4 pt-1 md:min-h-[min(74svh,680px)] md:grid-cols-12 md:gap-10 md:pb-4 md:pt-10">
            <div className="md:order-2 md:col-span-5">
              <div className="mx-auto w-[58vw] max-w-[250px] md:w-full md:max-w-[420px]">
                <LogoStage paused={!!sheet} />
              </div>
            </div>
            <div className="hero-copy grid gap-5 md:order-1 md:col-span-7 md:gap-7">
              <p className="eyebrow">
                {business.city} · {business.years} years
              </p>
              <h1 className="h1">
                Pressure washing
                <br />
                for your building.
              </h1>
              <p className="lede md:text-[19px]">
                Sidewalks, storefronts, garages and exteriors. Commercial cleaning and post-construction cleanup too.
              </p>
              <div ref={heroCta} className="mt-1 grid grid-cols-[1fr_auto] gap-3 md:flex">
                <button className="btn btn-red glint md:min-w-[190px]" onClick={() => quote()}>
                  Get a quote
                </button>
                <a className="btn glass tnum" href={business.phoneHref} aria-label={`Call ${business.phoneDisplay}`}>
                  <PhoneIcon />
                  <span className="md:hidden">Call</span>
                  <span className="hidden md:inline">{business.phoneDisplay}</span>
                </a>
              </div>
              <p className="promises">{promises.join(' · ')}</p>
              <div className="status">
                <span className="inline-flex items-center gap-2">
                  <i className="status-dot" style={{ background: status.open ? '#34c759' : 'var(--ink-3)' }} />
                  {status.text}
                </span>
                <a href={business.phoneHref} className="font-semibold underline decoration-[color:var(--line-strong)] underline-offset-4">
                  Emergency? Call.
                </a>
              </div>
            </div>
          </section>

          {/* ---------- services ---------- */}
          <section id="services" className="section" aria-labelledby="services-title">
            <div className="wrap">
              <div className="reveal mb-7 grid gap-3 md:mb-10">
                <p className="eyebrow">Services</p>
                <h2 id="services-title" className="h2">
                  What we clean.
                </h2>
              </div>
            </div>
            <Services onQuote={quote} />
          </section>

          {/* ---------- why Metropolitan ---------- */}
          <section className="section !pt-0" aria-label="Why Metropolitan">
            <div className="wrap">
              <Why />
            </div>
          </section>

          {/* ---------- start with a photo ---------- */}
          <section className="section !pt-0" aria-label="Send a photo">
            <div className="wrap">
              <PhotoAsk />
            </div>
          </section>

          {/* ---------- real photos go here ---------- */}
          <section className="section !pt-0" aria-labelledby="work-title">
            <div className="wrap">
              <div className="reveal mb-7 grid gap-3 md:mb-10">
                <p className="eyebrow">The work</p>
                <h2 id="work-title" className="h2">
                  Our crew, our jobs.
                </h2>
                <p className="lede">Real photos only. They’re on the way.</p>
              </div>
              {pair && (
                <div className="reveal mb-4 md:mb-6">
                  <BeforeAfter before={pair.before} after={pair.after} alt={beforeAfter.alt} caption={beforeAfter.caption} onFail={onPairFail} />
                </div>
              )}
              <div className="slots reveal">
                {slots.map((slot) => (
                  <div key={slot.label} className="slot" style={slot.src ? { borderStyle: 'solid' } : undefined}>
                    {slot.src && slot.kind === 'video' && <video src={slot.src} muted playsInline loop autoPlay preload="metadata" />}
                    {slot.src && slot.kind !== 'video' && <img src={slot.src} alt={slot.alt ?? ''} loading="lazy" />}
                    {!slot.src && (
                      <span className="slot-label">
                        <CameraIcon size={24} />
                        {slot.label}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ---------- contact ---------- */}
          <section id="contact" ref={contactRef} className="section !pt-0" aria-labelledby="contact-title">
            <div className="wrap">
              <div className="glass reveal grid gap-8 p-6 md:grid-cols-2 md:gap-12 md:p-10">
                <div className="grid content-start gap-5">
                  <p className="eyebrow">Contact</p>
                  <h2 id="contact-title" className="h2">
                    Call or get a quote.
                  </h2>
                  <a href={business.phoneHref} className="tnum text-[34px] font-bold leading-none tracking-tight md:text-[44px]">
                    {business.phoneDisplay}
                  </a>
                  <div className="grid gap-3 md:flex">
                    <button className="btn btn-red md:min-w-[190px]" onClick={() => quote()}>
                      Get a quote
                    </button>
                    <a className="btn glass" href={business.phoneHref}>
                      <PhoneIcon /> Call now
                    </a>
                  </div>
                </div>
                <div className="rows content-start text-[16px]">
                  <div>
                    <span className="muted">Email</span>
                    <a href={`mailto:${business.email}`} className="break-all">
                      {business.email}
                    </a>
                  </div>
                  <div>
                    <span className="muted">Hours</span>
                    <span className="text-right">
                      {business.hoursLabel}
                      <span className="muted block text-[14px]">Closed Sunday</span>
                    </span>
                  </div>
                  <div>
                    <span className="muted">Emergencies</span>
                    <a href={business.phoneHref} className="tnum">
                      Call {business.phoneDisplay}
                    </a>
                  </div>
                  <div>
                    <span className="muted">Based in</span>
                    <span>{business.city}, CA</span>
                  </div>
                  <div>
                    <span className="muted">Service area</span>
                    <span>{business.area}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="wrap flex flex-wrap items-center justify-between gap-x-6 pb-28 pt-2 text-[13px] text-[color:var(--ink-3)] md:pb-12">
          <span>
            © {new Date().getFullYear()} {business.name} · {business.city}, CA
          </span>
          <span className="flex gap-5">
            <button className="foot-link" data-sound="none" onClick={() => setSound(!soundOn)} aria-pressed={soundOn}>
              {soundOn ? <SoundOnIcon size={16} /> : <SoundOffIcon size={16} />} {soundOn ? 'Sound on' : 'Sound off'}
            </button>
            <button className="foot-link" onClick={toggleTheme}>
              <ThemeIcon size={16} /> {otherTheme === 'dark' ? 'Dark mode' : 'Light mode'}
            </button>
          </span>
          <a className="foot-credit" href={madeBy.href} target="_blank" rel="noopener">
            {madeBy.lead} <b>{madeBy.name}</b>
          </a>
        </footer>

        {/* Phones: call + quote stay in thumb reach once the hero buttons scroll away. */}
        <div className={`dock md:hidden ${showDock ? 'show' : ''}`} inert={!showDock}>
          <a className="btn glass" href={business.phoneHref} aria-label={`Call ${business.phoneDisplay}`}>
            <PhoneIcon /> Call
          </a>
          <button className="btn btn-red" onClick={() => quote()}>
            Get a quote
          </button>
        </div>
      </div>

      <Welcome />

      <Chat open={sheet?.kind === 'chat'} onClose={closeSheet} presetJob={sheet?.kind === 'chat' ? sheet.job : null} />
    </>
  )
}
