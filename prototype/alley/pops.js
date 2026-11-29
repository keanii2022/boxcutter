// Pluck the box until it snaps and a finished task floats out of the break, like it just got
// something done. Different jobs from the line under the box: these read as receipts, not pitches.
const TASKS = [
  '3 new leads in your inbox',
  'Tuesday 2:30 booked',
  'Invoice paid · $480',
  'Missed call returned',
  'Review answered',
  '12 follow-ups sent',
  'Order #212 confirmed',
  'Supplies reordered',
  'Quote sent to the Parks',
  'Tomorrow’s schedule set',
  'Cancelled slot refilled',
  'Receipts sorted for taxes',
  'New customer said yes',
  'Reminder texts out',
  'Inbox at zero',
  'Weekly report ready',
  'Deposit received · $150',
  'Late payment chased',
  'Friday’s route planned',
  'Welcome email sent',
  '5 calls answered while you worked',
  'Saturday fully booked',
  'Contract sent for signature',
  'Dana confirmed for 10am',
  'Price list updated',
  'Lead from Yelp followed up',
  'Thank-you notes sent',
  'Payroll hours tallied',
  'Out-of-stock items flagged',
  'No-show rebooked',
  'Estimate approved · $2,300',
  'Google review thanked',
  'Vendor invoice matched',
  'Next week’s posts scheduled',
  'Tenant repair logged',
  'Membership renewed',
  'Delivery window confirmed',
  'Quote follow-up sent',
  'Calendar cleared for Friday',
  '8 new leads researched',
  'Late fee waived, client kept',
  'Crew assigned to Site B',
  'Rental return checked in',
  'Machine #14 restock queued',
  'Newsletter drafted',
  'Overdue tab paid',
  'Shift swap approved',
  'Allergy note added to order',
  'Survey replies summarized',
  'Waitlist spot filled',
  'Wholesale order placed',
  'Callback at 4 scheduled',
  'Lost customer won back',
  'Receipt emailed to client',
  'After-hours call handled',
  'Permit deadline reminded',
  'Inventory counted',
  'Referral thanked',
  'Monthly numbers in your inbox',
];
const LIFE_MS = 1900;
const MAX_ON_SCREEN = 3;
const EDGE = 16;

export function createTaskPops() {
  const layer = document.createElement('div');
  layer.className = 'pops';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const order = [...TASKS].sort(() => Math.random() - 0.5);
  let next = 0;

  function pop(x, y) {
    const pops = layer.querySelectorAll('.pop:not(.spill)');
    if (pops.length >= MAX_ON_SCREEN) pops[0].remove();
    const chip = document.createElement('div');
    chip.className = 'pop';
    const check = document.createElement('span');
    check.className = 'pop-check';
    chip.append(check, order[next]);
    next = (next + 1) % order.length;
    layer.append(chip);
    // Keep it on screen even when the pluck happened near an edge.
    // Room for the overshoot, and it drifts toward the middle, never off the side.
    const half = chip.offsetWidth * 0.6;
    const left = Math.min(window.innerWidth - EDGE - half, Math.max(EDGE + half, x));
    chip.style.left = `${left}px`;
    chip.style.top = `${Math.max(EDGE + 40, y)}px`;
    chip.style.setProperty('--drift', `${Math.sign(window.innerWidth / 2 - left) * Math.random() * 18}px`);
    setTimeout(() => chip.remove(), LIFE_MS);
  }

  // The burst: every task flies out of the box at once, then falls off the screen.
  function spill(x, y) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tasks = [...TASKS].sort(() => Math.random() - 0.5);
    tasks.forEach((task, i) => {
      const chip = document.createElement('div');
      chip.className = 'pop spill';
      const check = document.createElement('span');
      check.className = 'pop-check';
      chip.append(check, task);
      chip.style.left = `${x}px`;
      chip.style.top = `${y}px`;
      layer.append(chip);
      const angle = Math.random() * Math.PI * 2;
      const reach = 60 + Math.random() * Math.min(window.innerWidth, 420) * 0.75;
      const outX = Math.cos(angle) * reach;
      // Biased upward, so they're seen flying out of the box before they fall.
      const outY = Math.sin(angle) * reach * 0.7 - 110 - Math.random() * 80;
      const fallX = outX + (Math.random() - 0.5) * 120;
      const spin = (Math.random() - 0.5) * 50;
      const frames = reduced
        ? [{ opacity: 0, transform: 'translate(-50%, -50%)' }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: 'translate(-50%, -50%)' }]
        : [
          { opacity: 0, transform: 'translate(-50%, -50%) scale(0.5)', easing: 'cubic-bezier(0.05, 0.8, 0.3, 1)' },
          { opacity: 1, transform: `translate(calc(-50% + ${outX}px), calc(-50% + ${outY}px)) scale(1) rotate(${spin * 0.3}deg)`, offset: 0.32, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
          { opacity: 1, transform: `translate(calc(-50% + ${fallX}px), calc(-50% + ${window.innerHeight - y + 80}px)) scale(0.95) rotate(${spin}deg)` },
        ];
      const animation = chip.animate(frames, { duration: 2400 + Math.random() * 1000, delay: i * 9 + Math.random() * 40, fill: 'both' });
      animation.onfinish = () => chip.remove();
    });
  }

  return { pop, spill };
}
