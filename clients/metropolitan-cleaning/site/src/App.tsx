import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { business, statusLine } from './business'
import Chat from './components/Chat'
import { ArrowRight, CameraIcon, PhoneIcon } from './components/Icons'
import LogoStage from './components/LogoStage'
import ServiceSheet from './components/ServiceSheet'
import { photoSlots, quoteNeeds, services, steps, type Service } from './content'
import { prefersReducedMotion, useCurrentSection, useOnScreen, useReveal, useScrolled } from './hooks'

type SheetState = { kind: 'service'; slug: string } | { kind: 'chat'; job: Service['id'] | null } | null

const NAV = [
  { id: 'services', label: 'Services' },
  { id: 'how', label: 'How it works' },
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
  const cardsRef = useRef<HTMLDivElement>(null)
  const [cardIndex, setCardIndex] = useState(0)
  useReveal()

  // Sheets live in browser history so the phone's back button closes them.
  const openSheet = useCallback((next: NonNullable<SheetState>) => {
    const hash = next.kind === 'chat' ? '#quote' : `#${next.slug}`
    if (history.state?.sheet) history.replaceState({ sheet: next }, '', hash)
    else history.pushState({ sheet: next }, '', hash)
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

  // Phones: the dots under the service cards follow the swipe.
  useEffect(() => {
    const el = cardsRef.current
    if (!el) return
    const onScroll = () => {
      const first = el.firstElementChild as HTMLElement | null
      if (!first) return
      const stride = first.offsetWidth + 12
      setCardIndex(Math.max(0, Math.min(services.length - 1, Math.round(el.scrollLeft / stride))))
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  const goToCard = (i: number) => {
    const el = cardsRef.current
    const card = el?.children[i] as HTMLElement | undefined
    if (el && card) el.scrollTo({ left: card.offsetLeft - 20, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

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
            <a href={business.phoneHref} className="icon-btn glass ml-auto md:hidden" aria-label={`Call ${business.phoneDisplay}`}>
              <PhoneIcon size={19} />
            </a>
            <button className="btn btn-red pill" onClick={() => quote()}>
              Get a quote
            </button>
          </div>
        </header>

        <main id="top">
          {/* ---------- hero ---------- */}
          <section className="wrap grid items-center gap-1 pb-12 pt-2 md:min-h-[min(88svh,820px)] md:grid-cols-12 md:gap-10 md:pb-16 md:pt-10">
            <div className="md:order-2 md:col-span-5">
              <div className="mx-auto w-[66vw] max-w-[280px] md:w-full md:max-w-[420px]">
                <LogoStage paused={!!sheet} />
              </div>
            </div>
            <div className="hero-copy grid gap-5 md:order-1 md:col-span-7 md:gap-7">
              <p className="eyebrow">
                {business.city} · {business.years} years
              </p>
              <h1 className="h1">
                Job sites handed
                <br />
                over clean.
              </h1>
              <p className="lede md:text-[19px]">
                Post-construction cleanup, commercial cleaning and pressure washing for contractors and building owners.
              </p>
              <div ref={heroCta} className="mt-1 grid grid-cols-[1fr_auto] gap-3 md:flex">
                <button className="btn btn-red md:min-w-[190px]" onClick={() => quote()}>
                  Get a quote
                </button>
                <a className="btn glass tnum" href={business.phoneHref} aria-label={`Call ${business.phoneDisplay}`}>
                  <PhoneIcon />
                  <span className="md:hidden">Call</span>
                  <span className="hidden md:inline">{business.phoneDisplay}</span>
                </a>
              </div>
              <div className="status">
                <span className="inline-flex items-center gap-2">
                  <i className="status-dot" style={{ background: status.open ? '#34c759' : 'rgba(255,255,255,.4)' }} />
                  {status.text}
                </span>
                {!status.open && <span className="muted">Quote requests still go through.</span>}
              </div>
            </div>
          </section>

          {/* ---------- services ---------- */}
          <section id="services" className="section" aria-labelledby="services-title">
            <div className="wrap">
              <div className="reveal mb-7 grid gap-3 md:mb-10">
                <p className="eyebrow">Services</p>
                <h2 id="services-title" className="h2">
                  Three things, done right.
                </h2>
              </div>
            </div>
            <div className="cards" ref={cardsRef}>
              {services.map((s, i) => (
                <button
                  key={s.id}
                  className="card glass reveal"
                  style={{ ['--d' as string]: `${i * 60}ms` }}
                  onClick={() => openSheet({ kind: 'service', slug: s.slug })}
                  aria-haspopup="dialog"
                >
                  <span className="card-art">
                    <img
                      src={s.art}
                      alt=""
                      loading="lazy"
                      width={640}
                      height={400}
                      onError={(e) => (e.currentTarget.parentElement!.style.display = 'none')}
                    />
                  </span>
                  {s.tag && <span className="tag">{s.tag}</span>}
                  <span className="h3">{s.title}</span>
                  <span className="muted text-[16px]">{s.line}</span>
                  <ul className="dot-list">
                    {s.bullets.map((b) => (
                      <li key={b}>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <span className="card-more">
                    What’s included <ArrowRight size={16} />
                  </span>
                </button>
              ))}
            </div>
            <div className="dots md:hidden" role="tablist" aria-label="Services">
              {services.map((s, i) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={cardIndex === i}
                  aria-label={s.title}
                  className={cardIndex === i ? 'on' : ''}
                  onClick={() => goToCard(i)}
                />
              ))}
            </div>
          </section>

          {/* ---------- contractors: what to send ---------- */}
          <section className="section !pt-0" aria-labelledby="gc-title">
            <div className="wrap">
              <div className="glass reveal grid gap-7 p-6 md:grid-cols-[1fr_1.2fr] md:items-center md:gap-12 md:p-10">
                <div className="grid content-start gap-4">
                  <p className="tag">Contractors</p>
                  <h2 id="gc-title" className="h2">
                    Four things and we can quote it.
                  </h2>
                  <p className="lede">Send these and we can price it or set the walkthrough. Plans help if you have them.</p>
                  <button className="btn btn-red mt-1 md:justify-self-start" onClick={() => quote('post')}>
                    Start a post-construction quote
                  </button>
                </div>
                <ol className="needs">
                  {quoteNeeds.map((n, i) => (
                    <li key={n.title}>
                      <span className="tnum">{i + 1}</span>
                      <div>
                        <p className="m-0 font-semibold">{n.title}</p>
                        <p className="muted m-0 text-[15px]">{n.line}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          {/* ---------- how a job runs ---------- */}
          <section id="how" className="section !pt-0" aria-labelledby="how-title">
            <div className="wrap">
              <div className="reveal mb-8 grid gap-3 md:mb-12">
                <p className="eyebrow">How it works</p>
                <h2 id="how-title" className="h2">
                  How a job runs.
                </h2>
              </div>
              <ol className="steps">
                {steps.map((s, i) => (
                  <li key={s.title} className="step reveal" style={{ ['--d' as string]: `${i * 60}ms` }}>
                    <span className="step-n">{i + 1}</span>
                    <div>
                      <p className="h3 m-0">{s.title}</p>
                      <p className="muted m-0 mt-1.5 text-[16px]">{s.line}</p>
                    </div>
                  </li>
                ))}
              </ol>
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
                    <span className="muted">Hours</span>
                    <span>{business.hoursLabel}</span>
                  </div>
                  <div>
                    <span className="muted">Right now</span>
                    <span className="inline-flex items-center gap-2">
                      <i className="status-dot" style={{ background: status.open ? '#34c759' : 'rgba(255,255,255,.35)' }} />
                      {status.open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                  <div>
                    <span className="muted">Based in</span>
                    <span>{business.city}, CA</span>
                  </div>
                  <div>
                    <span className="muted">Service area</span>
                    <span>{business.area}</span>
                  </div>
                  <div>
                    <span className="muted">In business</span>
                    <span>{business.years} years</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="wrap pb-28 pt-2 text-[13px] text-[color:var(--ink-3)] md:pb-12">
          © {new Date().getFullYear()} {business.name} · {business.city}, CA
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
