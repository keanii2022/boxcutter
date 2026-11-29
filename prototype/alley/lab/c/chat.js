// "Talk to us": three quick questions in Jack's voice, then an inline Calendly booking with the
// answers prefilled.

const CALENDLY_URL = 'https://calendly.com/keani-boxcuttersf/30min';
const CALENDLY_SCRIPT = 'https://assets.calendly.com/assets/external/widget.js';
const KINDS = ['Trades', 'Clinic', 'Salon', 'Shop', 'Office'];
const TYPING_MS = 550;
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

export function createChat({ bullets, onOpen, onClose }) {
  const sheet = document.getElementById('chat');
  const log = sheet.querySelector('.log');
  const quick = sheet.querySelector('.quick');
  const form = sheet.querySelector('.reply');
  const [mainField, secondField] = form.querySelectorAll('input');
  const answers = { kind: '', slow: '', name: '', contact: '' };
  let step = -1;
  let busy = false;

  function scrollDown() {
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }

  function bubble(text, from) {
    const item = document.createElement('p');
    item.className = `bubble ${from}`;
    item.textContent = text;
    log.append(item);
    scrollDown();
    return item;
  }

  async function jackSays(text) {
    const dots = bubble('', 'jack typing');
    dots.setAttribute('aria-label', 'Jack is typing');
    await new Promise((done) => setTimeout(done, TYPING_MS));
    dots.remove();
    bubble(text, 'jack');
  }

  function showReply({ placeholder, value = '', second = null, kinds = false, type = 'text' }) {
    quick.replaceChildren();
    quick.hidden = !kinds;
    if (kinds) {
      for (const kind of KINDS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = kind;
        chip.addEventListener('click', () => answer(kind));
        quick.append(chip);
      }
    }
    mainField.value = value;
    mainField.placeholder = placeholder;
    mainField.type = type;
    secondField.hidden = !second;
    form.classList.toggle('two', Boolean(second));
    secondField.value = '';
    if (second) secondField.placeholder = second;
    form.hidden = false;
    mainField.focus({ preventScroll: true });
  }

  async function ask(next) {
    step = next;
    form.hidden = true;
    quick.hidden = true;
    busy = true;
    if (step === 0) {
      await jackSays("Hey, I'm Jack. What kind of business do you run?");
      showReply({ placeholder: 'Or type it', kinds: true });
    } else if (step === 1) {
      await jackSays("What's slowing you down the most?");
      showReply({ placeholder: 'Missed calls, invoices, scheduling…', value: bullets().join(', ') });
    } else if (step === 2) {
      await jackSays('Who should we ask for? Your name, plus an email or phone.');
      showReply({ placeholder: 'Your name', second: 'Email or phone' });
    } else {
      await jackSays(`Nice to meet you, ${answers.name.split(' ')[0]}. Pick a time and we'll talk it through.`);
      await embedCalendly();
    }
    busy = false;
  }

  function answer(text) {
    if (busy) return;
    const value = text.trim();
    if (!value) return;
    if (step === 0) answers.kind = value;
    if (step === 1) answers.slow = value;
    bubble(value, 'you');
    ask(step + 1);
  }

  async function embedCalendly() {
    const isEmail = EMAIL.test(answers.contact);
    const params = {
      name: answers.name,
      email: isEmail ? answers.contact : '',
      a1: answers.kind,
      a2: answers.slow,
      a3: isEmail ? '' : answers.contact,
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
    if (busy) return;
    if (step !== 2) {
      answer(mainField.value);
      return;
    }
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
    answers.name = name;
    answers.contact = contact;
    bubble(`${name} · ${contact}`, 'you');
    ask(3);
  });
  secondField.addEventListener('input', () => secondField.setCustomValidity(''));

  // iOS keeps fixed elements under the keyboard; pin the sheet to the visible viewport instead.
  function fitViewport() {
    const viewport = window.visualViewport;
    if (!viewport) return;
    sheet.style.height = `${viewport.height}px`;
    sheet.style.transform = `translateY(${viewport.offsetTop}px)`;
  }
  window.visualViewport?.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('scroll', fitViewport);

  function close() {
    sheet.classList.remove('open');
    document.body.classList.remove('chatting');
    document.activeElement?.blur();
    setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 300);
    onClose();
  }
  sheet.querySelector('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !sheet.hidden) close();
  });

  return {
    open() {
      window.bcTrack('chat_opened');
      onOpen();
      sheet.hidden = false;
      document.body.classList.add('chatting');
      fitViewport();
      requestAnimationFrame(() => sheet.classList.add('open'));
      if (step < 0) ask(0);
    },
  };
}
