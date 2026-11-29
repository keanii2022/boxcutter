import { cleanBullet, drawBoard, markerReady } from './board.js';

// Temporary prop picker until the office exists: one hat at a time, the whiteboard on top of any.
const HATS = new Set(['hardhat', 'scrubscap', 'headset']);
// outfitPop's squash peaks around here; the prop snaps on at the peak so the pop sells it.
const SNAP_AT_MS = 300;

export function createOutfits(jack, { onChange }) {
  const row = document.getElementById('outfits');
  const chips = [...row.querySelectorAll('[data-prop]')];
  const form = document.getElementById('board-form');
  const fields = [...form.querySelectorAll('input')];
  const cancel = form.querySelector('[data-cancel]');
  const worn = new Set();
  let bullets = [];

  function lookAtElement(element) {
    const rect = element.getBoundingClientRect();
    jack.lookAtScreen(((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1, -((rect.top + rect.height / 2) / window.innerHeight) * 2 + 1);
  }

  function render() {
    for (const chip of chips) chip.setAttribute('aria-pressed', String(worn.has(chip.dataset.prop)));
  }

  function takeOff(name) {
    worn.delete(name);
    jack.setPropVisible(name, false);
    onChange(name, worn);
  }

  function putOn(name) {
    if (HATS.has(name)) {
      for (const other of HATS) if (other !== name && worn.has(other)) takeOff(other);
    }
    worn.add(name);
    onChange(name, worn);
    // Hats get a little wave; the headset and the board go straight back to the resting loop.
    jack.playOnce('outfitPop', name === 'hardhat' || name === 'scrubscap' ? 'wave' : null);
    const snapAt = performance.now() + SNAP_AT_MS;
    jack.loadProps().then(() => setTimeout(() => {
      if (worn.has(name)) jack.setPropVisible(name, true);
    }, Math.max(0, snapAt - performance.now())));
    window.bcTrack('outfit_or_board_picked', name);
  }

  function openBoardForm() {
    form.hidden = false;
    row.classList.add('away');
    requestAnimationFrame(() => form.classList.add('shown'));
    fields[0].focus({ preventScroll: true });
  }

  function closeBoardForm() {
    form.classList.remove('shown');
    row.classList.remove('away');
    document.activeElement?.blur();
    setTimeout(() => { form.hidden = true; }, 250);
  }

  function pick(name) {
    if (worn.has(name)) takeOff(name);
    else if (name === 'whiteboard') openBoardForm();
    else putOn(name);
    render();
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      lookAtElement(chip);
      pick(chip.dataset.prop);
    });
  }

  cancel.addEventListener('click', closeBoardForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const cleaned = [...new Set(fields.map((field) => cleanBullet(field.value)).filter(Boolean))];
    if (cleaned.length === 0) {
      fields[0].focus();
      return;
    }
    bullets = cleaned;
    closeBoardForm();
    await Promise.all([markerReady(), jack.loadProps()]);
    jack.setBoardCanvas(drawBoard(bullets));
    putOn('whiteboard');
    render();
  });

  return {
    worn,
    get bullets() { return bullets; },
    pick,
    show() {
      jack.loadProps();
      row.hidden = false;
      requestAnimationFrame(() => row.classList.add('shown'));
    },
    hide() {
      row.classList.remove('shown');
      row.hidden = true;
      form.hidden = true;
      form.classList.remove('shown');
      worn.clear();
      render();
    },
  };
}
