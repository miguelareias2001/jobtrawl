import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseConfig } from './config.ts';

test('defaults to adaptive, headless, 50 pages, 5 s delay', () => {
    assert.deepEqual(parseConfig(['https://example.com']), {
        urls: ['https://example.com'],
        mode: 'adaptive',
        headless: true,
        maxRequests: 50,
        delaySecs: 5,
    });
});

test('reads mode, headful, max and delay', () => {
    const config = parseConfig(['https://a.com', 'https://b.com', '--mode=browser', '--headful', '--max=3', '--delay=1.5']);
    assert.deepEqual(config, {
        urls: ['https://a.com', 'https://b.com'],
        mode: 'browser',
        headless: false,
        maxRequests: 3,
        delaySecs: 1.5,
    });
});

test('rejects invalid input', () => {
    assert.throws(() => parseConfig([]), /start URL/);
    assert.throws(() => parseConfig(['ftp://example.com']), /Invalid URL/);
    assert.throws(() => parseConfig(['not a url']), /Invalid URL/);
    assert.throws(() => parseConfig(['https://example.com', '--mode=fast']), /Invalid mode/);
    assert.throws(() => parseConfig(['https://example.com', '--max=0']), /Invalid --max/);
    assert.throws(() => parseConfig(['https://example.com', '--delay=-1']), /Invalid --delay/);
    assert.throws(() => parseConfig(['https://example.com', '--mode=http', '--headful']), /no effect/);
});
