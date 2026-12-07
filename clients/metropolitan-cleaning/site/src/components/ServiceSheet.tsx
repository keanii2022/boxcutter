import { useRef } from 'react'
import { business } from '../business'
import type { Service } from '../content'
import { PhoneIcon } from './Icons'
import { themedArt, useTheme } from '../theme'
import Sheet from './Sheet'

type Props = { service: Service | null; onClose: (plain?: boolean) => void; onQuote: (s: Service) => void }

export default function ServiceSheet({ service, onClose, onQuote }: Props) {
  // Keep the last service on screen while the sheet animates out.
  const shown = useRef<Service | null>(null)
  if (service) shown.current = service
  const s = shown.current
  const theme = useTheme()

  return (
    <Sheet open={!!service} onClose={onClose} id="service" title={s?.title ?? ''} wide>
      {s && (
        <>
          <div className="sheet-body">
            <img
              className="sheet-art"
              src={themedArt(s.art, theme)}
              alt=""
              width={1280}
              height={800}
              // Shares its name with the card it came from, so the card's art grows into this one.
              style={service ? { viewTransitionName: 'service-art' } : undefined}
            />
            <div className="relative grid gap-6 px-5 pb-8 pt-2">
              <div className="grid gap-3">
                <h3 className="h2" style={{ fontSize: 'clamp(28px, 6vw, 36px)' }}>
                  {s.detail.heading}
                </h3>
                <p className="muted m-0">{s.detail.intro}</p>
              </div>
              <ol className="m-0 grid list-none gap-3 p-0">
                {s.detail.blocks.map((b, i) => (
                  <li key={b.title} className="glass grid gap-3 p-5">
                    <div className="flex items-baseline gap-3">
                      {s.id === 'post' && <span className="tnum text-[22px] font-bold leading-none text-[color:var(--red-text)]">{i + 1}</span>}
                      <div>
                        <p className="m-0 text-[18px] font-semibold leading-tight">{b.title}</p>
                        {b.when && <p className="m-0 mt-1 text-[14px] text-[color:var(--ink-3)]">{b.when}</p>}
                      </div>
                    </div>
                    <ul className="dot-list">
                      {b.items.map((it) => (
                        <li key={it}>
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              {s.detail.note && <p className="m-0 text-[15px] text-[color:var(--ink-3)]">{s.detail.note}</p>}
            </div>
          </div>
          <div className="grid flex-none grid-cols-[auto_1fr] gap-2 border-t border-[color:var(--hairline)] px-3 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <a className="btn glass" href={business.phoneHref} aria-label={`Call ${business.phoneDisplay}`}>
              <PhoneIcon /> Call
            </a>
            <button className="btn btn-red" onClick={() => onQuote(s)} data-autofocus>
              Get a quote
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
