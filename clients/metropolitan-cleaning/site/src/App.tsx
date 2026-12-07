import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { business, statusLine } from './business'
import Chat from './components/Chat'
import { ArrowRight, CameraIcon, MoonIcon, PhoneIcon, SunIcon } from './components/Icons'
import LogoStage from './components/LogoStage'
import ServiceSheet from './components/ServiceSheet'
import { photoSlots, promises, services, type Service } from './content'
import { prefersReducedMotion, useCurrentSection, useOnScreen, useReveal, useScrolled } from './hooks'
import { withMorph } from './morph'
import { setSound, sound, useSound } from './sound'
import { setTheme, themedArt, useTheme } from './theme'

type SheetState = { kind: 'service'; slug: string } | { kind: 'chat'; job: Service['id'] | null } | null

const NAV = [
  { id: 'services', label: 'Services' },
  { id: 'contact', label: 'Contact' },
]
const NAV_IDS = NAV.map((n) => n.id)

export default function App() {
  const [sheet, setSheet] = useState<SheetState>(null)
  const scrolled = useScrolled()
  const current = useCurrentSection(NAV_IDS)
  const heroCta = useRef<HTMLDivElement>(null)
  const heroCtaOnScreen = useOnScreen(heroCta)
  const contactRef = useRef<HTMLElement>(null)
  const contactOnScreen = useOnScreen(contactRef, '-30% 0px')
  const status = useMemo(() => statusLine(), [])
  const theme = useTheme()
  const otherTheme = theme === 'light' ? 'dark' : 'light'
  const ThemeIcon = theme === 'light' ? MoonIcon : SunIcon
  const soundOn = useSound()
  useReveal()

  // A service card opens up into its sheet: the card's art carries the shared name while the sheet
  // is closed, the sheet's art carries it while open, and the browser grows one into the other.
  const [morphSlug, setMorphSlug] = useState<string | null>(null)
  const sheetNow = useRef<SheetState>(null)
  const plainClose = useRef(false)
  const showSheet = useCallback((next: SheetState, plain = false) => {
    const cur = sheetNow.current
    sheetNow.current = next
    const opens = !cur && next?.kind === 'service'
    const closes = cur?.kind === 'service' && !next
    if (plain || !(opens || closes)) return setSheet(next)
    // The tapped card has to carry the name before the browser takes its "before" picture.
    if (opens) flushSync(() => setMorphSlug(next.slug))
    withMorph(() => setSheet(next), closes)
  }, [])

  // Sheets live in browser history so the phone's back button closes them.
  const openSheet = useCallback(
    (next: NonNullable<SheetState>) => {
      const hash = next.kind === 'chat' ? '#quote' : `#${next.slug}`
      if (history.state?.sheet) history.replaceState({ sheet: next }, '', hash)
      else history.pushState({ sheet: next }, '', hash)
      showSheet(next)
      sound.wipe()
    },
    [showSheet],
  )
  // plain: a swipe-down already moved the sheet by hand, so it just slides away.
  const closeSheet = useCallback(
    (plain = false) => {
      if (history.state?.sheet) {
        plainClose.current = plain
        history.back()
      } else showSheet(null, plain)
    },
    [showSheet],
  )

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const plain = plainClose.current
      plainClose.current = false
      showSheet((e.state?.sheet as SheetState) ?? null, plain)
    }
    window.addEventListener('popstate', onPop)
    // A shared link to #quote opens the chat; closing it lands on the page.
    if (location.hash === '#quote') {
      history.replaceState(null, '', location.pathname)
      openSheet({ kind: 'chat', job: null })
    }
    return () => window.removeEventListener('popstate', onPop)
  }, [openSheet, showSheet])

  useEffect(() => {
    document.body.classList.toggle('locked', !!sheet)
  }, [sheet])

  const jump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }

  const quote = (job: Service['id'] | null = null) => openSheet({ kind: 'chat', job })
  const activeService = sheet?.kind === 'service' ? (services.find((s) => s.slug === sheet.slug) ?? null) : null
  const showDock = !heroCtaOnScreen && !contactOnScreen && !sheet

  return (
    <>
      <a className="skip" href="#services" onClick={(e) => jump(e, 'services')}>
        Skip to services
      </a>

      <div inert={!!sheet}>
        <header className={`bar ${scrolled ? 'scrolled' : ''}`}>
          <div className="wrap bar-in">
            <a href="#top" onClick={(e) => jump(e, 'top')} className="flex min-w-0 items-center gap-2.5" aria-label={business.name}>
              <img src="/logo-mark.webp" alt="" width={32} height={32} className="h-8 w-8 flex-none object-contain" />
              <span className="truncate text-[17px] font-semibold tracking-tight">
                Metropolitan<span className="hidden text-[color:var(--ink-2)] lg:inline"> Commercial Cleaning</span>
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
              <PhoneIcon size={17} />
              {business.phoneDisplay}
            </a>
            <button className="btn btn-red pill hidden md:inline-flex" onClick={() => quote()}>
              Get a quote
            </button>
            <button className="icon-btn theme-btn" data-sound="spray" onClick={() => setTheme(otherTheme)} aria-label={`Switch to ${otherTheme} mode`}>
              <ThemeIcon size={19} />
            </button>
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
                {!status.open && <span className="muted">Text a quote request any time.</span>}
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
            <div className="cards">
              {services.map((s, i) => (
                <button
                  key={s.id}
                  className="card glass reveal"
                  style={{ ['--d' as string]: `${i * 60}ms` }}
                  onClick={() => openSheet({ kind: 'service', slug: s.slug })}
                  aria-haspopup="dialog"
                >
                  <span className="card-art" style={!sheet && morphSlug === s.slug ? { viewTransitionName: 'service-art' } : undefined}>
                    <img
                      src={themedArt(s.art, theme)}
                      alt=""
                      loading="lazy"
                      width={640}
                      height={400}
                      onError={(e) => (e.currentTarget.parentElement!.style.display = 'none')}
                    />
                  </span>
                  <span className="card-body">
                    {s.tag && <span className="tag">{s.tag}</span>}
                    <span className="h3">{s.title}</span>
                    <span className="card-line muted">{s.line}</span>
                    <ul className="dot-list">
                      {s.bullets.map((b) => (
                        <li key={b}>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </span>
                  <span className="card-more">
                    <span>What’s included</span> <ArrowRight size={16} />
                  </span>
                </button>
              ))}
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
              <div className="slots reveal">
                {photoSlots.map((slot) => (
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
                    <span>{business.hoursLabel}</span>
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
              {soundOn ? 'Sound on' : 'Sound off'}
            </button>
            <button className="foot-link" data-sound="spray" onClick={() => setTheme(otherTheme)}>
              <ThemeIcon size={16} /> {otherTheme === 'dark' ? 'Dark mode' : 'Light mode'}
            </button>
          </span>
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

      <ServiceSheet service={activeService} onClose={closeSheet} onQuote={(s) => quote(s.id)} />
      <Chat open={sheet?.kind === 'chat'} onClose={closeSheet} presetJob={sheet?.kind === 'chat' ? sheet.job : null} />
    </>
  )
}
