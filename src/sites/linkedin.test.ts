import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { load } from 'cheerio';

import { linkedinJobUrl, parseLinkedinJob } from './linkedin.ts';

test('reduces every form of a LinkedIn job link to its public page', () => {
    const expected = 'https://www.linkedin.com/jobs/view/4012345678';
    assert.equal(linkedinJobUrl('https://www.linkedin.com/jobs/view/4012345678'), expected);
    assert.equal(linkedinJobUrl('https://pt.linkedin.com/jobs/view/typescript-developer-at-acme-4012345678?trk=public_jobs'), expected);
    assert.equal(linkedinJobUrl('https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=ts'), expected);
});

test('rejects LinkedIn pages that are not one job and look-alike hosts', () => {
    assert.equal(linkedinJobUrl('https://www.linkedin.com/jobs/search/?keywords=ts'), null);
    assert.equal(linkedinJobUrl('https://www.linkedin.com/in/someone'), null);
    assert.equal(linkedinJobUrl('https://notlinkedin.com/jobs/view/4012345678'), null);
    assert.equal(linkedinJobUrl('https://www.linkedin.com/jobs/search/?currentJobId=12abc'), null);
});

test('parses the public page of a job', () => {
    const html = readFileSync(new URL('./fixtures/linkedin-job.html', import.meta.url), 'utf8');
    assert.deepEqual(parseLinkedinJob(load(html), 'https://www.linkedin.com/jobs/view/4012345678'), {
        source: 'linkedin',
        id: '4012345678',
        url: 'https://www.linkedin.com/jobs/view/4012345678',
        title: 'Full Stack Engineer',
        company: 'Acme',
        companyUrl: 'https://www.linkedin.com/company/acme',
        location: 'Lisbon, Portugal',
        seniority: 'Entry level',
        employmentType: 'Full-time',
        role: null,
        industries: 'Climate Data and Analytics',
        postedAgo: '3 weeks ago',
        applicants: 'Over 200 applicants',
        summary: 'Acme builds sensors for cities. We are growing fast.',
        sections: [
            { title: 'You will be responsible for:', items: ['Building dashboards.', 'Keeping the data pipeline healthy.'] },
            { title: 'Your profile', items: ['3 years of experience', 'Fluent in English'] },
        ],
    });
});

test('returns null for a page without a job, such as the login page', () => {
    assert.equal(parseLinkedinJob(load('<html><body><form class="login"></form></body></html>'), 'https://www.linkedin.com/jobs/view/4012345678'), null);
});
