'use client';

// How the owner's quotes look: tap a template, add a logo and business info once, and (only if they want) fine-tune.
import { useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Sheet, useToast } from '@/components/portal/ui';
import { useIsPublicTools } from '@/components/portal/desk/DeskBase';
import { useLang } from '@/lib/portal/lang';
import { LIMITS, type Quote, type QuoteFrom, type QuoteLook } from '@/lib/portal/tools/quote';
import { QuoteDoc } from './QuoteDoc';
import { TextField } from './QuoteFields';
import { QUOTE_TEMPLATES, templateOf } from './templates';
import s from './Quote.module.css';

interface DocProps { quote: Quote; from: QuoteFrom; column: string }

/** The real quote, shrunk: what you see is exactly what you get. */
function Miniature({ look, big, ...doc }: DocProps & { look: QuoteLook; big?: boolean }) {
  return (
    <span className={big ? `${s.lookFrame} ${s.lookFrameBig}` : s.lookFrame} aria-hidden="true">
      <span className={s.lookScale} inert>
        <QuoteDoc {...doc} look={look} />
      </span>
    </span>
  );
}

export function TemplatePicker({ look, onLook, ...doc }: DocProps & { look: QuoteLook; onLook: (look: QuoteLook) => void }) {
  const { tx } = useLang();
  const [tuning, setTuning] = useState(false);
  const current = templateOf(look.template);
  const accent = look.accent ?? current.accent;
  const align = look.align ?? current.align;
  const details = look.details ?? current.details;
  const tuned = Boolean(look.accent || look.align || look.details);

  return (
    <section className={s.looks} aria-label={tx('Quote look', 'Estilo de la cotización')}>
      <div className={s.looksHead}>
        <span className={s.fieldLabel}>{tx('Pick a look', 'Elige un estilo')}</span>
        <button type="button" className={s.tuneOpen} onClick={() => { haptic(); setTuning(true); }}>{tx('Fine-tune', 'Ajustar')}</button>
      </div>
      <div className={s.looksStrip} role="radiogroup" aria-label={tx('Templates', 'Plantillas')}>
        {QUOTE_TEMPLATES.map((t) => (
          <div key={t.id} className={s.look}>
            <Miniature {...doc} look={{ ...look, template: t.id, accent: undefined, align: undefined, details: undefined }} />
            <button
              type="button"
              role="radio"
              aria-checked={t.id === current.id}
              className={s.lookPick}
              // Switching starts the new template clean, so it looks exactly like its thumbnail.
              onClick={() => { haptic(); onLook({ ...look, template: t.id, accent: undefined, align: undefined, details: undefined }); }}
            >
              {tx(...t.name)}
            </button>
          </div>
        ))}
      </div>

      <Sheet open={tuning} onClose={() => setTuning(false)} title={tx('Fine-tune', 'Ajustar')}>
        <div className={s.tune}>
          <Miniature {...doc} look={look} big />
          <div className={s.field}>
            <span className={s.fieldLabel}>{tx('Color', 'Color')}</span>
            <div className={s.swatches} role="radiogroup" aria-label={tx('Color', 'Color')}>
              {[current.accent, ...current.swatches].map((color, i) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={color === accent}
                  aria-label={i === 0 ? tx('Template color', 'Color de la plantilla') : `${tx('Color', 'Color')} ${i + 1}`}
                  className={s.swatch}
                  style={{ background: color }}
                  onClick={() => { haptic(); onLook({ ...look, accent: i === 0 ? undefined : color }); }}
                />
              ))}
            </div>
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel}>{tx('Your name at the top', 'Tu nombre arriba')}</span>
            <div className={s.chips}>
              <Chip picked={align === 'start'} onClick={() => onLook({ ...look, align: 'start' })}>{tx('Left', 'Izquierda')}</Chip>
              <Chip picked={align === 'center'} onClick={() => onLook({ ...look, align: 'center' })}>{tx('Centered', 'Centrado')}</Chip>
            </div>
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel}>{tx('Phone, license and address', 'Teléfono, licencia y dirección')}</span>
            <div className={s.chips}>
              <Chip picked={details === 'top'} onClick={() => onLook({ ...look, details: 'top' })}>{tx('Under your name', 'Bajo tu nombre')}</Chip>
              <Chip picked={details === 'bottom'} onClick={() => onLook({ ...look, details: 'bottom' })}>{tx('At the bottom', 'Al final')}</Chip>
            </div>
          </div>
          <div className={s.confirmRow}>
            <Button block onClick={() => setTuning(false)}>{tx('Done', 'Listo')}</Button>
            {tuned && (
              <Button variant="ghost" block onClick={() => onLook({ ...look, accent: undefined, align: undefined, details: undefined })}>
                {tx('Back to how it came', 'Volver al original')}
              </Button>
            )}
          </div>
        </div>
      </Sheet>
    </section>
  );
}

// Big enough to stay sharp printed about 1.5in wide; small enough to keep saved state light.
const LOGO_MAX_CHARS = 150_000;
const LOGO_SIDES = [480, 360, 260, 180];

/** Shrinks an uploaded image to a data URL under the size cap, keeping transparency. Null if it won't open or fit. */
async function shrinkLogo(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // An SVG with no width/height reports 0.
    const width = img.naturalWidth || LOGO_SIDES[0];
    const height = img.naturalHeight || LOGO_SIDES[0];
    for (const side of LOGO_SIDES) {
      const scale = Math.min(1, side / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // PNG keeps flat logos crisp; WebP rescues photos (Safari can't make WebP and hands back PNG, so it just steps down a size).
      for (const type of ['image/png', 'image/webp']) {
        const data = canvas.toDataURL(type, 0.9);
        if (data.length <= LOGO_MAX_CHARS) return data;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function BusinessInfo({ look, phone, onLook, onPhone }: {
  look: QuoteLook; phone: string; onLook: (look: QuoteLook) => void; onPhone: (phone: string) => void;
}) {
  const { tx } = useLang();
  const toast = useToast();
  const isPublic = useIsPublicTools();
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const filled = Boolean(look.logo || phone.trim() || look.license?.trim() || look.address?.trim() || look.website?.trim());

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    const logo = await shrinkLogo(file);
    if (logo) onLook({ ...look, logo });
    else toast(tx('That image didn’t work. Try a PNG or JPG.', 'Esa imagen no funcionó. Prueba con un PNG o JPG.'));
  };

  return (
    <>
      <button type="button" className={s.infoRow} onClick={() => { haptic(); setOpen(true); }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own data URL */}
        {look.logo ? <img className={s.infoLogo} src={look.logo} alt="" /> : <span className={s.infoIcon}><Icon name="store" size={20} /></span>}
        <span className={s.infoText}>
          <strong>{tx('Your logo and info', 'Tu logo y tus datos')}</strong>
          <small>{filled ? tx('On every quote', 'En cada cotización') : tx('Add them once, they go on every quote', 'Agrégalos una vez y salen en cada cotización')}</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={tx('Your logo and info', 'Tu logo y tus datos')}>
        <div className={s.fields}>
          <div className={s.field}>
            <span className={s.fieldLabel}>Logo<span className={s.optional}> · {tx('optional', 'opcional')}</span></span>
            <div className={s.logoRow}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own data URL */}
              {look.logo && <img className={s.logoPreview} src={look.logo} alt={tx('Your logo', 'Tu logo')} />}
              <Button variant="secondary" small icon="plus" onClick={() => fileRef.current?.click()}>
                {look.logo ? tx('Change', 'Cambiar') : tx('Add your logo', 'Agrega tu logo')}
              </Button>
              {look.logo && <Button variant="ghost" small icon="trash" onClick={() => onLook({ ...look, logo: undefined })}>{tx('Remove', 'Quitar')}</Button>}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                hidden
                onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ''; }}
              />
            </div>
            <span className={s.hint}>
              {tx('Shows on your quotes and the PDF. The link you send shows your business name instead, so it stays short.',
                'Sale en tus cotizaciones y en el PDF. El enlace que mandas muestra el nombre de tu negocio, para que sea corto.')}
            </span>
          </div>
          <TextField label={tx('Business phone', 'Teléfono del negocio')} value={phone} onChange={onPhone} placeholder="(555) 010-0000" max={LIMITS.phone} type="tel" inputMode="tel" optional />
          <TextField label={tx('License number', 'Número de licencia')} value={look.license ?? ''} onChange={(license) => onLook({ ...look, license })} placeholder="Lic. 000000" max={LIMITS.license} optional />
          <TextField label={tx('Address', 'Dirección')} value={look.address ?? ''} onChange={(address) => onLook({ ...look, address })} placeholder={tx('123 Main St, Springfield', 'Calle Principal 123, Springfield')} max={LIMITS.address} autoCapitalize="words" optional />
          <TextField label={tx('Website', 'Sitio web')} value={look.website ?? ''} onChange={(website) => onLook({ ...look, website })} placeholder="example.com" max={LIMITS.website} type="url" optional />
          <span className={s.hint}>
            {isPublic
              ? tx('Asked once, saved on this device.', 'Se pregunta una vez y se guarda en este dispositivo.')
              : tx('Asked once, saved to your account.', 'Se pregunta una vez y se guarda en tu cuenta.')}
          </span>
          <Button block onClick={() => setOpen(false)}>{tx('Done', 'Listo')}</Button>
        </div>
      </Sheet>
    </>
  );
}
