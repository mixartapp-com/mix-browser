const test = require('node:test');
const assert = require('node:assert/strict');
const { isAuthUrl, isAuthHost, providerName } = require('../scripts/auth-policy');

test('auth-policy: известные IdP-хосты распознаются', () => {
  const positives = [
    'https://accounts.google.com/signin/v2/identifier',
    'https://accounts.google.ru/ServiceLogin',
    'https://accounts.google.co.uk/signin',
    'https://passport.yandex.ru/auth',
    'https://passport.yandex.com/auth',
    'https://id.vk.com/auth',
    'https://oauth.vk.com/access_token',
    'https://account.mail.ru/login',
    'https://login.mail.ru/',
    'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    'https://login.live.com/oauth20_authorize.srf',
    'https://appleid.apple.com/auth/authorize',
    'https://www.facebook.com/dialog/oauth?client_id=1',
    'https://github.com/login/oauth/authorize?client_id=1',
    'https://discord.com/oauth2/authorize?client_id=1',
  ];
  for (const url of positives) assert.equal(isAuthUrl(url), true, url);
});

test('auth-policy: типовые login-хосты и пути любого сайта', () => {
  assert.equal(isAuthUrl('https://login.example.com/'), true);
  assert.equal(isAuthUrl('https://auth.service.org/callback'), true);
  assert.equal(isAuthUrl('https://sso.corp.internal/login'), true);
  assert.equal(isAuthUrl('https://example.com/users/signin'), true);
  assert.equal(isAuthUrl('https://example.com/api/auth/callback/google'), true);
  assert.equal(isAuthUrl('https://example.com/oauth/authorize?response_type=code'), true);
  assert.equal(isAuthHost('LOGIN.Example.COM.'), true); // generic login.* — auth-хост, регистр/точка не важны
  assert.equal(isAuthHost('www.yandex.ru'), false);
  assert.equal(isAuthHost('passport.yandex.ru'), true);
  assert.equal(isAuthHost('accounts.google.com'), true);
});

test('auth-policy: обычные страницы не считаются входом', () => {
  const negatives = [
    'https://www.google.com/search?q=login',
    'https://www.google.com/maps',
    'https://yandex.ru/search/?text=auth',
    'https://yandex.ru/pogoda/moscow',
    'https://vk.com/feed',
    'https://vk.com/@book-page',
    'https://mail.ru/',
    'https://example.com/blog/login-tips-and-tricks',
    'https://example.com/author/john',
    'https://example.com/products/authorize-kit',
    'https://suruuk.ru/search?q=oauth',
    'about:blank',
    'file:///D:/index.html',
    '',
    'not-a-url',
  ];
  for (const url of negatives) assert.equal(isAuthUrl(url), false, url);
});

test('auth-policy: providerName для подсказки UI', () => {
  assert.equal(providerName('https://accounts.google.com/signin'), 'Google');
  assert.equal(providerName('https://passport.yandex.ru/auth'), 'Яндекс');
  assert.equal(providerName('https://id.vk.com/'), 'VK');
  assert.equal(providerName('https://login.mail.ru/'), 'Mail.ru');
  assert.equal(providerName('https://login.example.com/'), 'login.example.com');
  assert.equal(providerName(''), '');
});
