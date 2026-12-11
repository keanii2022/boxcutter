"use client";

// The public front door to the free tools: pick your kind of work once and every tool, and every preview
// on this page, talks your language. Work saves on the phone and follows the visitor into Jack if they sign up.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/portal/Icon";
import { haptic } from "@/components/portal/ui";
import { KindSheet } from "@/components/portal/desk/replies/KindSheet";
import { kindOf, type Kind } from "@/lib/portal/kinds";
import { usePortal } from "@/lib/portal/store";
import { hasToolWork } from "@/lib/portal/tools/publicTools";
import { JackDay } from "./JackDay";
import s from "./ToolsHub.module.css";

const BUSINESS_MAX = 60;

export function ToolsHub() {
  const { state, update } = usePortal();
  const [kindOpen, setKindOpen] = useState(false);
  // iPhone Safari has no install prompt, so say how; the hub only renders in the browser.
  const [homeTip] = useState(() => /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches);
  const user = state.user;
  const picked = Boolean(user?.kind);
  const kind = kindOf(user);
  const business = user?.business ?? "";
  const shownBusiness = business.trim() || "Your business";

  const setUser = (patch: Partial<NonNullable<typeof user>>) =>
    update((st) => ({
      ...st,
      user: { firstName: "", email: "", business: "", ...st.user, ...patch },
    }));
  const pickKind = (k: Kind) => {
    setUser({ kind: k.label, trade: k.trade });
    setKindOpen(false);
  };

  const tools = state.freeTools;
  const quoteCount = tools?.quotes?.length ?? 0;
  const saved = [
    quoteCount > 0 && {
      href: "/tools/quote",
      text: `${quoteCount} ${quoteCount === 1 ? "quote" : "quotes"}`,
    },
    tools?.reviewCard && {
      href: "/tools/review-card",
      text: "Your review card",
    },
    tools?.idea && { href: "/tools/idea", text: "Your idea plan" },
  ].filter(Boolean) as { href: string; text: string }[];

  return (
    <main className={`p-screen ${s.hub}`}>
      <div className={s.glow} aria-hidden="true" />

      <section className={s.hero}>
        <p className="p-eyebrow">Free · No sign-up · On your phone</p>
        <h1 className={s.title}>Tools for people who run something small.</h1>
        <p className={s.lede}>
          Send a clean quote, get more reviews, answer a tricky text, or put a
          price on your idea. Nothing to install and nothing to pay.
        </p>
      </section>

      <section className={s.make} aria-label="Make the tools yours">
        <button
          type="button"
          className={s.kindBtn}
          onClick={() => {
            haptic();
            setKindOpen(true);
          }}
        >
          <span className={s.kindLabel}>What do you do?</span>
          <span className={s.kindValue} data-empty={picked ? undefined : ""}>
            {picked ? kind.label : "Pick your kind of work"}
          </span>
          <Icon name="chevronDown" size={18} />
        </button>
        <label className={s.bizField}>
          <span className={s.kindLabel}>Business name</span>
          <input
            value={business}
            maxLength={BUSINESS_MAX}
            placeholder="Optional"
            autoComplete="organization"
            enterKeyHint="done"
            onChange={(e) => setUser({ business: e.target.value })}
          />
        </label>
        <p className={s.makeNote}>
          {picked
            ? `Every tool now talks about ${kind.visit}s and ${kind.person}s.`
            : "Pick once and every tool uses your words."}
        </p>
      </section>

      {saved.length > 0 && (
        <section className={s.saved} aria-label="Your saved work">
          <p className={s.savedTitle}>
            <Icon name="check" size={15} stroke={2.4} />
            Saved on this phone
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
          name="Quote maker"
          line="A clean quote with your name on it. Text it, email it or save a PDF."
          i={0}
        >
          <QuotePreview
            business={shownBusiness}
            service={picked ? kind.label : "Deep clean, 3 bedrooms"}
            visit={kind.visit}
          />
        </Tile>
        <Tile
          href="/tools/review-card"
          name="Review card"
          line="A QR card for the counter and a text that asks every customer the right way."
          i={1}
        >
          <CardPreview business={shownBusiness} visit={kind.visit} />
        </Tile>
        <Tile
          href="/tools/replies"
          name="Reply helper"
          line="Late payer, no-show, haggler, unhappy customer. The right words, ready to send."
          i={2}
        >
          <ReplyPreview person={kind.person} visit={kind.visit} />
        </Tile>
        <Tile
          href="/tools/idea"
          name="Idea starter"
          line="Just an idea? Work out what to charge and line up your first ten customers."
          i={3}
        >
          <IdeaPreview visit={kind.visit} />
        </Tile>
      </section>

      <section className={s.jack}>
        <div className={s.jackCopy}>
          <p className={s.jackEyebrow}>When you&rsquo;re busy</p>
          <p className={s.jackTitle}>
            These stay free. Jack is for when you&rsquo;d rather not do them at
            all.
          </p>
          <p className={s.jackLine}>
            Jack answers your texts, sends the quotes, follows up, and asks for
            the reviews, the same day, every time. Anything you made here comes
            with you.
          </p>
          <div className={s.jackActions}>
            <Link
              href="/portal/sign-in?from=tools"
              className="p-btn p-btn--primary p-btn--block"
              onClick={() => haptic()}
            >
              {hasToolWork(state) ? "Bring my work to Jack" : "Meet Jack"}
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link href="/" className={s.jackSecondary} onClick={() => haptic()}>
              How BoxCutter works
            </Link>
          </div>
        </div>
        <JackDay
          business={business.trim()}
          visit={kind.visit}
          person={kind.person}
        />
      </section>

      {homeTip && (
        <p className={s.homeTip}>
          <Icon name="phone" size={16} />
          Keep these like an app: tap Share, then Add to Home Screen.
        </p>
      )}

      <p className={s.footer}>
        Everything you make stays on this phone until you sign up. General info,
        not legal or tax advice.
      </p>

      <KindSheet
        open={kindOpen}
        current={picked ? kind.label : ""}
        onClose={() => setKindOpen(false)}
        onPick={pickKind}
      />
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
  return (
    <div className={s.doc}>
      <div className={s.docTop}>
        <span className={s.docBiz}>{business}</span>
        <span className={s.docNo}>
          <b>Quote</b>Q-0001
        </span>
      </div>
      <div className={s.docLine}>
        <span>{service}</span>
        <span>$180.00</span>
      </div>
      <div className={s.docLine} data-dim="">
        <span>Supplies</span>
        <span>$24.00</span>
      </div>
      <div className={s.docTotal}>
        <span>Total</span>
        <span>$204.00</span>
      </div>
      <p className={s.docBook}>To book this {visit}, reply YES.</p>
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
  return (
    <div className={s.card}>
      <p className={s.cardBiz}>{business}</p>
      <p className={s.cardHead}>How was your {visit}?</p>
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
      <p className={s.cardScan}>Scan to leave a review</p>
    </div>
  );
}

function ReplyPreview({ person, visit }: { person: string; visit: string }) {
  return (
    <div className={s.chat}>
      <p className={s.bubbleIn}>Any chance you can do it for less?</p>
      <p className={s.bubbleOut}>
        Thanks for asking! My price covers doing the {visit} right. I can trim
        the extras if that helps.
      </p>
      <p className={s.chatMeta}>Ready for any {person}</p>
    </div>
  );
}

function IdeaPreview({ visit }: { visit: string }) {
  return (
    <div className={s.idea}>
      <p className={s.ideaLabel}>Charge about</p>
      <p className={s.ideaPrice}>
        $55<span> a {visit}</span>
      </p>
      <div className={s.ideaBars}>
        {[0.42, 0.6, 0.78, 1].map((h, n) => (
          <span
            key={n}
            style={{ ["--h" as string]: h, ["--n" as string]: n }}
          />
        ))}
      </div>
      <p className={s.ideaMeta}>3 of 10 people said yes</p>
    </div>
  );
}
