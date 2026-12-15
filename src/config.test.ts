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
        linkedinJobsOnly: false,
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
        linkedinJobsOnly: false,
    });
});

test('treats a run as LinkedIn jobs only when every URL is a single LinkedIn job', () => {
    const config = parseConfig(['https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=ts']);
    assert.deepEqual(config.urls, ['https://www.linkedin.com/jobs/view/4012345678']);
    assert.equal(config.linkedinJobsOnly, true);

    assert.equal(parseConfig(['https://www.linkedin.com/jobs/search/?keywords=ts']).linkedinJobsOnly, false);
    assert.throws(() => parseConfig(['https://www.linkedin.com/jobs/view/4012345678', 'https://example.com']), /on their own/);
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
