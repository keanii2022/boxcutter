import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { installMode, isIpad, signInLink, type DeviceInfo } from './installMode.ts';

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  ipadSafari: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  ipadAsMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.103 Mobile/15E148 Safari/604.1',
  iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
  iphoneEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00; 1179x2556; 652754421)',
  androidInstagram: 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 Instagram 357.0.0.38.109 Android (34/14; 450dpi; 1080x2340; samsung; SM-S918B; dm3q; qcom; en_US; 652012345)',
  iphoneFacebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.40.109;FBBV/650000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]',
  iphoneMessenger: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LightSpeed [FBAN/MessengerLiteForiOS;FBAV/470.0.0.40.104;FBBV/635000000;FBDV/iPhone13,2;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/0]',
  androidTikTok: 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230805.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 trill_330104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/33.1.4 ByteLocale/en BytedanceWebview/d8a21c6',
  iphoneSnapchat: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/13.20.0.37 (like Safari/8618.1.15.10.15, panda)',
  iphoneLinkedIn: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.1020',
  iphoneGoogleApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/343.0.695551749 Mobile/15E148 Safari/604.1',
  iphoneLine: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0',
  androidWeChat: 'Mozilla/5.0 (Linux; Android 12; M2102J20SG Build/SKQ1.211006.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 XWEB/1160065 MMWEBSDK/20231202 MicroMessenger/8.0.47.2560(0x28002F30) WeChat/arm64 Weixin NetType/WIFI Language/en ABI/arm64',
  iphoneTwitter: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.48',
  iphoneUnknownWebview: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  androidChrome: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungInternet: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  windowsEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

const phone = (ua: string, extra: Partial<DeviceInfo> = {}): DeviceInfo => ({ ua, standalone: false, maxTouchPoints: 5, coarsePointer: true, ...extra });
const computer = (ua: string, extra: Partial<DeviceInfo> = {}): DeviceInfo => ({ ua, standalone: false, maxTouchPoints: 0, coarsePointer: false, ...extra });

describe('installMode', () => {
  test('the installed home-screen app is the app, whatever the browser', () => {
    assert.equal(installMode(phone(UA.iphoneSafari, { standalone: true })), 'app');
    assert.equal(installMode(phone(UA.androidChrome, { standalone: true })), 'app');
    assert.equal(installMode(computer(UA.macChrome, { standalone: true })), 'app');
  });

  test('Safari on iPhone and iPad', () => {
    assert.equal(installMode(phone(UA.iphoneSafari)), 'ios-safari');
    assert.equal(installMode(phone(UA.ipadSafari)), 'ios-safari');
  });

  test('iPad that reports itself as a Mac still gets the iOS guide', () => {
    assert.equal(installMode(phone(UA.ipadAsMac)), 'ios-safari');
  });

  test('Chrome, Firefox and Edge on iPhone', () => {
    assert.equal(installMode(phone(UA.iphoneChrome)), 'ios-other');
    assert.equal(installMode(phone(UA.iphoneFirefox)), 'ios-other');
    assert.equal(installMode(phone(UA.iphoneEdge)), 'ios-other');
  });

  test('social and mail app browsers on iPhone', () => {
    for (const ua of [UA.iphoneInstagram, UA.iphoneFacebook, UA.iphoneMessenger, UA.iphoneSnapchat, UA.iphoneLinkedIn, UA.iphoneGoogleApp, UA.iphoneLine, UA.iphoneTwitter]) {
      assert.equal(installMode(phone(ua)), 'in-app', ua);
    }
  });

  test('social app browsers on Android', () => {
    for (const ua of [UA.androidInstagram, UA.androidTikTok, UA.androidWeChat]) {
      assert.equal(installMode(phone(ua)), 'in-app', ua);
    }
  });

  test('an iPhone webview we did not name is still in-app', () => {
    assert.equal(installMode(phone(UA.iphoneUnknownWebview)), 'in-app');
  });

  test('Chrome, Samsung Internet and Firefox on Android', () => {
    assert.equal(installMode(phone(UA.androidChrome)), 'android');
    assert.equal(installMode(phone(UA.samsungInternet)), 'android');
    assert.equal(installMode(phone(UA.androidFirefox)), 'android');
  });

  test('computers get the desktop screen', () => {
    for (const ua of [UA.macChrome, UA.macSafari, UA.windowsEdge, UA.linuxFirefox]) {
      assert.equal(installMode(computer(ua)), 'desktop', ua);
    }
  });

  test('a touchscreen Windows laptop is still a desktop', () => {
    assert.equal(installMode(computer(UA.windowsEdge, { maxTouchPoints: 10, coarsePointer: true })), 'desktop');
  });

  test('an unnamed touch-only tablet gets the browser-menu steps', () => {
    assert.equal(installMode(phone(UA.linuxFirefox)), 'android');
  });
});

describe('isIpad', () => {
  test('spots iPads by name or by touch on a "Mac"', () => {
    assert.equal(isIpad(UA.ipadSafari, 5), true);
    assert.equal(isIpad(UA.ipadAsMac, 5), true);
    assert.equal(isIpad(UA.macSafari, 0), false);
    assert.equal(isIpad(UA.iphoneSafari, 5), false);
  });
});

describe('signInLink', () => {
  test('keeps invite and lang, drops a spent Google code and errors', () => {
    assert.equal(
      signInLink('https://boxcuttersf.com', '?invite=abc&code=xyz&lang=es&error=access_denied&error_description=nope'),
      'https://boxcuttersf.com/portal/sign-in?invite=abc&lang=es',
    );
  });

  test('no query leaves a clean link', () => {
    assert.equal(signInLink('https://boxcuttersf.com', ''), 'https://boxcuttersf.com/portal/sign-in');
    assert.equal(signInLink('https://boxcuttersf.com', '?code=xyz'), 'https://boxcuttersf.com/portal/sign-in');
  });
});
