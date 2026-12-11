import { CARD_LINE, cardHeadline, shownLink, type AskWords, type QrModules } from '@/lib/portal/tools/reviewCard';
import s from './ReviewCard.module.css';

/** The light counter card, used for the on-screen preview and each of the four printed copies. */
export function CardFace({ words, link, qr }: { words: AskWords; link: string; qr: QrModules }) {
  const shown = shownLink(link);
  return (
    <div className={s.face}>
      {words.business && <p className={s.faceBusiness}>{words.business}</p>}
      <p className={s.faceStars} aria-hidden="true">★★★★★</p>
      <p className={s.faceHeadline}>{cardHeadline(words)}</p>
      <p className={s.faceLine}>{CARD_LINE}</p>
      <svg
        className={s.faceQr}
        viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={`QR code for ${shown}`}
      >
        <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
        <path d={qr.path} fill="#111" />
      </svg>
      <p className={s.faceScan}>Point your phone camera here</p>
      <p className={s.faceLink} data-long={shown.length > 34 ? '' : undefined}>{shown}</p>
    </div>
  );
}
