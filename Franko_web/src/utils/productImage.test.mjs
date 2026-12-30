import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { proxiedImageUrl, isRemoteImageUrl } from './productImage.mjs';

test('remote https image is proxied at the requested width as webp', () => {
  const url = proxiedImageUrl('https://cms.frankotrading.com/Media/Products_Images/a b.jpg', 640);
  assert.ok(url.startsWith('https://images.weserv.nl/?url='));
  assert.ok(url.includes('ssl%3Acms.frankotrading.com%2FMedia%2FProducts_Images%2Fa%20b.jpg'));
  assert.ok(url.includes('&w=640'));
  assert.ok(url.includes('&output=webp'));
});

test('remote http image is proxied without the ssl prefix', () => {
  const url = proxiedImageUrl('http://ct002.frankotrading.com:444/Media/x.png', 300);
  assert.ok(url.includes('ct002.frankotrading.com%3A444'));
  assert.ok(!url.includes('ssl%3A'));
  assert.ok(url.includes('&w=300'));
});

test('local, data, blob and empty sources pass through untouched', () => {
  assert.equal(proxiedImageUrl('/assets/banner-abc.webp', 640), '/assets/banner-abc.webp');
  assert.equal(proxiedImageUrl('data:image/svg+xml,%3Csvg/%3E', 640), 'data:image/svg+xml,%3Csvg/%3E');
  assert.equal(proxiedImageUrl('blob:https://x/123', 640), 'blob:https://x/123');
  assert.equal(proxiedImageUrl('', 640), '');
  assert.equal(proxiedImageUrl(null, 640), null);
  assert.equal(proxiedImageUrl(undefined, 640), undefined);
});

test('width is floored and clamped to a sane range', () => {
  assert.ok(proxiedImageUrl('https://h/i.jpg', 0).includes('&w=640'));
  assert.ok(proxiedImageUrl('https://h/i.jpg', 12.9).includes('&w=16'));
});

test('isRemoteImageUrl classifies sources', () => {
  assert.equal(isRemoteImageUrl('https://h/i.jpg'), true);
  assert.equal(isRemoteImageUrl(' http://h/i.jpg'), true);
  assert.equal(isRemoteImageUrl('/assets/i.jpg'), false);
  assert.equal(isRemoteImageUrl(''), false);
  assert.equal(isRemoteImageUrl(null), false);
});
