import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { load } from 'cheerio';

import { isClosedJob, parseJobDetail, parseJobs } from './teamlyzer.ts';

const html = readFileSync(new URL('./fixtures/teamlyzer-jobs.html', import.meta.url), 'utf8');
const jobs = parseJobs(load(html), 'https://pt.teamlyzer.com/companies/jobs');

test('parses a promoted card without salary', () => {
    assert.deepEqual(jobs[0], {
        id: '22274',
        url: 'https://pt.teamlyzer.com/companies/acme/job/product-manager-digital-trust-22274',
        title: 'Product manager - digital trust',
        role: 'Gestor de produto',
        company: 'Acme',
        companyUrl: 'https://pt.teamlyzer.com/companies/acme',
        companyRating: 3.5,
        companyReviews: 125,
        location: 'Portugal',
        workRegime: 'Escolha do trabalhador',
        seniority: 'Sénior',
        salary: null,
        salaryPeriod: null,
        postedAgo: 'Há 4 semanas',
        tags: ['research', 'networks'],
        promoted: true,
        isNew: false,
    });
});

test('parses a new card with salary and missing optional fields', () => {
    assert.equal(jobs.length, 2);
    assert.deepEqual(jobs[1], {
        id: '30001',
        url: 'https://pt.teamlyzer.com/companies/globex/job/java-developer-30001',
        title: 'Java developer',
        role: 'Backend',
        company: 'Globex',
        companyUrl: 'https://pt.teamlyzer.com/companies/globex',
        companyRating: 4,
        companyReviews: 62,
        location: 'Porto',
        workRegime: 'Híbrido',
        seniority: null,
        salary: '€52k - 60k',
        salaryPeriod: 'Bruto anual',
        postedAgo: null,
        tags: ['java'],
        promoted: false,
        isNew: true,
    });
});

test('returns nothing for a page without job cards', () => {
    assert.deepEqual(parseJobs(load('<html><body><h1>Blocked</h1></body></html>'), 'https://pt.teamlyzer.com/'), []);
});

test('parses the detail panel of a job', () => {
    const panel = readFileSync(new URL('./fixtures/teamlyzer-job.html', import.meta.url), 'utf8');

    assert.deepEqual(parseJobDetail(load(panel), 'https://pt.teamlyzer.com/companies/acme/job/backend-developer-1'), {
        summary: 'Constrói a API de pagamentos.',
        sections: [
            { title: 'O que vais fazer', items: ['Desenhar serviços', 'Rever código'] },
            { title: 'O que é pedido', items: ['3 anos de Python'] },
        ],
        applyUrl: 'https://pt.teamlyzer.com/companies/get-job/abc-123?v=jobpage',
        applyClicks: 209,
        highDemand: true,
        companyAbout: 'Fazemos pagamentos.',
        interviewTime: '2 h 11 min',
        interviewDifficulty: 44,
        interviewProcess: 'Duas entrevistas e um teste.',
        benefits: ['Seguro de saúde', 'Dias extra'],
        values: ['Unit testing'],
    });
});

test('returns null for a page without a job panel', () => {
    assert.equal(parseJobDetail(load('<html><body>Blocked</body></html>'), 'https://pt.teamlyzer.com/x'), null);
});

test('drops job links that leave the site and links that are not web URLs', () => {
    const card = (jobHref: string, companyHref: string) =>
        `<div class="jobcard"><a class="jobcard__title-link" href="${jobHref}">Dev</a><a class="jobcard__company" href="${companyHref}">Acme</a></div>`;
    const page = 'https://pt.teamlyzer.com/companies/jobs';

    assert.deepEqual(parseJobs(load(card('https://evil.example/job-1', '/companies/acme')), page), []);
    assert.deepEqual(parseJobs(load(card('javascript:alert(1)', '/companies/acme')), page), []);
    assert.equal(parseJobs(load(card('/companies/acme/job/dev-1', 'javascript:alert(1)')), page)[0]?.companyUrl, null);

    const panel = '<div class="jobdetail"><h1 class="jobdetail__title">Dev</h1><a class="jobdetail__apply" href="javascript:alert(1)">Concorrer</a></div>';
    assert.equal(parseJobDetail(load(panel), page)?.applyUrl, null);
});

test('recognises the page of a job that already closed', () => {
    assert.equal(isClosedJob(load('<div class="jobgone"><h1 class="jobgone__title">Esta vaga já não está aberta</h1></div>')), true);
    assert.equal(isClosedJob(load('<div class="jobdetail"><h1 class="jobdetail__title">Dev</h1></div>')), false);
});
