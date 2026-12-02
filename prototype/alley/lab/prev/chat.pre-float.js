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
    // In the room the messages only take touches once there are enough to scroll; until then a
    // swipe over them still moves the page.
    if (room) log.classList.toggle('scrolls', log.scrollHeight > log.clientHeight + 1);
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }

  function bubble(text, from) {
    const item = document.createElement('p');
    item.className = `bubble ${from}`;
    item.textContent = text;
    log.append(item);
    scrollDown();
    if (from === 'jack' || from === 'you') {
      if (from === 'jack') sounds?.messageIn?.();
      else sounds?.messageOut?.();
      document.dispatchEvent(new CustomEvent('chat:message', { detail: { from, element: item } }));
    }
    return item;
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
      if (room) sounds?.roomEnter?.();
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
