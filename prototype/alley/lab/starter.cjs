// node lab/starter.cjs out-prefix -- the chat's "run one, or thinking about starting?" question:
// the starting-out path (offline script) and the business path, plus free-typed answers.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const [out = 'starter'] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const run = async (whoAnswer, messages, shot) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/jack', (route) => route.fulfill({ contentType: 'application/json', body: '{"fallback":true}' }));
    await page.route('**/api/plan', (route) => route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    await page.goto('http://localhost:8787/?jack&dpr=1'); await wait(3500);
    const field = '#chat form input';
    const say = async (text) => { await page.fill(field, text); await page.press(field, 'Enter'); await wait(1800); };
    const lastJack = () => page.evaluate(() => [...document.querySelectorAll('#chat .log .jack')].map((b) => b.textContent.trim()).filter(Boolean).at(-1));
    const chips = () => page.evaluate(() => [...document.querySelectorAll('#chat .quick button')].map((b) => b.textContent));
    await say('Sam Test');
    await say('sam@example.com');
    const asked = { line: await lastJack(), chips: await chips() };
    if (whoAnswer.chip) await page.evaluate((text) => [...document.querySelectorAll('#chat .quick button')].find((b) => b.textContent === text).click(), whoAnswer.chip);
    else await say(whoAnswer.text);
    await wait(1800);
    const steps = [{ line: await lastJack(), chips: await chips() }];
    for (const text of messages) { await say(text); steps.push({ line: await lastJack(), chips: await chips() }); }
    const plan = await page.evaluate(() => [...document.querySelectorAll('.room-plan-panel')].map((p) => p.innerText.replace(/\n+/g, ' | ')).join(''));
    if (shot) await page.screenshot({ path: `${out}-${shot}.png` });
    await context.close();
    return { asked, steps, plan };
  };
  const starter = await run({ chip: 'Thinking about starting' }, ['I cook really good food', 'Friends already ask me', 'Nerve mostly'], 'start');
  console.log('STARTER', JSON.stringify(starter, null, 1));
  const biz = await run({ chip: 'I run one' }, [], 'biz');
  console.log('BIZ', JSON.stringify(biz.steps));
  const dad = await run({ text: "it's just me, I do roofing" }, [], null);
  console.log('SOLO TYPED', dad.steps[0].line);
  const idea = await run({ text: 'I have an idea for a bakery' }, [], null);
  console.log('IDEA TYPED', idea.steps[0].line);
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
