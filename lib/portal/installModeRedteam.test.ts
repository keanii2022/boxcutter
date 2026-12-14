import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { installMode, signInLink, type DeviceInfo } from './installMode.ts';

const phone = (ua: string, extra: Partial<DeviceInfo> = {}): DeviceInfo => ({ ua, standalone: false, maxTouchPoints: 5, coarsePointer: true, ...extra });
const computer = (ua: string, extra: Partial<DeviceInfo> = {}): DeviceInfo => ({ ua, standalone: false, maxTouchPoints: 0, coarsePointer: false, ...extra });

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const DROID = (model: string) => `Mozilla/5.0 (Linux; Android 14; ${model} Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36`;

describe('installMode red team: iOS browsers', () => {
  test('Safari on iOS 17 and 18', () => {
    assert.equal(installMode(phone(`${IOS} Version/17.6 Mobile/15E148 Safari/604.1`)), 'ios-safari');
    assert.equal(installMode(phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')), 'ios-safari');
  });

  test('iPadOS desktop-mode Safari is iOS only when it has touch', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';
    assert.equal(installMode(phone(mac)), 'ios-safari');
    assert.equal(installMode(computer(mac)), 'desktop');
    // A Mac trackpad reports 0 touch points; 1 is not an iPad either.
    assert.equal(installMode(computer(mac, { maxTouchPoints: 1 })), 'desktop');
  });

  test('Chrome iOS in iPad desktop mode still names itself CriOS', () => {
    const ua = 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.103 Mobile/15E148 Safari/604.1';
    assert.equal(installMode(phone(ua)), 'ios-other');
  });

  // These browsers keep "Safari/" and add their own name; their Share button isn't where Safari's is.
  test('DuckDuckGo on iPhone gets the non-Safari steps', () => {
    assert.equal(installMode(phone(`${IOS} Version/17.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`)), 'ios-other');
  });

  test('Opera on iPhone gets the non-Safari steps', () => {
    assert.equal(installMode(phone(`${IOS} Version/17.0 OPT/5.0.2 Mobile/15E148 Safari/604.1`)), 'ios-other');
  });

  test('Yandex on iPhone gets the non-Safari steps', () => {
    assert.equal(installMode(phone(`${IOS} Version/17.0 YaBrowser/24.10.2.596.10 SA/3 Mobile/15E148 Safari/604.1`)), 'ios-other');
  });
});

describe('installMode red team: in-app browsers', () => {
  const iosApps: Record<string, string> = {
    tiktok: `${IOS} Mobile/15E148 musical_ly_33.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6`,
    threads: `${IOS} Mobile/15E148 Barcelona 307.0.0.30.109 (iPhone14,3; iOS 17_6; en_US; en; scale=3.00; 1284x2778; 545362442)`,
    pinterest: `${IOS} Mobile/15E148 [Pinterest/iOS]`,
    kakao: `${IOS} Mobile/15E148 KAKAOTALK 10.4.5`,
    xTwitter: `${IOS} Mobile/15E148 Twitter for iPhone/10.62`,
    googleApp: `${IOS} GSA/343.0.695551749 Mobile/15E148 Safari/604.1`,
    instagramWithSafari: `${IOS} Mobile/15E148 Safari/604.1 Instagram 357.0.0.25.101 (iPhone15,2; iOS 17_6; en_US; en)`,
  };
  for (const [name, ua] of Object.entries(iosApps)) {
    test(`iOS ${name}`, () => assert.equal(installMode(phone(ua)), 'in-app'));
  }

  const androidApps: Record<string, string> = {
    facebook: `${DROID('SM-S918B')} [FB_IAB/FB4A;FBAV/480.0.0.38.109;]`,
    messenger: `${DROID('Pixel 8')} [FB_IAB/Orca-Android;FBAV/470.0.0.17.110;]`,
    snapchat: `${DROID('Pixel 8')} Snapchat/13.20.0.39 (Pixel 8; Android 14; gzip)`,
    linkedin: `${DROID('Pixel 8')} LinkedInApp/4.1.990`,
    googleApp: `${DROID('Pixel 8')} GSA/15.47.33.29.arm64`,
    threads: `${DROID('Pixel 8')} Barcelona 307.0.0.30.109 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8)`,
    pinterest: `${DROID('Pixel 8')} [Pinterest/Android]`,
    reddit: `${DROID('Pixel 8')} Reddit/Version 2024.48.0/Build 1948153/Android 14`,
    plainWebView: DROID('Pixel 8'),
  };
  for (const [name, ua] of Object.entries(androidApps)) {
    test(`Android ${name}`, () => assert.equal(installMode(phone(ua)), 'in-app'));
  }
});

describe('installMode red team: Android browsers and odd devices', () => {
  test('Edge, Opera, Brave, DuckDuckGo on Android', () => {
    const base = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    for (const ua of [`${base} EdgA/131.0.2903.87`, `${base} OPR/86.0.4363.80`, base, `${base.replace(' Safari', ' DuckDuckGo/5 Safari')}`]) {
      assert.equal(installMode(phone(ua)), 'android', ua);
    }
  });

  test('Android Chrome "desktop site" and tablets with a Linux UA still get Android steps', () => {
    const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    assert.equal(installMode(phone(ua)), 'android');
  });

  test('Samsung DeX with a mouse is a desktop', () => {
    const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Safari/537.36';
    assert.equal(installMode(computer(ua)), 'desktop');
  });

  test('installed app on Android (display-mode standalone) is the app, even with a webview-ish UA', () => {
    assert.equal(installMode(phone(DROID('Pixel 8'), { standalone: true })), 'app');
  });

  test('Chromebook with a touchscreen is a desktop', () => {
    const ua = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    assert.equal(installMode(computer(ua, { maxTouchPoints: 10, coarsePointer: true })), 'desktop');
  });

  test('Windows touch laptop in tablet mode is a desktop', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    assert.equal(installMode(phone(ua, { maxTouchPoints: 10 })), 'desktop');
  });

  test('empty UA does not throw', () => {
    assert.equal(installMode(phone('')), 'android');
    assert.equal(installMode(computer('')), 'desktop');
  });

  test('app names inside unrelated words do not trip the in-app check', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Pipeline/2.0';
    assert.equal(installMode(computer(ua)), 'desktop');
  });
});

describe('signInLink red team', () => {
  const origin = 'https://boxcuttersf.com';
  const query = (link: string) => new URL(link).searchParams;

  test('spent Google code goes, invite stays', () => {
    assert.equal(signInLink(origin, '?code=x&invite=abc'), `${origin}/portal/sign-in?invite=abc`);
  });

  test('every error flavor goes', () => {
    assert.equal(signInLink(origin, '?error=server_error&error_code=bad_oauth_state&error_description=Unable+to+exchange'), `${origin}/portal/sign-in`);
  });

  test('duplicate keys: all codes go, both invites stay in order', () => {
    const q = query(signInLink(origin, '?code=1&invite=a&code=2&invite=b'));
    assert.equal(q.has('code'), false);
    assert.deepEqual(q.getAll('invite'), ['a', 'b']);
  });

  test('encoded values survive the round trip', () => {
    const q = query(signInLink(origin, '?invite=a%2Bb%26c&lang=es&name=Jos%C3%A9%20M'));
    assert.equal(q.get('invite'), 'a+b&c');
    assert.equal(q.get('name'), 'José M');
    assert.equal(q.get('lang'), 'es');
  });

  test('search without a leading ? works the same', () => {
    assert.equal(signInLink(origin, 'invite=abc&code=x'), `${origin}/portal/sign-in?invite=abc`);
  });

  test('a lone ? gives a clean link', () => {
    assert.equal(signInLink(origin, '?'), `${origin}/portal/sign-in`);
  });

  test('a hash never ends up in the link (location.search has none)', () => {
    assert.equal(signInLink(origin, '?invite=abc').includes('#'), false);
  });

  test('a code smuggled inside another value is left alone', () => {
    assert.equal(query(signInLink(origin, '?invite=code%3Dx')).get('invite'), 'code=x');
  });
});
