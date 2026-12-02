// Talking to Jack. The visitor can ask anything about what he does, how they'd use him, and what
// he'd cost or save them; he answers with real numbers from jack/estimate.js. When they're ready
// he hands off to a short name + contact form and Keani's calendar, with what they said prefilled.
// Live replies come from /api/jack (the server holds the key); without it, the mock brain answers.
import { createMockBrain } from './jack/mock-brain.js';
import { moneyRange } from './jack/estimate.js';
import { MAX_MESSAGE_CHARS } from './jack/facts.js';

const CALENDLY_URL = 'https://calendly.com/keani-boxcuttersf/30min';
const CALENDLY_SCRIPT = 'https://assets.calendly.com/assets/external/widget.js';
const FIRST_QUESTION = "Hey, I'm Jack. What's slowing your business down?";
const FIRST_CHIPS = ['Missed calls', 'Scheduling', 'Follow-ups'];
// The mock answers instantly; a short beat of dots keeps it feeling like someone typing.
const MIN_TYPING_MS = 650;
const LIVE_TIMEOUT_MS = 20000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()\d\s.-]{7,}$/;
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
export function createChat({ onOpen, onClose, room = false, sounds }) {
  const sheet = document.getElementById('chat');
  const log = sheet.querySelector('.log');
  const quick = sheet.querySelector('.quick');
  const form = sheet.querySelector('.reply');
  const [mainField, secondField] = form.querySelectorAll('input');
  const mock = createMockBrain();
  const history = [];
  let mode = 'live';
  let started = false;
  let busy = false;
  let booking = null;

  function scrollDown() {
    if (room) return;
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }

  // --- The room's talk floats around Jack like a brainstorm instead of scrolling: his newest line
  // hangs over his head, yours sits by his feet, older ones drift out to the edges and fade, and
  // faint threads tie him to the two live cards.
  const FLOAT_MARGIN = 16;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const threads = room ? createThreads() : null;
  let floatFrame = 0;

  function createThreads() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('threads');
    svg.setAttribute('aria-hidden', 'true');
    const strands = {};
    for (const name of ['jack', 'you']) {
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
    const floor = (quick.hidden ? form : quick).getBoundingClientRect().top - sheetTop - 10;
    const items = [...log.children].filter((item) => !item.classList.contains('typing'));
    const latestJack = items.findLast((item) => !item.classList.contains('you'));
    const latestYou = items.findLast((item) => item.classList.contains('you'));
    const chin = { x: jackX, y: head + (feet - head) * 0.2 };
    const chest = { x: jackX + 10, y: head + (feet - head) * 0.62 };

    let jackEnd = null;
    if (latestJack) {
      const w = latestJack.offsetWidth;
      const h = latestJack.offsetHeight;
      const scale = Math.min(1, Math.max(0.72, (head - 16 - top) / h));
      const x = Math.min(Math.max(jackX - w * scale * 0.55, FLOAT_MARGIN), width - FLOAT_MARGIN - w * scale);
      const y = Math.max(top, head - 16 - h * scale);
      placeFloating(latestJack, x, y, scale, 1, 0);
      jackEnd = { x: x + w * scale * 0.5, y: y + h * scale };
    }
    let youEnd = null;
    if (latestYou) {
      const w = latestYou.offsetWidth;
      const h = latestYou.offsetHeight;
      const x = width - FLOAT_MARGIN - w;
      let y = feet + 14;
      if (y + h > floor) y = Math.max(feet - h * 0.6, floor - h);
      placeFloating(latestYou, x, y, 1, 1, 0);
      youEnd = { x: x + w * 0.35, y };
    }
    // Older lines: ideas already had, drifting out past the edges and fading. Each side stacks by
    // real height (his down the left, yours up the right) so a tall card never lands on another.
    const stackY = { jack: head, you: head + (feet - head) * 0.55 };
    const rankOnSide = { jack: 0, you: 0 };
    items.filter((item) => item !== latestJack && item !== latestYou).reverse().forEach((item) => {
      const side = item.classList.contains('you') ? 'you' : 'jack';
      const rank = rankOnSide[side]++;
      const w = item.offsetWidth;
      const h = item.offsetHeight;
      const scale = [0.7, 0.58][rank] ?? 0.5;
      const opacity = [0.55, 0.16][rank] ?? 0;
      const blur = [0.6, 2.5][rank] ?? 4;
      let y;
      if (side === 'jack') {
        y = stackY.jack;
        stackY.jack += h * scale + 12;
      } else {
        y = stackY.you - h * scale;
        stackY.you = y - 12;
      }
      const x = side === 'you' ? width - w * scale * 0.5 : -w * scale * 0.42;
      placeFloating(item, x, y, scale, opacity, blur);
    });
    drawThread(threads.jack, chin, jackEnd);
    drawThread(threads.you, chest, youEnd);
  }

  function floatLoop() {
    arrangeFloating();
    floatFrame = requestAnimationFrame(floatLoop);
  }

  function bubble(text, from) {
    const item = document.createElement('p');
    item.className = `bubble ${from}`;
    item.textContent = text;
    log.append(item);
    if (room) surface(item, from === 'you');
    scrollDown();
    if (from === 'jack' || from === 'you') {
      if (from === 'jack') sounds?.messageIn?.();
      else sounds?.messageOut?.();
      document.dispatchEvent(new CustomEvent('chat:message', { detail: { from, element: item } }));
    }
    return item;
  }

  // A new card starts where it comes from (yours from the reply box, his out of Jack) and the
  // float loop carries it to its place.
  function surface(item, mine) {
    const style = getComputedStyle(document.documentElement);
    const width = sheet.clientWidth;
    const startX = mine ? width - FLOAT_MARGIN - item.offsetWidth : readPx(style, '--jack-x', width / 2) - item.offsetWidth / 2;
    const startY = mine ? sheet.clientHeight - 120 : readPx(style, '--room-jack-head', sheet.clientHeight * 0.32) + 30;
    placeFloating(item, startX, startY, 0.6, 0, 8);
  }

  function setThinking(on) {
    document.body.classList.toggle('jack-thinking', on);
    sounds?.thinking?.(on);
    document.dispatchEvent(new CustomEvent('chat:thinking', { detail: { on } }));
  }

  function showChips(chips = []) {
    quick.replaceChildren();
    quick.hidden = chips.length === 0;
    for (const label of chips) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = label;
      chip.addEventListener('click', () => send(label));
      quick.append(chip);
    }
    // The chips take height from the messages, so the newest one would end up half under them.
    if (chips.length) requestAnimationFrame(scrollDown);
  }

  function showTextReply() {
    form.hidden = false;
    form.classList.remove('two');
    secondField.hidden = true;
    mainField.type = 'text';
    mainField.value = '';
    mainField.placeholder = 'Ask Jack anything';
    // In the room it opens by itself, and a keyboard jumping up uninvited would cover Jack.
    if (!room) mainField.focus({ preventScroll: true });
  }

  function estimateCard(result) {
    const card = document.createElement('div');
    card.className = 'estimate';
    const rows = [
      ['Plan', result.plan],
      ['Monthly', moneyRange(result.monthly)],
      ['Setup', `from ${moneyRange([result.setupFrom, result.setupFrom])}`],
    ];
    if (result.recoveredMonthly) rows.push(['Work recovered', `${moneyRange(result.recoveredMonthly)} / mo`]);
    if (result.hoursBackMonthly) rows.push(['Paperwork off your plate', `~${result.hoursBackMonthly} hrs / mo`]);
    if (result.vsCurrentHelp) rows.push(['vs. your help now', `save ${moneyRange(result.vsCurrentHelp.savedMonthly)} / mo`]);
    else rows.push(['vs. part-time hire', `save ${moneyRange(result.vsPartTimeHire.savedMonthly)} / mo`]);
    for (const [label, value] of rows) {
      const row = document.createElement('div');
      const name = document.createElement('span');
      const amount = document.createElement('strong');
      name.textContent = label;
      amount.textContent = value;
      row.append(name, amount);
      card.append(row);
    }
    const note = document.createElement('p');
    note.textContent = 'Rough estimate. Keani confirms the real number on a call.';
    card.append(note);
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
          body: JSON.stringify({ messages: history }),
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

  async function send(raw, isFirstAnswer = false) {
    const text = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (busy || booking || !text) return;
    busy = true;
    if (!isFirstAnswer) bubble(text, 'you');
    history.push({ role: 'user', content: text });
    showChips();
    mainField.value = '';
    setThinking(true);
    const dots = bubble('', 'jack typing');
    dots.setAttribute('aria-label', 'Jack is typing');
    const [reply] = await Promise.all([think(text, isFirstAnswer), wait(MIN_TYPING_MS)]);
    dots.remove();
    setThinking(false);
    bubble(reply.text, 'jack');
    history.push({ role: 'assistant', content: reply.text });
    if (reply.estimate) estimateCard(reply.estimate);
    busy = false;
    if (reply.book) {
      startBooking(reply.summary || mock.summary);
      return;
    }
    showChips(reply.chips);
    mainField.focus({ preventScroll: true });
  }

  function startBooking(summary) {
    booking = { summary, name: '', contact: '' };
    window.bcTrack('booking_started', summary);
    showChips();
    form.hidden = false;
    form.classList.add('two');
    mainField.value = '';
    mainField.placeholder = 'Your name';
    secondField.hidden = false;
    secondField.value = '';
    secondField.placeholder = 'Email or phone';
    mainField.focus({ preventScroll: true });
  }

  async function embedCalendly() {
    const isEmail = EMAIL.test(booking.contact);
    const params = {
      name: booking.name,
      email: isEmail ? booking.contact : '',
      a1: mock.slots.kind ?? '',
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
    loading.textContent = 'Opening the calendar…';
    const embed = document.createElement('div');
    embed.className = 'calendly-embed';
    frame.append(loading, embed);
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
      link.textContent = 'Open the booking page';
      frame.replaceWith(link);
    }
  }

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
    if (!EMAIL.test(contact) && !PHONE.test(contact)) {
      secondField.focus();
      secondField.setCustomValidity('An email or a phone number');
      secondField.reportValidity();
      return;
    }
    booking.name = name;
    booking.contact = contact;
    bubble(`${name} · ${contact}`, 'you');
    form.hidden = true;
    bubble(`Thanks, ${name.split(' ')[0]}. Pick a time and Keani will have the details.`, 'jack');
    embedCalendly();
  });
  secondField.addEventListener('input', () => secondField.setCustomValidity(''));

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
      bubble(FIRST_QUESTION, 'jack');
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
