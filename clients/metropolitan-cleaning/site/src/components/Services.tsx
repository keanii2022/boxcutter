import { useRef, useState } from 'react'
import { business } from '../business'
import { services, type Service } from '../content'
import { sound } from '../sound'
import { themedArt, useTheme } from '../theme'
import { PhoneIcon } from './Icons'

type Props = { onQuote: (job: Service['id']) => void }

// A shelf of three objects with their names. Tapping one makes it grow where it sits and its
// details unfold underneath, on the same page. Tapping it again puts it back.
export default function Services({ onQuote }: Props) {
  const [openSlug, setOpenSlug] = useState<string | null>(null)
  const theme = useTheme()
  const openIndex = services.findIndex((s) => s.slug === openSlug)
  // Keep the last service in the panel while it folds shut.
  const shown = useRef<Service | null>(null)
  if (openIndex >= 0) shown.current = services[openIndex]
  const s = shown.current

  const toggle = (slug: string) => {
    const next = openSlug === slug ? null : slug
    setOpenSlug(next)
    if (next) sound.wipe()
    else sound.tap()
  }

  return (
    // The fade-in class sits on the wrapper: on the shelf itself it would override the column animation.
    <div className="wrap reveal">
      <div className="shelf" data-open={openIndex >= 0 ? openIndex : undefined}>
        {services.map((x, i) => (
          <button
            key={x.slug}
            className={`shelf-item ${x.slug === openSlug ? 'open' : ''}`}
            data-sound="none"
            aria-expanded={x.slug === openSlug}
            aria-controls="service-panel"
            onClick={() => toggle(x.slug)}
          >
            <span className="shelf-art" style={{ ['--i' as string]: i }}>
              <img src={themedArt(x.art, theme)} alt="" width={640} height={400} />
            </span>
            <span className="shelf-name">{x.short ?? x.title}</span>
          </button>
        ))}
      </div>
      <p className={`shelf-hint ${openSlug ? 'gone' : ''}`}>Tap one to see what’s included.</p>

      <div id="service-panel" className={`shelf-panel ${openSlug ? 'open' : ''}`} role="region" aria-label={s?.title} inert={!openSlug}>
        <div className="shelf-panel-in">
          {s && (
            <div key={s.slug} className="shelf-info glass">
              <div className="grid gap-2">
                <span className="tag">{s.tag ? `${s.title} · ${s.tag}` : s.title}</span>
                <h3 className="h3 shelf-heading">{s.detail.heading}</h3>
                <p className="muted m-0 text-[16px]">{s.line}</p>
              </div>
              <div className="shelf-blocks">
                {s.detail.blocks.map((b, i) => (
                  <div key={b.title} className="shelf-block">
                    <div className="flex items-baseline gap-2.5">
                      {s.id === 'post' && <span className="tnum text-[18px] font-bold leading-none text-[color:var(--red-text)]">{i + 1}</span>}
                      <div>
                        <p className="m-0 text-[16px] font-semibold leading-tight">{b.title}</p>
                        {b.when && <p className="m-0 mt-1 text-[13px] text-[color:var(--ink-3)]">{b.when}</p>}
                      </div>
                    </div>
                    <ul className="dot-list">
                      {b.items.map((it) => (
                        <li key={it}>
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="grid gap-3">
                <p className="m-0 text-[15px] text-[color:var(--ink-3)]">{s.detail.note ?? s.detail.intro}</p>
                <div className="grid grid-cols-[auto_1fr] gap-2 md:flex">
                  <a className="btn glass" href={business.phoneHref} aria-label={`Call ${business.phoneDisplay}`}>
                    <PhoneIcon /> Call
                  </a>
                  <button className="btn btn-red md:min-w-[220px]" onClick={() => onQuote(s.id)}>
                    Get a quote
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
