// Talking to Jack. The visitor can ask anything about what he does, how they'd use him, and what
// he'd cost or save them; he answers with real numbers from jack/estimate.js. When they're ready
// he hands off to a short name + contact form and Keani's calendar, with what they said prefilled.
// Live replies come from /api/jack (the server holds the key); without it, the mock brain answers.
import { createMockBrain } from './jack/mock-brain.js';
import { moneyRange } from './jack/estimate.js';
import { MAX_MESSAGE_CHARS } from './jack/facts.js';
import { t, onLangChange, retext, currentLang, staggerFor } from './i18n.js';

const CALENDLY_URL = 'https://calendly.com/keani-boxcuttersf/30min';
const CALENDLY_SCRIPT = 'https://assets.calendly.com/assets/external/widget.js';
// Jack's lines are in strings.js. In the room he learns who he's talking to first, so the plan he
// builds can reach them.
// Replies write themselves out a word at a time.
const WORD_MS = 38;
// How long a finished answer stays the newest card before Jack follows up with a question of his own.
const READ_PAUSE_MS = { min: 1200, perWord: 150, max: 5000 };
// Saved to the server this long after the last change, so a burst of answers is one save.
const PLAN_SAVE_DELAY_MS = 1500;
const FIRST_CHIPS = ['chip.moreCustomers', 'chip.keepingUp', 'chip.missedCalls'];
const STARTER_CHIPS = ['chip.haveIdea', 'chip.goodAt', 'chip.notSure'];
const WHO_CHIPS = ['chip.whoBiz', 'chip.whoStart'];
// Opens the small-business corner instead of sending a message.
const CORNER_CHIP = 'chip.seeCorner';
// Opens the site under the chat (the floating cards) instead of sending a message.
const REST_CHIP = 'chip.seeRest';
// If neither a price nor a call has come up by then, Jack asks their name after this many replies.
const NAME_AFTER_TURNS = 4;
// A business owner's first choices; the setup chip sits among them so the corner is one tap away
// without Jack asking about a website. Three at most: a fourth gets tucked away on most phones.
const BUSINESS_CHIPS = ['chip.moreCustomers', 'chip.missedCalls', CORNER_CHIP];
// After the price and after booking, the chat points onward so it never reads as the end of the site.
const AFTER_PRICE_CHIPS = ['chip.book', CORNER_CHIP, REST_CHIP];
// Free-typed answers to "run one, or thinking about starting?" that mean not started yet.
// A clear yes to running one, in either language. Anything that is neither this nor STARTING gets asked again.
const BUSINESS = /\b(yes|yeah|yep|yup|sure|i do|i run|i own|i have|we|my|our|business|company|shop|store|llc|inc|owner|s[ií]|tengo|mi|nuestr[oa]|negocio|empresa|tienda|due[ñn]o)\b/i;
const STARTING = /\b(start|starting|thinking|idea|plan(ning)?|not yet|someday|one day|side|empez|pensando|idea|todav[ií]a no|planeando)/i;
// The mock answers instantly; a short beat of dots keeps it feeling like someone typing.
const MIN_TYPING_MS = 650;
const LIVE_TIMEOUT_MS = 20000;
const CHAT_ID_KEY = 'bc-chat';

// One id per device per day, so the server's strikes (and a closed chat) survive a reload.
function chatId() {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_ID_KEY) || 'null');
    if (saved?.day === day) return saved.id;
    const id = crypto.randomUUID();
    localStorage.setItem(CHAT_ID_KEY, JSON.stringify({ day, id }));
    return id;
  } catch {
    return undefined;
  }
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// "ok" to "what should I call you?" isn't a name; Jack asks again instead of calling them Ok.
const COPY_MIN_WORDS = 35;
// The plan tab's bar reads full at about this many lines (who, the business, a few numbers, a price).
const PLAN_FULL_AT = 6;
const PLAN_SPARK_MS = 1100;
const PLAN_PEEK_MS = 2400;
const FILLER = /^(ok(ay)?|k|sure|yes|yeah|yep|no|nope|cool|alright|fine|s[ií]|va|vale|claro|bueno)[.!]*$/i;
// "Delete this chat", "forget my info", "borra la conversación": they want nothing kept.
const FORGET = /\b(delete|erase|forget|remove|wipe|borra|b[oó]rral[ao]s?|elimina|olvida)\s+(?:(?:this|the|that|my|our|all|of|everything|la|esta|mi|mis|el|este|todo|toda)\s+){0,2}(chat|conversation|convo|messages|info|information|data|details|plan|me|everything|conversaci[oó]n|mensajes|datos|informaci[oó]n|todo|esto)\b/i;
// A full number: 10 digits (US), 11 starting with 1, or +country code and 8-15 digits.
// Seven digits or 5555555555 can't reach anyone, so the plan would go nowhere.
function isPhone(text) {
  if (!/^\+?[()\d\s.-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, '');
  if (/^(\d)\1+$/.test(digits)) return false;
  if (text.trim().startsWith('+')) return digits.length >= 8 && digits.length <= 15;
  return digits.length === 10 || (digits.length === 11 && digits[0] === '1');
}
const CALENDLY_HEIGHT = { min: 460, max: 760 };
// If Calendly never reports in (slow network, changed events), show the frame anyway.
const CALENDLY_READY_FALLBACK_MS = 9000;

let calendlyScript = null;
function loadCalendly() {
  calendlyScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CALENDLY_SCRIPT;
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return calendlyScript;
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// room: the chat is part of Jack's page (it opens on its own when he arrives, has no close, and
// never takes over the screen), rather than a sheet opened from his card.
// sounds: optional { messageIn, messageOut, roomEnter, thinking(on) } cues for the conversation.
// The room's conversation is kept for the tab, so a reload (iPhones reload a heavy page when they
// run short on memory) lands back in the same chat instead of the opening screen.
const SAVED_CHAT_KEY = 'bc-chat';
const SAVED_CHAT_MAX_AGE_MS = 30 * 60 * 1000;

export function readSavedChat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVED_CHAT_KEY) || 'null');
    const fresh = saved && Date.now() - saved.at < SAVED_CHAT_MAX_AGE_MS;
    return fresh && saved.lines?.some((line) => line.from === 'you') ? saved : null;
  } catch {
    return null;
  }
}

export function createChat({ onOpen, onClose, room = false, sounds }) {
  const sheet = document.getElementById('chat');
  const log = sheet.querySelector('.log');
  const quick = sheet.querySelector('.quick');
  const form = sheet.querySelector('.reply');
  const [mainField, secondField] = form.querySelectorAll('textarea, input');
  const mock = createMockBrain();
  const history = [];
  let mode = 'live';
  let started = false;
  let busy = false;
  let booking = null;
  // Room only: where they are ('who'), then the conversation ('chat').
  // Name and contact ('name', 'contact') come once Jack has given them something worth saving.
  let stage = room ? 'who' : 'chat';
  let askedName = false;
  let jackTurns = 0;
  // The chips Jack's reply had when he paused to ask their name; they come back afterwards.
  let resumeChips = [];
  // The question Jack had just asked when he stopped for their name, so he can come back to it.
  let resumeQuestion = '';
  // What each of their answers told Jack, so his later lines can thread back to it.
  const answerFor = new Map();
  const threadTo = new WeakMap();

  function scrollDown() {
    if (room) return;
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }

  // --- The room's talk floats around Jack like a brainstorm instead of scrolling: his newest line
  // hangs over his head, yours sits by his feet, older ones drift out to the edges and fade, and
  // faint threads tie him to the two live cards.
  const FLOAT_MARGIN = 16;
  const MAX_COLUMN_PX = 520;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const threads = room ? createThreads() : null;
  let floatFrame = 0;
  let laidOut = false;
  // Scrolling back: how many messages back the spotlight is; the wheel steps a message per this many px.
  const REWIND_STEP_PX = 70;
  const REWIND_DRAG_START_PX = 18;
  // A swipe up this far over the latest message goes on down the page, like a swipe anywhere else.
  const LEAVE_TALK_PX = 70;
  let rewind = 0;
  const nowButton = room ? createNowButton() : null;
  if (room) listenForRewind();

  function createNowButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'room-now';
    button.textContent = t('chat.backToNow');
    button.addEventListener('click', () => { rewind = 0; });
    sheet.append(button);
    return button;
  }

  // Tap a faded older card to bring that moment back into the spotlight; the wheel steps through
  // on desktop; a finger dragged down the cards steps back, up steps forward. The drag only counts
  // once it's clearly vertical, because reaching across the cards for Jack used to rewind by accident.
  function listenForRewind() {
    let drag = null;
    let draggedCard = false;
    // While rewound, the open space beside the cards steers the talk too, so a swipe there doesn't
    // fall through to the page and leave the chat. Jack's third of the screen stays his.
    const steersTalk = (event) => rewind > 0 && event.target.tagName === 'CANVAS'
      && event.clientX > window.innerWidth * 0.33 && event.clientY < form.getBoundingClientRect().top;
    document.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      // The answer chips under the talk count as part of it for swiping.
      const card = event.target.closest?.('#chat .log > *, #chat .quick');
      // A long answer with its own scroll takes the finger to scroll itself, not to rewind.
      if (card?.classList.contains('overflows')) {
        card.readByHand = true;
        return;
      }
      if (!card && !steersTalk(event)) return;
      if (!card) event.stopPropagation();
      drag = { id: event.pointerId, card, x: event.clientX, y: event.clientY, lastY: event.clientY, carry: 0, active: false, atPresent: rewind === 0 };
    }, true);
    document.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        if (Math.abs(dy) < REWIND_DRAG_START_PX || Math.abs(dy) < Math.abs(dx) * 1.5) return;
        drag.active = true;
        drag.lastY = event.clientY;
        // The card slides away as the talk rewinds; capture keeps the finger's moves coming.
        drag.card?.setPointerCapture?.(event.pointerId);
      }
      if (drag.atPresent && dy < -LEAVE_TALK_PX) {
        if (drag.card) draggedCard = true;
        drag = null;
        document.dispatchEvent(new CustomEvent('chat:rest'));
        return;
      }
      drag.carry += event.clientY - drag.lastY;
      drag.lastY = event.clientY;
      const steps = Math.trunc(drag.carry / REWIND_STEP_PX);
      if (!steps) return;
      drag.carry -= steps * REWIND_STEP_PX;
      if (steps > 0 && rewind >= maxRewind()) {
        drag.pastStart = (drag.pastStart ?? 0) + steps * REWIND_STEP_PX;
        if (drag.pastStart > LEAVE_TALK_PX) {
          if (drag.card) draggedCard = true;
          drag = null;
          leaveToBox();
        }
        return;
      }
      rewind = Math.max(0, rewind + steps);
    }, true);
    const endDrag = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.active && drag.card) draggedCard = true;
      drag = null;
    };
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);
    log.addEventListener('click', (event) => {
      if (draggedCard) {
        draggedCard = false;
        return;
      }
      const card = event.target.closest('#chat .log > *');
      if (!card) return;
      const items = [...log.children].filter((item) => !item.classList.contains('typing'));
      const index = items.indexOf(card);
      const presentEnd = items.length - 1 - rewind;
      if (index >= 0 && index < presentEnd) rewind = items.length - 1 - index;
    });
    // Pulling down past the first message goes back up the page to the box, the way it came in.
    function maxRewind() {
      return Math.max(0, [...log.children].filter((item) => !item.classList.contains('typing')).length - 1);
    }
    function leaveToBox() {
      rewind = 0;
      wheelCarry = 0;
      document.dispatchEvent(new CustomEvent('chat:back'));
    }
    let wheelCarry = 0;
    log.addEventListener('wheel', (event) => {
      const long = event.target.closest?.('#chat .log > .overflows');
      if (long) {
        long.readByHand = true;
        const canScroll = event.deltaY < 0 ? long.scrollTop > 0 : long.scrollTop + long.clientHeight < long.scrollHeight - 1;
        if (canScroll) return;
      }
      wheelCarry -= event.deltaY;
      const steps = Math.trunc(wheelCarry / REWIND_STEP_PX);
      if (!steps) return;
      wheelCarry -= steps * REWIND_STEP_PX;
      if (steps > 0 && rewind >= maxRewind()) {
        leaveToBox();
        return;
      }
      rewind = Math.max(0, rewind + steps);
    }, { passive: true });
    // iOS ignores overscroll-behavior on a card once the keyboard is up: a swipe past the end of a
    // long answer bounced it into empty space, then carried on to the page and left the chat.
    let lastTouchY = 0;
    log.addEventListener('touchstart', (event) => { lastTouchY = event.touches[0].clientY; }, { passive: true });
    log.addEventListener('touchmove', (event) => {
      const y = event.touches[0].clientY;
      const down = y > lastTouchY;
      lastTouchY = y;
      const long = event.target.closest?.('#chat .log > .overflows');
      if (!long) return;
      const atTop = long.scrollTop <= 0;
      const atEnd = long.scrollTop + long.clientHeight >= long.scrollHeight - 1;
      if ((atTop && down) || (atEnd && !down)) event.preventDefault();
    }, { passive: false });
  }


  function createThreads() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('threads');
    svg.setAttribute('aria-hidden', 'true');
    const strands = {};
    for (const name of ['jack', 'you', 'link']) {
      const line = document.createElementNS(SVG_NS, 'path');
      const spark = document.createElementNS(SVG_NS, 'path');
      line.classList.add('thread');
      spark.classList.add('spark');
      svg.append(line, spark);
      strands[name] = { line, spark, d: '' };
    }
    sheet.insertBefore(svg, log);
    return strands;
  }

  function drawThread(strand, from, to) {
    const d = to
      ? `M${from.x.toFixed(1)} ${from.y.toFixed(1)} C${from.x.toFixed(1)} ${((from.y + to.y) / 2).toFixed(1)} ${to.x.toFixed(1)} ${((from.y + to.y) / 2).toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
      : '';
    if (d === strand.d) return;
    strand.d = d;
    strand.line.setAttribute('d', d);
    strand.spark.setAttribute('d', d);
  }

  function placeFloating(element, x, y, scale, opacity, blur) {
    // The first placement lands in place: gliding there from nowhere flashed it across the screen.
    if (!element.dataset.placed) {
      element.dataset.placed = '1';
      element.classList.add('no-glide');
      requestAnimationFrame(() => requestAnimationFrame(() => element.classList.remove('no-glide')));
    }
    element.style.setProperty('--fx', `${x.toFixed(1)}px`);
    element.style.setProperty('--fy', `${y.toFixed(1)}px`);
    element.style.setProperty('--fs', scale.toFixed(3));
    element.style.setProperty('--fo', opacity.toFixed(2));
    element.style.setProperty('--fb', `${blur}px`);
  }

  function readPx(style, name, fallback) {
    const value = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  }

  function arrangeFloating() {
    const style = getComputedStyle(document.documentElement);
    const width = sheet.clientWidth;
    const height = sheet.clientHeight;
    const sheetTop = sheet.getBoundingClientRect().top;
    // main.js publishes where Jack stands on screen, in the same visual-viewport pixels as the sheet.
    const head = readPx(style, '--room-jack-head', height * 0.32);
    const feet = readPx(style, '--room-jack-feet', height * 0.6);
    const jackX = readPx(style, '--jack-x', width / 2);
    const status = sheet.querySelector('.room-status');
    const top = (status ? status.getBoundingClientRect().bottom - sheetTop : 56) + 10;
    const floor = height - FLOAT_MARGIN;
    const items = [...log.children].filter((item) => !item.classList.contains('typing'));
    // Rewound: the newest `rewind` cards have lifted away, so "now" is that many messages back.
    rewind = Math.min(rewind, Math.max(0, items.length - 1));
    const present = items.slice(0, items.length - rewind);
    const later = items.slice(items.length - rewind);
    const latestJack = present.findLast((item) => !item.classList.contains('you'));
    // Your turn: the reply box itself is the card in your spot, and your last message steps back.
    const drafting = !busy && !form.hidden && rewind === 0;
    form.classList.toggle('resting', !drafting);
    nowButton.classList.toggle('shown', rewind > 0);
    // Below his line only goes what came after it: your reply card, or a message he's still answering.
    // An earlier one of yours stacks above with the rest, so top to bottom always reads in order.
    const lastYours = present.findLast((item) => item.classList.contains('you'));
    const yoursIsNewer = lastYours && present.indexOf(lastYours) > present.indexOf(latestJack);
    const latestYou = drafting ? form : yoursIsNewer ? lastYours : null;
    // Jack stands in the left third (main.js), so the talk runs down the right beside him: his line
    // by his head, yours by his chest with the pills under it, older lines rising away above.
    const columnX = Math.min(jackX + 28, width * 0.45);
    // On wide screens the talk stays a readable column beside Jack instead of stretching to the far edge.
    const columnW = Math.min(width - FLOAT_MARGIN - columnX, MAX_COLUMN_PX);
    const columnRight = columnX + columnW;
    const chin = { x: jackX + 16, y: head + (feet - head) * 0.22 };
    const chest = { x: jackX + 26, y: head + (feet - head) * 0.6 };
    for (const item of [latestJack, latestYou, quick]) if (item) item.style.maxWidth = `${columnW}px`;

    // The calendar, once it's up, takes the stage: a big card over the room with Jack behind it.
    const calendar = present.at(-1)?.classList.contains('calendly') ? present.at(-1) : null;
    if (calendar) {
      // It also counts as Jack's latest card above, which capped it to the narrow talk column.
      calendar.style.maxWidth = 'none';
      calendar.style.width = `${width - FLOAT_MARGIN * 2}px`;
      calendar.style.height = `${Math.max(320, floor - top)}px`;
      placeFloating(calendar, FLOAT_MARGIN, top, 1, 1, 0);
      present.slice(0, -1).forEach((item) => placeFloating(item, item.classList.contains('you') ? width : -item.offsetWidth, top, 0.6, 0, 6));
      drawThread(threads.jack, chin, null);
      drawThread(threads.you, chest, null);
      drawThread(threads.link, chin, null);
      laidOut = true;
      return;
    }

    let jackEnd = null;
    let spotlightTop = head;
    let jackBottom = head;
    if (latestJack) {
      // A long answer can't run under your card or off the screen: it gets a scroll of its own.
      // Room for your card and the answer pills under it, or a Book a call pill ends up off screen.
      const pills = quick.hidden ? 0 : quick.offsetHeight + 12;
      const roomBelow = (latestYou ? latestYou.offsetHeight + 16 : 0) + pills;
      latestJack.style.maxHeight = `${Math.max(120, floor - top - roomBelow)}px`;
      latestJack.classList.toggle('overflows', latestJack.scrollHeight > latestJack.clientHeight + 2);
      if (latestJack.classList.contains('overflows')) followWriting(latestJack);
      const h = latestJack.offsetHeight;
      const y = Math.max(top, Math.min(chin.y - h * 0.75, floor - roomBelow - h));
      placeFloating(latestJack, columnX, y, 1, 1, 0);
      jackEnd = { x: columnX + 8, y: y + h * 0.78 };
      spotlightTop = y;
      jackBottom = y + h;
    }
    let youEnd = null;
    if (latestYou) {
      const w = latestYou.offsetWidth;
      const h = latestYou.offsetHeight;
      const x = columnRight - w;
      let y = Math.max(jackBottom + 16, chest.y - h * 0.5);
      const pills = quick.hidden ? 0 : quick.offsetHeight + 12;
      if (y + h + pills > floor) y = Math.max(jackBottom + 16, floor - h - pills);
      if (y + h > floor) y = Math.max(top, floor - h);
      placeFloating(latestYou, x, y, 1, 1, 0);
      youEnd = { x, y: y + h * 0.5 };
      if (!quick.hidden) placeChips(columnX, y, columnW, h, floor);
    } else if (!quick.hidden) {
      placeChips(columnX, jackBottom + 16, columnW, 0, floor);
    }
    if (rewind > 0) {
      quick.classList.add('tucked');
      placeFloating(quick, FLOAT_MARGIN, floor, 0.9, 0, 4);
    }
    if (!drafting) placeFloating(form, columnRight - form.offsetWidth, floor - form.offsetHeight, 0.85, 0, 6);

    // Time reads top to bottom, like any chat: older lines stack upward above his newest one, each a
    // little smaller and fainter (his to the left, yours to the right), fading out near the top.
    let ceiling = spotlightTop - 12;
    present.filter((item) => item !== latestJack && item !== latestYou).reverse().forEach((item, rank) => {
      const mine = item.classList.contains('you');
      item.style.maxWidth = `${columnW}px`;
      const w = item.offsetWidth;
      const h = item.offsetHeight;
      const scale = [0.82, 0.7, 0.6][rank] ?? 0.52;
      const y = ceiling - h * scale;
      ceiling = y - 10;
      const visible = y > top - h * scale * 0.35;
      const opacity = visible ? ([0.62, 0.32, 0.14][rank] ?? 0) : 0;
      const blur = [0.3, 1.2, 2.5][rank] ?? 4;
      const x = mine ? columnRight - w * scale : Math.max(FLOAT_MARGIN, columnX - 24);
      placeFloating(item, x, y, scale, opacity, blur);
    });
    // Rewound: the newer cards sink below the screen (the future is further down), ready to rise
    // back into place when you return.
    later.forEach((item, index) => {
      const w = item.offsetWidth;
      const mine = item.classList.contains('you');
      const x = mine ? columnRight - w : columnX;
      placeFloating(item, x, floor + 30 + index * 24, 0.9, 0, 6);
    });
    drawThread(threads.jack, chin, jackEnd);
    drawThread(threads.you, chest, youEnd);
    // When his line builds on something you said earlier, a thread ties it back to that card.
    const linked = latestJack && threadTo.get(latestJack);
    let linkFrom = null;
    let linkTo = null;
    if (linked && present.includes(linked) && linked !== latestYou && parseFloat(linked.style.getPropertyValue('--fo')) > 0.1) {
      const card = latestJack.getBoundingClientRect();
      const target = linked.getBoundingClientRect();
      const toRight = target.left + target.width / 2 > card.left + card.width / 2;
      linkFrom = { x: (toRight ? card.right - 18 : card.left + 18), y: card.top - sheetTop + 6 };
      linkTo = { x: target.left + target.width / 2, y: target.bottom - sheetTop - 4 };
    }
    drawThread(threads.link, linkFrom ?? chin, linkTo);
    laidOut = true;
  }

  // While a long answer is still writing out, its scroll keeps the newest words in view, until
  // they scroll it themselves.
  function followWriting(item) {
    if (item.readByHand || !item.writeStart) return;
    const words = item.querySelectorAll('.word');
    const index = Math.min(words.length - 1, Math.floor((performance.now() - item.writeStart) / WORD_MS));
    if (index < 0) return;
    const word = words[index];
    const target = word.offsetTop + word.offsetHeight - item.clientHeight + 12;
    if (target > item.scrollTop) item.scrollTop = target;
    if (index === words.length - 1) item.writeStart = 0;
  }

  // The answer pills float as a loose cluster under your card, or above it when the keyboard
  // leaves no room below.
  function placeChips(columnX, cardY, columnW, cardH, floor) {
    quick.style.width = `${columnW}px`;
    const h = quick.offsetHeight;
    const y = cardY + cardH + 12;
    // No room under your card (the keyboard is up): you're typing anyway, so the pills tuck away
    // rather than landing on top of Jack's line.
    const fits = y + h <= floor;
    quick.classList.toggle('tucked', !fits);
    placeFloating(quick, columnX, fits ? y : cardY + cardH * 0.5, fits ? 1 : 0.9, fits ? 1 : 0, fits ? 0 : 4);
  }


  function floatLoop() {
    arrangeFloating();
    floatFrame = requestAnimationFrame(floatLoop);
  }

  // `say` rebuilds the line in the current language, so a language switch can retell it; lines
  // without one (what the visitor typed, live replies) stay as they were said.
  function bubble(text, from, say = null) {
    const item = document.createElement('p');
    item.className = `bubble ${from}`;
    if (say) item.say = say;
    if (room && from === 'jack' && text) writeOut(item, text);
    else item.textContent = text;
    log.append(item);
    if (room) {
      rewind = 0;
      surface(item, from === 'you');
    }
    scrollDown();
    if (from === 'jack' || from === 'you') {
      if (text) transcript.push({ from, text });
      if (text) saveChat();
      if (from === 'jack') sounds?.messageIn?.();
      else sounds?.messageOut?.();
      document.dispatchEvent(new CustomEvent('chat:message', { detail: { from, element: item } }));
    }
    return item;
  }

  // His words appear a few at a time. Every word is laid out from the start (just invisible), so the
  // card is its full size at once and the floating layout doesn't jump as it fills in.
  function writeOut(item, text) {
    const words = text.split(/(\s+)/);
    let shown = 0;
    for (const part of words) {
      if (/^\s+$/.test(part)) {
        item.append(part);
        continue;
      }
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = part;
      word.style.transitionDelay = `${shown * WORD_MS}ms`;
      item.append(word);
      shown += 1;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      item.classList.add('writing');
      item.writeStart = performance.now();
    }));
  }

  // A new card starts where it comes from (yours from the reply box, his out of Jack) and the
  // float loop carries it to its place.
  function surface(item, mine) {
    // Until the room has been laid out once there's nowhere sensible to rise from.
    if (!laidOut) return;
    // Yours starts exactly where the reply card is, so the card seems to become the message.
    if (mine && !form.hidden) {
      const formStyle = form.style;
      placeFloating(item, parseFloat(formStyle.getPropertyValue('--fx')) || 0, parseFloat(formStyle.getPropertyValue('--fy')) || 0, 1, 1, 0);
      return;
    }
    const style = getComputedStyle(document.documentElement);
    const width = sheet.clientWidth;
    const startX = mine ? width - FLOAT_MARGIN - item.offsetWidth : readPx(style, '--jack-x', width / 2) - item.offsetWidth / 2;
    const startY = mine ? sheet.clientHeight - 120 : readPx(style, '--room-jack-head', sheet.clientHeight * 0.32) + 30;
    placeFloating(item, startX, startY, 0.6, 0, 8);
  }

  // --- The plan: everything they tell Jack lands on one card, with the numbers he worked out. It
  // goes to Keani whether or not they book: a warm follow-up, or the prep sheet for the call.
  const PLAN_LINES = ['name', 'contact', 'who', 'idea', 'kind', 'problem', 'callsPerDay', 'missedCallsPerWeek', 'avgJobValue', 'adminHoursPerWeek'];
  const plan = { id: planId(), name: '', contact: '', who: '', site: '', idea: '', booked: false, estimate: null };
  const planUi = room ? createPlanCard() : null;
  let planSaveTimer = 0;
  let planPeekTimer = 0;
  let offeredSummary = null;
  let lastFinalPlan = '';

  function planId() {
    const random = crypto.getRandomValues(new Uint32Array(2));
    return `${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
  }

  function createPlanCard() {
    const wrap = document.createElement('div');
    wrap.className = 'room-plan';
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'room-plan-tab';
    tab.setAttribute('aria-expanded', 'false');
    tab.innerHTML = '<i></i><span></span><span class="meter"><span></span></span><b>0</b>';
    tab.querySelector('span').textContent = t('plan.tab');
    tab.setAttribute('aria-label', t('plan.your'));
    const panel = document.createElement('div');
    panel.className = 'room-plan-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', t('plan.your'));
    tab.addEventListener('click', () => {
      // A tap while it's peeking keeps it open instead of shutting it on them.
      if (wrap.classList.contains('peeking')) {
        wrap.classList.remove('peeking');
        clearTimeout(planPeekTimer);
        return;
      }
      togglePlan();
    });
    wrap.append(tab, panel);
    sheet.append(wrap);
    // The room hides the page's own cues while chatting, so this is the way on to the rest of the site.
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'room-more';
    more.textContent = t('chat.seeRest');
    more.addEventListener('click', () => document.dispatchEvent(new CustomEvent('chat:rest')));
    onLangChange(() => retext(more, t('chat.seeRest')));
    sheet.append(more);
    return { wrap, tab, panel, count: tab.querySelector('b'), meter: tab.querySelector('.meter span'), shown: null, peeked: false };
  }

  function togglePlan(open = !planUi.wrap.classList.contains('open')) {
    planUi.wrap.classList.toggle('open', open);
    planUi.tab.setAttribute('aria-expanded', String(open));
  }

  // The plan's lines in the visitor's language for the card; Keani's copy is always English.
  function planRows(forLang = currentLang()) {
    const say = (key, vars) => t(key, vars, forLang);
    if (plan.forgotten) return [[say('plan.next'), say('plan.nextForgotten')]];
    const facts = { ...mock.slots, name: plan.name, contact: plan.contact, who: plan.who, idea: plan.idea };
    const rows = [];
    for (const key of PLAN_LINES) {
      const value = facts[key];
      if (value === null || value === undefined || value === '') continue;
      // For someone starting out, the problem line is what's held them back.
      const label = say(key === 'problem' && plan.who === 'starting' ? 'plan.blocker' : `plan.${key}`);
      if (key === 'avgJobValue') rows.push([label, say('money.about', { amount: moneyRange([value, value]) })]);
      else if (key === 'adminHoursPerWeek') rows.push([label, say('money.hours', { hours: value })]);
      else if (key === 'kind') rows.push([label, say(`kind.${value}`)]);
      else if (key === 'who') rows.push([label, say(`who.${value}`)]);
      else rows.push([label, String(value)]);
    }
    if (facts.phone === false) rows.push([say('plan.phone'), say('plan.phoneNone')]);
    const result = plan.estimate;
    if (result) {
      if (result.custom) rows.push([say('plan.plan'), say('est.customLine', { amount: moneyRange(result.monthly) })]);
      else rows.push([say('plan.plan'), `${result.plan}, ${say(`role.${result.planId}`)} · ${say('money.perMonth', { amount: moneyRange(result.monthly) })}`]);
      if (!result.custom) rows.push([say('plan.paidAhead'), say('money.ahead', { quarterly: moneyRange(result.quarterlyMonthly), yearly: moneyRange(result.yearlyMonthly) })]);
      rows.push([say('plan.setup'), say('money.setup', { amount: moneyRange([result.setupFrom, result.setupFrom]) })]);
      if (result.nearCap) rows.push([say('plan.stepUp'), say('est.pastCap', { calls: result.maxCallsPerDay })]);
      if (result.recoveredMonthly) rows.push([say('plan.winBack'), say('money.rough', { amount: moneyRange(result.recoveredMonthly) })]);
      if (result.hoursBackMonthly) rows.push([say('plan.timeBack'), say('money.hoursMonth', { hours: result.hoursBackMonthly })]);
    }
    rows.push([say('plan.next'), say(plan.booked ? 'plan.nextBooked' : 'plan.nextFollow')]);
    return rows;
  }

  function renderPlan() {
    if (!planUi) return;
    const rows = planRows();
    planUi.panel.replaceChildren();
    const title = document.createElement('p');
    title.className = 'room-plan-title';
    title.textContent = plan.name ? t('plan.whose', { first: plan.name.split(' ')[0] }) : t('plan.your');
    planUi.panel.append(title);
    // Lines that are new or changed since the card last drew get a glow, so it reads as being built.
    const english = planRows('en').map(([label, value]) => `${label}|${value}`);
    const before = planUi.shown;
    planUi.shown = new Set(english);
    rows.forEach(([label, value], i) => {
      const row = document.createElement('div');
      if (before && !before.has(english[i])) row.className = 'fresh';
      const name = document.createElement('span');
      const amount = document.createElement('strong');
      name.textContent = label;
      amount.textContent = value;
      row.append(name, amount);
      planUi.panel.append(row);
    });
    const note = document.createElement('p');
    note.className = 'room-plan-note';
    note.textContent = t(plan.estimate ? 'plan.noteReal' : 'plan.noteEmpty');
    planUi.panel.append(note);
    planUi.count.textContent = String(rows.length - 1);
    planUi.meter.style.width = `${Math.min(1, (rows.length - 1) / PLAN_FULL_AT) * 100}%`;
  }

  // The first fact to land opens the card for a moment so people see what the tab is, then it folds back.
  function peekPlan() {
    if (planUi.peeked || planUi.wrap.classList.contains('open')) return;
    planUi.peeked = true;
    planPeekTimer = setTimeout(() => {
      planUi.wrap.classList.add('peeking');
      togglePlan(true);
      planPeekTimer = setTimeout(() => {
        if (!planUi.wrap.classList.contains('peeking')) return;
        planUi.wrap.classList.remove('peeking');
        togglePlan(false);
      }, PLAN_PEEK_MS);
    }, PLAN_SPARK_MS);
  }

  // A new fact flies from the card that said it up into the plan tab, which glows as it lands.
  function addToPlan(fromItem, label) {
    renderPlan();
    savePlan();
    if (!planUi) return;
    planUi.tab.classList.remove('landed');
    void planUi.tab.offsetWidth;
    planUi.tab.classList.add('landed');
    if (label) peekPlan();
    if (!fromItem || !label || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = fromItem.getBoundingClientRect();
    const to = planUi.tab.getBoundingClientRect();
    const spark = document.createElement('span');
    spark.className = 'plan-spark';
    spark.textContent = label;
    document.body.append(spark);
    const startX = from.left + from.width / 2;
    const startY = from.top + from.height / 2;
    spark.animate([
      { transform: `translate(${startX}px, ${startY}px) translate(-50%, -50%) scale(1)`, opacity: 0 },
      { transform: `translate(${startX}px, ${startY - 30}px) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${to.left + to.width / 2}px, ${to.top + to.height / 2}px) translate(-50%, -50%) scale(0.4)`, opacity: 0.2 },
    ], { duration: PLAN_SPARK_MS, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }).finished.then(() => spark.remove());
  }

  // Which slots this answer filled: they go on the plan, flying up from the card that said them.
  function noteAnswers(before, yours) {
    const after = mock.slots;
    for (const key of PLAN_LINES) {
      if (before[key] === after[key] || after[key] === null) continue;
      if (yours) answerFor.set(key, yours);
      const value = key === 'kind' ? t(`kind.${after[key]}`) : after[key];
      addToPlan(yours, `${t(`plan.${key}`).toLowerCase()} · ${value}`);
    }
  }

  function savePlan(soon = false) {
    if (!plan.contact || plan.forgotten) return;
    clearTimeout(planSaveTimer);
    const body = (final) => {
      const { topic, ...facts } = mock.slots;
      return JSON.stringify({ id: plan.id, plan: Object.fromEntries(planRows('en')), facts, booked: plan.booked, lang: currentLang(), transcript, final });
    };
    if (soon) {
      // A final save emails Keani, so only send one when something changed since the last.
      const latest = body(true);
      if (latest === lastFinalPlan) return;
      lastFinalPlan = latest;
      navigator.sendBeacon?.('/api/plan', new Blob([latest], { type: 'application/json' }));
      return;
    }
    planSaveTimer = setTimeout(() => {
      fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body(false), keepalive: true }).catch(() => {});
    }, PLAN_SAVE_DELAY_MS);
  }
  // Leaving mid-chat still gets the latest plan to Keani. Phones often skip pagehide when someone
  // switches apps, so going to the background counts too.
  window.addEventListener('pagehide', () => savePlan(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') savePlan(true);
  });

  // Their name, then how to reach them, before the conversation proper.
  const transcript = [];
  async function introduce(text) {
    busy = true;
    const yours = bubble(text, 'you');
    showChips();
    clearField();
    let reply;
    if (stage === 'name' && FILLER.test(text)) {
      reply = () => t('chat.nameAgain');
    } else if (stage === 'name') {
      plan.name = text.replace(/[^\p{L}\p{M}' .-]/gu, '').trim().slice(0, 40) || text.slice(0, 40);
      addToPlan(yours, `${t('plan.name').toLowerCase()} · ${plan.name}`);
      stage = 'contact';
      const first = plan.name.split(' ')[0];
      reply = () => t('chat.askContact', { first });
    } else if (stage === 'contact' && (EMAIL.test(text) || isPhone(text))) {
      plan.contact = text;
      addToPlan(yours, `${t('plan.contact').toLowerCase()} · ${text}`);
      stage = 'chat';
      const first = plan.name.split(' ')[0];
      const q = resumeQuestion;
      reply = () => (q ? t('chat.contactSavedBackTo', { first, q }) : t('chat.contactSaved', { first }));
    } else if (stage === 'who') {
      // The chip text in either language, or their own words. Running one solo still counts as running one.
      const isChip = (key) => text === t(key, {}, 'en') || text === t(key, {}, 'es');
      const starting = isChip('chip.whoStart') || (!isChip('chip.whoBiz') && STARTING.test(text));
      const business = isChip('chip.whoBiz') || (!starting && !text.endsWith('?') && BUSINESS.test(text));
      if (!starting && !business) return whoAgain();
      plan.who = starting ? 'starting' : 'business';
      if (starting) mock.startingOut();
      addToPlan(yours, `${t('plan.who').toLowerCase()} · ${t(`who.${plan.who}`)}`);
      stage = 'chat';
      reply = () => t(starting ? 'chat.askIdea' : 'chat.askProblem');
    } else {
      reply = () => t('chat.contactAgain');
    }
    setThinking(true);
    await wait(MIN_TYPING_MS);
    setThinking(false);
    bubble(reply(), 'jack', reply);
    busy = false;
    setReplyField();
    if (stage === 'who') showChips(WHO_CHIPS);
    if (stage === 'name' || stage === 'contact') showChips(['chip.skipName']);
    if (stage === 'chat' && plan.contact) showChips(resumeChips);
    else if (stage === 'chat') showChips(plan.who === 'starting' ? STARTER_CHIPS : BUSINESS_CHIPS);
  }

  // The reply card's hint and autofill follow what Jack just asked for.
  function setReplyField() {
    // A plain text field with the email keyboard: a type="email" field would refuse a phone number.
    const asks = { name: ['field.name', 'given-name', 'text'], contact: ['field.contact', 'email', 'email'], who: ['field.chat', 'off', 'text'], site: ['field.chat', 'off', 'text'], chat: ['field.chat', 'off', 'text'] }[stage];
    mainField.placeholder = t(asks[0] === 'field.chat' && !quick.hidden ? 'field.orOwn' : asks[0]);
    mainField.autocomplete = asks[1];
    mainField.inputMode = asks[2];
  }

  function setThinking(on) {
    document.body.classList.toggle('jack-thinking', on);
    sounds?.thinking?.(on);
    document.dispatchEvent(new CustomEvent('chat:thinking', { detail: { on } }));
  }

  function showChips(chips = []) {
    offeredSummary = null;
    quick.replaceChildren();
    quick.hidden = chips.length === 0;
    // Chips are string keys (or free text from a live reply), sent in whatever language is showing.
    for (const key of chips) quick.append(chipButton(key));
    // With choices showing, the box says you can still write your own; people took the choices as the only way in.
    if ((stage === 'chat' || stage === 'who') && !mainField.disabled && !form.classList.contains('two')) {
      mainField.placeholder = t(chips.length ? 'field.orOwn' : 'field.chat');
    }
    // The chips take height from the messages, so the newest one would end up half under them.
    if (chips.length) requestAnimationFrame(scrollDown);
    saveChat();
  }

  // A reload cuts off Jack's reply mid-fetch and the fallback answer would get saved in its place.
  let leaving = false;
  // A tel: or mailto: link fires beforeunload without leaving, so saving picks back up after a beat.
  window.addEventListener('beforeunload', () => {
    leaving = true;
    setTimeout(() => { leaving = false; }, 1500);
  });
  window.addEventListener('pagehide', () => { leaving = true; });
  window.addEventListener('pageshow', () => { leaving = false; });

  function saveChat() {
    if (!room || !started || leaving) return;
    try {
      if (plan.forgotten) {
        sessionStorage.removeItem(SAVED_CHAT_KEY);
        return;
      }
      sessionStorage.setItem(SAVED_CHAT_KEY, JSON.stringify({
        at: Date.now(), lines: transcript, history, plan, slots: mock.slots, stage, askedName, jackTurns,
        resumeQuestion, resumeChips, chips: [...quick.children].map((chip) => chip.dataset.key),
        offer: offeredSummary, locked, lastFinalPlan, mode,
      }));
    } catch {
      // Private mode or a full store: the chat just won't survive a reload.
    }
  }

  // Lines come back as they were said, without the write-out; a message they sent that Jack never
  // got to answer goes back into the box for them to send again.
  function restoreChat(saved) {
    let lines = saved.lines;
    let said = saved.history;
    let unsent = '';
    if (lines.at(-1)?.from === 'you') {
      unsent = lines.at(-1).text;
      lines = lines.slice(0, -1);
      if (said.at(-1)?.role === 'user') said = said.slice(0, -1);
    }
    for (const { from, text } of lines) {
      const item = document.createElement('p');
      item.className = `bubble ${from}`;
      item.textContent = text;
      log.append(item);
      transcript.push({ from, text });
      if (from === 'jack' && text.split(/\s+/).length >= COPY_MIN_WORDS) addCopyButton(item, text);
    }
    history.push(...said);
    Object.assign(plan, saved.plan);
    mock.restore(saved.slots);
    if (plan.who === 'starting') mock.startingOut();
    ({ stage, askedName, jackTurns, resumeQuestion, resumeChips, lastFinalPlan, mode } = saved);
    planUi.peeked = true;
    renderPlan();
    if (saved.locked) {
      lockChat();
      return;
    }
    showTextReply();
    setReplyField();
    if (saved.offer) offerBooking(saved.offer);
    else showChips(saved.chips);
    if (unsent) {
      mainField.value = unsent;
      fitField();
    }
  }

  function chipButton(key) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.dataset.key = key;
    chip.textContent = t(key);
    if (key === CORNER_CHIP || key === REST_CHIP) {
      chip.className = key === CORNER_CHIP ? 'corner-chip' : 'rest-chip';
      chip.addEventListener('click', () => document.dispatchEvent(new CustomEvent(key === CORNER_CHIP ? 'chat:corner' : 'chat:rest')));
    } else chip.addEventListener('click', () => send(chip.textContent));
    return chip;
  }

  function showTextReply() {
    form.hidden = false;
    form.classList.remove('two');
    secondField.hidden = true;
    clearField();
    mainField.placeholder = t('field.chat');
    mainField.autocomplete = 'off';
    // In the room it opens by itself, and a keyboard jumping up uninvited would cover Jack.
    if (!room) mainField.focus({ preventScroll: true });
  }

  function estimateCard(result) {
    const card = document.createElement('div');
    card.className = 'estimate';
    // Only real plan prices, and comparisons stated as facts rather than promised savings.
    const rows = () => {
      const list = [
        [t('plan.plan'), result.custom ? t('est.custom') : `${result.plan}, ${t(`role.${result.planId}`)}`],
        [t('est.monthly'), result.custom ? t('est.from', { amount: moneyRange(result.monthly) }) : moneyRange(result.monthly)],
        [t('est.yearly'), t('money.perMonth', { amount: moneyRange(result.yearlyMonthly) })],
        [t('plan.setup'), t('money.setup', { amount: moneyRange([result.setupFrom, result.setupFrom]) })],
      ].filter(([label]) => !(result.custom && label === t('est.yearly')));
      if (result.nearCap) list.push([t('plan.stepUp'), t('est.pastCap', { calls: result.maxCallsPerDay })]);
      if (result.founding) list.push([t('est.founding'), t('est.foundingLine', { spots: result.founding.spotsLeft, setup: `$${result.founding.setup}`, monthly: `$${result.founding.monthly}` })]);
      if (!result.custom) list.push([t('est.or'), t('est.orLine', { plan: result.alternative.plan, role: t(`role.${result.alternative.id}`), monthly: moneyRange(result.alternative.monthly), setup: `$${result.alternative.setup.toLocaleString('en-US')}` })]);
      if (result.recoveredMonthly) list.push([t('plan.winBack'), t('money.rough', { amount: moneyRange(result.recoveredMonthly) })]);
      if (result.hoursBackMonthly) list.push([t('est.paperwork'), t('money.hoursMonth', { hours: result.hoursBackMonthly })]);
      if (result.vsCurrentHelp) list.push([t('est.helpNow'), t('money.perMonth', { amount: moneyRange([result.vsCurrentHelp.currentMonthly, result.vsCurrentHelp.currentMonthly]) })]);
      else list.push([t('est.hire'), t('money.about', { amount: t('money.perMonth', { amount: moneyRange(result.vsPartTimeHire.hireMonthly) }) })]);
      return list;
    };
    const cells = [];
    for (const [label, value] of rows()) {
      const row = document.createElement('div');
      const name = document.createElement('span');
      const amount = document.createElement('strong');
      name.textContent = label;
      amount.textContent = value;
      cells.push([name, amount]);
      row.append(name, amount);
      card.append(row);
    }
    const note = document.createElement('p');
    note.textContent = t('est.note');
    card.append(note);
    card.retell = () => {
      rows().forEach(([label, value], index) => {
        retext(cells[index][0], label, staggerFor(cells[index][0]));
        retext(cells[index][1], value, staggerFor(cells[index][1]));
      });
      retext(note, t('est.note'), staggerFor(note));
    };
    log.append(card);
    scrollDown();
  }

  async function think(text, isFirstAnswer) {
    if (mode === 'live') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), LIVE_TIMEOUT_MS);
        const response = await fetch('/api/jack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: history, lang: currentLang(), chatId: chatId(), who: plan.who || 'business', name: plan.name }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (response.ok) {
          const reply = await response.json();
          if (!reply.fallback) return reply;
        }
      } catch {
        // Network trouble or a timeout: the mock keeps the conversation going.
      }
      mode = 'mock';
    }
    return isFirstAnswer ? mock.seedProblem(text) : mock.reply(text);
  }

  let locked = false;

  async function send(raw, isFirstAnswer = false) {
    const text = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (busy || booking || locked || !text) return;
    if ((stage === 'name' || stage === 'contact') && text.endsWith('?')) skipName();
    if ((stage === 'name' || stage === 'contact') && text === t('chip.skipName')) return skipName(true);
    if (FORGET.test(text)) return forgetChat(text);
    if (stage !== 'chat') return introduce(text);
    busy = true;
    const slotsBefore = mock.slots;
    const yours = isFirstAnswer ? null : bubble(text, 'you');
    if (plan.who === 'starting' && !plan.idea) {
      plan.idea = text.slice(0, 80);
      addToPlan(yours, `${t('plan.idea').toLowerCase()} · ${plan.idea}`);
    }
    history.push({ role: 'user', content: text });
    showChips();
    clearField();
    setThinking(true);
    const dots = bubble('', 'jack typing');
    dots.setAttribute('aria-label', t('chat.typing'));
    const [reply] = await Promise.all([think(text, isFirstAnswer), wait(MIN_TYPING_MS)]);
    dots.remove();
    setThinking(false);
    noteAnswers(slotsBefore, yours);
    const line = bubble(reply.text, 'jack', reply.say);
    if (reply.text.split(/\s+/).length >= COPY_MIN_WORDS) addCopyButton(line, reply.text);
    const source = (reply.refers ?? []).map((name) => answerFor.get(name)).find((item) => item && item.isConnected);
    if (source) threadTo.set(line, source);
    history.push({ role: 'assistant', content: reply.text });
    if (reply.estimate) {
      estimateCard(reply.estimate);
      plan.estimate = reply.estimate;
      addToPlan(null);
    }
    busy = false;
    // Two strikes: the chat is done for today. Only the call button stays.
    if (reply.locked) {
      lockChat();
      return;
    }
    if (reply.book) {
      // In the room his answer stays up with a Book a call pill, so they can finish reading (and
      // copy) it; opening the calendar straight over it left people stuck mid-plan.
      if (room) {
        offerBooking(reply.summary || mock.summary);
        mainField.focus({ preventScroll: true });
      } else startBooking(reply.summary || mock.summary);
      return;
    }
    const chips = reply.estimate ? AFTER_PRICE_CHIPS : reply.chips;
    // Once Jack has given a price or pointed to a call, there's a plan worth saving: ask who they are.
    if (room && !plan.contact && !askedName && (reply.estimate || chips?.includes('chip.book') || ++jackTurns >= NAME_AFTER_TURNS)) {
      askedName = true;
      resumeChips = chips ?? [];
      resumeQuestion = lastQuestion(reply.text);
      await askName(line);
      return;
    }
    showChips(chips);
    mainField.focus({ preventScroll: true });
  }

  // A question or an off-topic first answer: Jack answers lightly and asks again, nothing goes on the plan.
  async function whoAgain() {
    setThinking(true);
    await wait(MIN_TYPING_MS);
    setThinking(false);
    bubble(t('chat.whoAgain'), 'jack', () => t('chat.whoAgain'));
    busy = false;
    setReplyField();
    showChips(WHO_CHIPS);
  }

  async function askName(after = null) {
    busy = true;
    showChips();
    // Let his last answer finish writing and be read first, or the ask pushes it up and fades it out.
    if (after) await wait(readingTimeFor(after));
    setThinking(true);
    await wait(MIN_TYPING_MS);
    setThinking(false);
    const ask = resumeQuestion ? 'chat.askNameFirst' : 'chat.askName';
    bubble(t(ask), 'jack', () => t(ask));
    stage = 'name';
    busy = false;
    setReplyField();
    showChips(['chip.skipName']);
  }

  function readingTimeFor(item) {
    const words = item.querySelectorAll('.word').length;
    return words * WORD_MS + Math.min(READ_PAUSE_MS.max, Math.max(READ_PAUSE_MS.min, words * READ_PAUSE_MS.perWord));
  }

  // Nothing more gets saved or sent for this visit, and what was gathered is dropped. A plan that
  // already reached Keani can't be pulled back, so Jack says so instead of pretending.
  async function forgetChat(text) {
    busy = true;
    bubble(text, 'you');
    showChips();
    clearField();
    const alreadySent = Boolean(lastFinalPlan);
    clearTimeout(planSaveTimer);
    Object.assign(plan, { forgotten: true, name: '', contact: '', who: '', idea: '', estimate: null });
    transcript.length = 0;
    history.length = 0;
    renderPlan();
    setThinking(true);
    await wait(MIN_TYPING_MS);
    setThinking(false);
    const line = alreadySent ? 'chat.forgotSent' : 'chat.forgot';
    bubble(t(line), 'jack', () => t(line));
    stage = 'chat';
    busy = false;
    setReplyField();
  }

  // Out loud (they tapped Not now) Jack says so and picks his question back up, or they're left
  // wondering whether to answer the ask or the question before it.
  async function skipName(outLoud = false) {
    stage = 'chat';
    if (outLoud) {
      busy = true;
      bubble(t('chip.skipName'), 'you');
      showChips();
      setThinking(true);
      await wait(MIN_TYPING_MS);
      setThinking(false);
      const q = resumeQuestion;
      const say = () => (q ? t('chat.skippedBackTo', { q }) : t('chat.skipped'));
      bubble(say(), 'jack', say);
      busy = false;
    }
    setReplyField();
    showChips(resumeChips);
  }

  // Drafts and longer answers get a Copy pill once they've written out: the cards take a drag to
  // rewind the talk, so pressing on the text to select it doesn't work.
  function addCopyButton(item, text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-line';
    button.textContent = t('chat.copy');
    item.retell = () => { button.textContent = t(button.classList.contains('done') ? 'chat.copied' : 'chat.copy'); };
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      try {
        await navigator.clipboard.writeText(text);
        button.classList.add('done');
        button.textContent = t('chat.copied');
      } catch {
        button.textContent = t('chat.copyFailed');
      }
    });
    setTimeout(() => {
      if (!item.isConnected) return;
      item.append(button);
      // Scrolled along with the writing, the end of the answer would sit under the pill.
      if (!item.readByHand) item.scrollTop = item.scrollHeight;
    }, item.querySelectorAll('.word').length * WORD_MS + 300);
  }

  // The last sentence of his that asks something, if it's short enough to repeat.
  function lastQuestion(text = '') {
    const question = text.split(/(?<=[.!?])\s+/).findLast((sentence) => sentence.trim().endsWith('?'))?.trim() ?? '';
    return question.length <= 200 ? question : '';
  }

  function lockChat() {
    locked = true;
    window.bcTrack('chat_locked');
    clearField();
    mainField.disabled = true;
    mainField.placeholder = t('field.locked');
    // Jack's last line points to a call, so that stays open: a real customer he misread isn't stuck.
    offerBooking(mock.summary);
  }

  // A lone "Book a call" chip that opens the calendar straight away (send() is shut while locked).
  function offerBooking(summary) {
    showChips();
    offeredSummary = summary;
    const book = document.createElement('button');
    book.type = 'button';
    book.dataset.key = 'chip.book';
    book.textContent = t('chip.book');
    book.addEventListener('click', () => startBooking(summary));
    quick.append(book);
    for (const key of [CORNER_CHIP, REST_CHIP]) quick.append(chipButton(key));
    quick.hidden = false;
    saveChat();
  }

  // The calendar's iframe swallows every touch on a phone, so its own bar is the only way out.
  function closeCalendar(frame) {
    frame.remove();
    const summary = booking?.summary || mock.summary;
    booking = null;
    if (!locked) showTextReply();
    offerBooking(summary);
  }

  function startBooking(summary) {
    booking = { summary, name: '', contact: '' };
    window.bcTrack('booking_started', summary);
    // The room asked who they are up front, so the calendar opens straight away, filled in.
    if (room) {
      booking.name = plan.name;
      booking.contact = plan.contact;
      showChips();
      form.hidden = true;
      embedCalendly();
      return;
    }
    showChips();
    form.hidden = false;
    form.classList.add('two');
    clearField();
    mainField.placeholder = t('field.name');
    // Booking is the one place autofill helps; the chat line keeps it off so iOS hides its bar.
    mainField.autocomplete = 'name';
    secondField.hidden = false;
    secondField.value = '';
    secondField.placeholder = t('field.contact');
    mainField.focus({ preventScroll: true });
  }

  async function embedCalendly() {
    const isEmail = EMAIL.test(booking.contact);
    const params = {
      name: booking.name,
      email: isEmail ? booking.contact : '',
      a1: mock.slots.kind ? t(`kind.${mock.slots.kind}`, {}, 'en') : '',
      a2: booking.summary,
      a3: isEmail ? '' : booking.contact,
      hide_gdpr_banner: '1',
      background_color: '101116',
      text_color: 'f3efe6',
      primary_color: 'f0b46a',
    };
    // Built by hand: URLSearchParams writes spaces as "+", which the widget re-encodes literally.
    const query = Object.entries(params).filter(([, value]) => value)
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
    const url = `${CALENDLY_URL}?${query}`;
    const frame = document.createElement('div');
    frame.className = 'calendly';
    const loading = document.createElement('p');
    loading.className = 'calendly-loading';
    loading.textContent = t('chat.calendarLoading');
    const embed = document.createElement('div');
    embed.className = 'calendly-embed';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'calendly-back';
    back.dataset.key = 'chat.calendarBack';
    back.textContent = t('chat.calendarBack');
    back.addEventListener('click', () => closeCalendar(frame));
    frame.append(back, loading, embed);
    frame.retell = () => { back.textContent = t('chat.calendarBack'); };
    log.append(frame);
    // The rest of the screen under Jack's last line, so the calendar scrolls inside its card and the
    // chat doesn't scroll around it.
    const logStyle = getComputedStyle(log);
    const frameStyle = getComputedStyle(frame);
    const jackLine = frame.previousElementSibling;
    const room = log.clientHeight - parseFloat(logStyle.paddingTop) - parseFloat(logStyle.paddingBottom)
      - parseFloat(frameStyle.marginTop) - parseFloat(frameStyle.marginBottom)
      - (jackLine ? jackLine.offsetHeight + parseFloat(logStyle.rowGap) : 0);
    frame.style.height = `${Math.min(CALENDLY_HEIGHT.max, Math.max(CALENDLY_HEIGHT.min, room))}px`;
    scrollDown();
    const showFrame = () => {
      frame.classList.add('ready');
      window.removeEventListener('message', onCalendlyMessage);
    };
    function onCalendlyMessage(event) {
      if (event.origin === 'https://calendly.com' && String(event.data?.event).startsWith('calendly.')) showFrame();
    }
    // Booked: the plan says so, Keani gets it right away, and Jack confirms.
    window.addEventListener('message', (event) => {
      if (event.origin !== 'https://calendly.com' || event.data?.event !== 'calendly.event_scheduled' || plan.booked) return;
      plan.booked = true;
      addToPlan(null);
      savePlan(true);
      bubble(t('chat.booked'), 'jack', () => t('chat.booked'));
      showChips([CORNER_CHIP, REST_CHIP]);
    });
    window.addEventListener('message', onCalendlyMessage);
    setTimeout(showFrame, CALENDLY_READY_FALLBACK_MS);
    try {
      await loadCalendly();
      window.Calendly.initInlineWidget({ url, parentElement: embed });
    } catch {
      window.removeEventListener('message', onCalendlyMessage);
      // Blocked script (an ad blocker, a flaky network): a plain link still books the call.
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.className = 'cta';
      link.textContent = t('chat.bookingLink');
      frame.replaceWith(link);
    }
  }

  // Switching language retells Jack's scripted lines, the chips, the plan and the field hints; what
  // the visitor typed stays as typed.
  onLangChange(() => {
    for (const item of log.children) {
      if (item.say) retext(item, item.say(), staggerFor(item));
      item.retell?.();
    }
    for (const chip of quick.children) retext(chip, t(chip.dataset.key), staggerFor(chip));
    if (locked) mainField.placeholder = t('field.locked');
    else if (!form.hidden && !booking) setReplyField();
    else if (booking) {
      mainField.placeholder = t('field.name');
      secondField.placeholder = t('field.contact');
    }
    if (planUi) {
      planUi.tab.querySelector('span').textContent = t('plan.tab');
      planUi.tab.setAttribute('aria-label', t('plan.your'));
      planUi.panel.setAttribute('aria-label', t('plan.your'));
      renderPlan();
    }
    retext(nowButton, t('chat.backToNow'));
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!booking) {
      send(mainField.value);
      return;
    }
    if (booking.name) return;
    const name = mainField.value.trim();
    const contact = secondField.value.trim();
    if (!name) {
      mainField.focus();
      return;
    }
    if (!EMAIL.test(contact) && !isPhone(contact)) {
      secondField.focus();
      secondField.setCustomValidity(t('chat.contactInvalid'));
      secondField.reportValidity();
      return;
    }
    booking.name = name;
    booking.contact = contact;
    bubble(`${name} · ${contact}`, 'you');
    form.hidden = true;
    const first = name.split(' ')[0];
    bubble(t('chat.pickTime', { first }), 'jack', () => t('chat.pickTime', { first }));
    embedCalendly();
  });
  secondField.addEventListener('input', () => secondField.setCustomValidity(''));

  // Return sends, like the one-line box it replaced; Shift+Return still makes a new line.
  mainField.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  mainField.addEventListener('input', fitField);

  function fitField() {
    mainField.style.height = '';
    if (mainField.value) mainField.style.height = `${mainField.scrollHeight}px`;
  }

  function clearField() {
    mainField.value = '';
    fitField();
  }

  // iOS keeps fixed elements under the keyboard; pin the sheet to the visible viewport instead.
  // --kb (keyboard height) lets the scene lift Jack clear of it; --vvh sizes the room's talk area.
  function fitViewport() {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const wasAtBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    sheet.style.height = `${viewport.height}px`;
    sheet.style.transform = `translateY(${viewport.offsetTop}px)`;
    sheet.style.setProperty('--vvh', `${viewport.height}px`);
    // A pinch zoom also shrinks the visual viewport; only count the shrink at normal scale.
    const keyboard = viewport.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    document.documentElement.style.setProperty('--kb', `${keyboard}px`);
    if (wasAtBottom) log.scrollTop = log.scrollHeight;
  }
  window.visualViewport?.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('scroll', fitViewport);
  fitViewport();

  let returnFocusTo = null;
  function close() {
    sheet.classList.remove('open');
    document.body.classList.remove('chatting');
    document.activeElement?.blur();
    setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 300);
    returnFocusTo?.focus?.({ preventScroll: true });
    cancelAnimationFrame(floatFrame);
    onClose();
  }
  sheet.querySelector('[data-close]').addEventListener('click', close);
  if (room) sheet.removeAttribute('aria-modal');
  document.addEventListener('keydown', (event) => {
    if (sheet.hidden || room) return;
    if (event.key === 'Escape') close();
    // Keep Tab inside the open chat.
    if (event.key === 'Tab') {
      const focusable = [...sheet.querySelectorAll('button, input, a[href], iframe')].filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  return {
    // firstAnswer: the quick answer tapped on Jack's card, which already asked the first question.
    open(firstAnswer = null) {
      window.bcTrack('chat_opened', firstAnswer ?? '');
      returnFocusTo = document.activeElement;
      onOpen();
      sheet.hidden = false;
      document.body.classList.add('chatting');
      fitViewport();
      requestAnimationFrame(() => sheet.classList.add('open'));
      if (room) {
        sounds?.roomEnter?.();
        cancelAnimationFrame(floatFrame);
        floatFrame = requestAnimationFrame(floatLoop);
      }
      if (started) {
        if (!booking && !room) mainField.focus({ preventScroll: true });
        return;
      }
      started = true;
      if (room) {
        const saved = readSavedChat();
        if (saved) {
          restoreChat(saved);
          return;
        }
        bubble(t('chat.askWho'), 'jack', () => t('chat.askWho'));
        showTextReply();
        setReplyField();
        showChips(WHO_CHIPS);
        renderPlan();
        return;
      }
      bubble(t('chat.firstQuestion'), 'jack', () => t('chat.firstQuestion'));
      showTextReply();
      if (firstAnswer) {
        bubble(firstAnswer, 'you');
        send(firstAnswer, true);
      } else {
        showChips(FIRST_CHIPS);
      }
    },
    // Leaving Jack's page in the room: the chat steps aside, keeping the conversation for when you're back.
    close() {
      if (!sheet.hidden) close();
    },
  };
}
