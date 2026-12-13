"use client";

// The public front door to the free tools: pick your kind of work once and every tool, and every preview
// on this page, talks your language. Work saves on the phone and follows the visitor into Jack if they sign up.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/portal/Icon";
import { Button, haptic, Sheet } from "@/components/portal/ui";
import { KindPicker } from "@/components/portal/onboarding/KindPicker";
import { customKind, isSoloKind, kindByLabel, kindName, kindOf, type Kind } from "@/lib/portal/kinds";
import { useLang } from "@/lib/portal/lang";
import { personWord, visitWord } from "@/lib/portal/replies";
import { usePortal } from "@/lib/portal/store";
import { hasToolWork } from "@/lib/portal/tools/publicTools";
import { JackDay } from "./JackDay";
import s from "./ToolsHub.module.css";

const BUSINESS_MAX = 60;

export function ToolsHub() {
  const { state, update } = usePortal();
  const { tx } = useLang();
  const [kindOpen, setKindOpen] = useState(false);
  // iPhone Safari has no install prompt, so say how; the hub only renders in the browser.
  const [homeTip] = useState(() => /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches);
  const user = state.user;
  const picked = Boolean(user?.kind);
  const pickedKinds = (user?.kinds ?? (user?.kind ? [user.kind] : [])).map((label) => kindByLabel(label) ?? customKind(label));
  const kind = kindOf(user);
  const business = user?.business ?? "";
  const shownBusiness = business.trim() || tx("Your business", "Tu negocio");
  const visit = visitWord(kind.visit);
  const person = personWord(kind.person);

  const setUser = (patch: Partial<NonNullable<typeof user>>) =>
    update((st) => ({
      ...st,
      user: { firstName: "", email: "", business: "", ...st.user, ...patch },
    }));
  const pickKinds = (kinds: Kind[]) => {
    // The first listed pick sets the sample wording; typed-in words keep whatever wording was there.
    const listed = kinds.find((k) => k.group !== "Other");
    setUser({ kind: kinds[0]?.label, kinds: kinds.map((k) => k.label), ...(listed && { trade: listed.trade }) });
  };

  const tools = state.freeTools;
  const quoteCount = tools?.quotes?.length ?? 0;
  const saved = [
    quoteCount > 0 && {
      href: "/tools/quote",
      text: quoteCount === 1
        ? tx("1 quote", "1 cotización")
        : tx(`${quoteCount} quotes`, `${quoteCount} cotizaciones`),
    },
    tools?.reviewCard && {
      href: "/tools/review-card",
      text: tx("Your review card", "Tu tarjeta de reseñas"),
    },
    tools?.idea && { href: "/tools/idea", text: tx("Your idea plan", "Tu plan de idea") },
  ].filter(Boolean) as { href: string; text: string }[];

  return (
    <main className={`p-screen ${s.hub}`}>
      <div className={s.glow} aria-hidden="true" />

      <section className={s.hero}>
        <p className="p-eyebrow">{tx("Free · No sign-up · On your phone", "Gratis · Sin registro · En tu teléfono")}</p>
        <h1 className={s.title}>{tx("Tools for people who run something small.", "Herramientas para quien tiene un negocio pequeño.")}</h1>
        <p className={s.lede}>
          {tx(
            "Send a clean quote, get more reviews, answer a tricky text, or put a price on your idea. Nothing to install and nothing to pay.",
            "Manda una cotización limpia, consigue más reseñas, contesta un mensaje difícil o ponle precio a tu idea. Nada que instalar y nada que pagar.",
          )}
        </p>
      </section>

      <section className={s.make} aria-label={tx("Make the tools yours", "Haz tuyas las herramientas")}>
        <button
          type="button"
          className={s.kindBtn}
          onClick={() => {
            haptic();
            setKindOpen(true);
          }}
        >
          <span className={s.kindLabel}>{tx("What do you do?", "¿A qué te dedicas?")}</span>
          <span className={s.kindValue} data-empty={picked ? undefined : ""}>
            {picked ? pickedKinds.map(kindName).join(", ") : tx("Pick your kind of work", "Elige tu tipo de trabajo")}
          </span>
          <Icon name="chevronDown" size={18} />
        </button>
        <label className={s.bizField}>
          <span className={s.kindLabel}>{tx("Business name", "Nombre del negocio")}</span>
          <input
            value={business}
            maxLength={BUSINESS_MAX}
            placeholder={tx("Optional", "Opcional")}
            autoComplete="organization"
            enterKeyHint="done"
            onChange={(e) => setUser({ business: e.target.value })}
          />
        </label>
        <p className={s.makeNote}>
          {picked
            ? tx(
                `Every tool now talks about ${kind.visit}s and ${kind.person}s.`,
                `Ahora cada herramienta habla de ${visitWord(kind.visit, true)} y ${personWord(kind.person, true)}.`,
              )
            : tx("Pick once and every tool uses your words.", "Elige una vez y cada herramienta usa tus palabras.")}
        </p>
      </section>

      {saved.length > 0 && (
        <section className={s.saved} aria-label={tx("Your saved work", "Tu trabajo guardado")}>
          <p className={s.savedTitle}>
            <Icon name="check" size={15} stroke={2.4} />
            {tx("Saved on this phone", "Guardado en este teléfono")}
          </p>
          <div className={s.savedRow}>
            {saved.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={s.savedChip}
                onClick={() => haptic()}
              >
                {item.text}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className={s.grid}>
        <Tile
          href="/tools/quote"
          name={tx("Quote maker", "Cotizador")}
          line={tx("A clean quote with your name on it. Text it, email it or save a PDF.", "Una cotización limpia con tu nombre. Mándala por mensaje, por correo o guárdala en PDF.")}
          i={0}
        >
          <QuotePreview
            business={shownBusiness}
            service={picked && !isSoloKind(kind) ? kindName(kind) : tx("Deep clean, 3 bedrooms", "Limpieza profunda, 3 recámaras")}
            visit={visit}
          />
        </Tile>
        <Tile
          href="/tools/review-card"
          name={tx("Review card", "Tarjeta de reseñas")}
          line={tx("A QR card for the counter and a text that asks every customer the right way.", "Una tarjeta con QR para el mostrador y un mensaje que le pide la reseña a cada cliente como se debe.")}
          i={1}
        >
          <CardPreview business={shownBusiness} visit={visit} />
        </Tile>
        <Tile
          href="/tools/replies"
          name={tx("Reply helper", "Ayuda con respuestas")}
          line={tx("Late payer, no-show, haggler, unhappy customer. The right words, ready to send.", "El que paga tarde, el que no llega, el que regatea, el cliente molesto. Las palabras justas, listas para mandar.")}
          i={2}
        >
          <ReplyPreview person={person} visit={visit} />
        </Tile>
        <Tile
          href="/tools/idea"
          name={tx("Idea starter", "Arranca tu idea")}
          line={tx("Just an idea? Work out what to charge and line up your first ten customers.", "¿Solo es una idea? Calcula cuánto cobrar y junta a tus primeros diez clientes.")}
          i={3}
        >
          <IdeaPreview visit={visit} />
        </Tile>
      </section>

      <section className={s.jack}>
        <div className={s.jackCopy}>
          <p className={s.jackEyebrow}>{tx("When you’re busy", "Cuando estás ocupado")}</p>
          <p className={s.jackTitle}>
            {tx("These stay free. Jack is for when you’d rather not do them at all.", "Estas siguen gratis. Jack es para cuando prefieres no hacerlas tú.")}
          </p>
          <p className={s.jackLine}>
            {tx(
              "Jack answers your texts, sends the quotes, follows up, and asks for the reviews, the same day, every time. Anything you made here comes with you.",
              "Jack contesta tus mensajes, manda las cotizaciones, da seguimiento y pide las reseñas, el mismo día, siempre. Todo lo que hiciste aquí se va contigo.",
            )}
          </p>
          <div className={s.jackActions}>
            <Link
              href="/portal/sign-in?from=tools"
              className="p-btn p-btn--primary p-btn--block"
              onClick={() => haptic()}
            >
              {hasToolWork(state) ? tx("Bring my work to Jack", "Llevar mi trabajo a Jack") : tx("Meet Jack", "Conoce a Jack")}
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link href="/" className={s.jackSecondary} onClick={() => haptic()}>
              {tx("How BoxCutter works", "Cómo funciona BoxCutter")}
            </Link>
          </div>
        </div>
        <JackDay
          business={business.trim()}
          visit={visit}
          person={person}
        />
      </section>

      {homeTip && (
        <p className={s.homeTip}>
          <Icon name="phone" size={16} />
          {tx("Keep these like an app: tap Share, then Add to Home Screen.", "Tenlas como app: toca Compartir y luego Agregar a inicio.")}
        </p>
      )}

      <p className={s.footer}>
        {tx(
          "Everything you make stays on this phone until you sign up. General info, not legal or tax advice.",
          "Todo lo que hagas se queda en este teléfono hasta que te registres. Es información general, no asesoría legal ni de impuestos.",
        )}
      </p>

      <Sheet open={kindOpen} onClose={() => setKindOpen(false)} title={tx("What do you do?", "¿A qué te dedicas?")}>
        <KindPicker value={pickedKinds} onChange={pickKinds} />
        <Button block onClick={() => setKindOpen(false)}>{tx("Done", "Listo")}</Button>
      </Sheet>
    </main>
  );
}

function Tile({
  href,
  name,
  line,
  i,
  children,
}: {
  href: string;
  name: string;
  line: string;
  i: number;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={s.tile}
      style={{ ["--i" as string]: i }}
      onClick={() => haptic()}
    >
      <div className={s.stage} aria-hidden="true">
        {children}
      </div>
      <div className={s.tileText}>
        <p className={s.tileName}>
          {name}
          <Icon name="arrowRight" size={17} />
        </p>
        <p className={s.tileLine}>{line}</p>
      </div>
    </Link>
  );
}

function QuotePreview({
  business,
  service,
  visit,
}: {
  business: string;
  service: string;
  visit: string;
}) {
  const { tx } = useLang();
  return (
    <div className={s.doc}>
      <div className={s.docTop}>
        <span className={s.docBiz}>{business}</span>
        <span className={s.docNo}>
          <b>{tx("Quote", "Cotización")}</b>Q-0001
        </span>
      </div>
      <div className={s.docLine}>
        <span>{service}</span>
        <span>$180.00</span>
      </div>
      <div className={s.docLine} data-dim="">
        <span>{tx("Supplies", "Materiales")}</span>
        <span>$24.00</span>
      </div>
      <div className={s.docTotal}>
        <span>Total</span>
        <span>$204.00</span>
      </div>
      <p className={s.docBook}>{tx(`To book this ${visit}, reply YES.`, "Para agendar, responde SÍ.")}</p>
    </div>
  );
}

// A fixed, decorative QR-looking pattern; the real card draws a scannable code from the owner's link.
const QR_CELLS = (() => {
  const cells: [number, number][] = [];
  let seed = 7;
  for (let y = 0; y < 13; y++)
    for (let x = 0; x < 13; x++) {
      const finder = (x < 4 && y < 4) || (x > 8 && y < 4) || (x < 4 && y > 8);
      seed = (seed * 9301 + 49297) % 233280;
      if (!finder && seed / 233280 > 0.52) cells.push([x, y]);
    }
  return cells;
})();

function CardPreview({ business, visit }: { business: string; visit: string }) {
  const { tx } = useLang();
  return (
    <div className={s.card}>
      <p className={s.cardBiz}>{business}</p>
      <p className={s.cardHead}>{tx(`How was your ${visit}?`, `¿Qué tal tu ${visit}?`)}</p>
      <svg
        className={s.cardQr}
        viewBox="-1 -1 15 15"
        shapeRendering="crispEdges"
      >
        {[
          [0, 0],
          [9, 0],
          [0, 9],
        ].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <rect x={x} y={y} width="4" height="4" fill="#111" />
            <rect
              x={x + 0.8}
              y={y + 0.8}
              width="2.4"
              height="2.4"
              fill="#fff"
            />
            <rect
              x={x + 1.4}
              y={y + 1.4}
              width="1.2"
              height="1.2"
              fill="#111"
            />
          </g>
        ))}
        {QR_CELLS.map(([x, y], n) => (
          <rect
            key={n}
            x={x}
            y={y}
            width="1"
            height="1"
            fill="#111"
            className={s.qrCell}
            style={{ ["--n" as string]: n }}
          />
        ))}
      </svg>
      <p className={s.cardScan}>{tx("Scan to leave a review", "Escanea para dejar una reseña")}</p>
    </div>
  );
}

function ReplyPreview({ person, visit }: { person: string; visit: string }) {
  const { tx } = useLang();
  return (
    <div className={s.chat}>
      <p className={s.bubbleIn}>{tx("Any chance you can do it for less?", "¿Hay chance de que me lo dejes más barato?")}</p>
      <p className={s.bubbleOut}>
        {tx(
          `Thanks for asking! My price covers doing the ${visit} right. I can trim the extras if that helps.`,
          "¡Gracias por preguntar! Mi precio cubre hacerlo bien. Puedo quitar los extras si eso te ayuda.",
        )}
      </p>
      <p className={s.chatMeta}>{tx(`Ready for any ${person}`, `Listo para cualquier ${person}`)}</p>
    </div>
  );
}

function IdeaPreview({ visit }: { visit: string }) {
  const { tx } = useLang();
  return (
    <div className={s.idea}>
      <p className={s.ideaLabel}>{tx("Charge about", "Cobra como")}</p>
      <p className={s.ideaPrice}>
        $55<span>{tx(` a ${visit}`, ` por ${visit}`)}</span>
      </p>
      <div className={s.ideaBars}>
        {[0.42, 0.6, 0.78, 1].map((h, n) => (
          <span
            key={n}
            style={{ ["--h" as string]: h, ["--n" as string]: n }}
          />
        ))}
      </div>
      <p className={s.ideaMeta}>{tx("3 of 10 people said yes", "3 de 10 personas dijeron que sí")}</p>
    </div>
  );
}
