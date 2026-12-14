import type { CheerioAPI } from 'cheerio';

import type { PageHandler } from '../page-context.ts';

export interface TeamlyzerJob {
    id: string | null;
    url: string;
    title: string;
    role: string | null;
    company: string | null;
    companyUrl: string | null;
    companyRating: number | null;
    companyReviews: number | null;
    location: string | null;
    workRegime: string | null;
    seniority: string | null;
    salary: string | null;
    salaryPeriod: string | null;
    postedAgo: string | null;
    tags: string[];
    promoted: boolean;
    isNew: boolean;
}

const clean = (value: string): string | null => value.replace(/\s+/g, ' ').trim() || null;

/** Resolves a link and keeps it only when it is a web URL, so `javascript:` and similar never reach the dataset. */
const webUrl = (href: string | undefined, pageUrl: string): URL | null => {
    if (!href || !URL.canParse(href, pageUrl)) return null;
    const url = new URL(href, pageUrl);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
};

const toNumber = (value: string | null): number | null => {
    const match = value?.match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(',', '.')) : null;
};

/** Extracts every job card of a `/companies/jobs` listing page. */
export function parseJobs($: CheerioAPI, pageUrl: string): TeamlyzerJob[] {
    return $('.jobcard')
        .toArray()
        .flatMap((element) => {
            const card = $(element);
            const text = (selector: string) => clean(card.find(selector).first().text());

            const title = text('.jobcard__title-link');
            const jobUrl = webUrl(card.find('.jobcard__title-link').attr('href'), pageUrl);
            // The job URL is crawled next, so it must stay on the site of the listing.
            if (!title || jobUrl?.origin !== new URL(pageUrl).origin) return [];
            const url = jobUrl.href;

            // "Porto (Regime: Híbrido)" -> location "Porto", workRegime "Híbrido"
            const rawLocation = text('.jobcard__location');
            const regime = rawLocation?.match(/^(.*?)\s*\(Regime:\s*(.+)\)$/);

            const salary = card.find('.jobcard__salary').first().clone();
            salary.find('.jobcard__salary-label').remove();

            return [
                {
                    id: url.match(/-(\d+)$/)?.[1] ?? null,
                    url,
                    title,
                    role: text('.role-tag'),
                    company: text('.jobcard__company'),
                    companyUrl: webUrl(card.find('.jobcard__company').attr('href'), pageUrl)?.href ?? null,
                    companyRating: toNumber(text('.jobcard__rating')),
                    companyReviews: toNumber(text('.jobcard__reviews')),
                    location: regime ? clean(regime[1]) : rawLocation,
                    workRegime: regime ? clean(regime[2]) : null,
                    seniority: text('.jobcard__seniority'),
                    salary: clean(salary.text()),
                    salaryPeriod: text('.jobcard__salary-label'),
                    postedAgo: text('.jobcard__on-site'),
                    tags: card
                        .find('.jobcard__tag')
                        .toArray()
                        .flatMap((tag) => clean($(tag).text()) ?? []),
                    promoted: card.find('.jobcard__promoted-badge').length > 0,
                    isNew: card.find('.jobcard__new-badge').length > 0,
                },
            ];
        });
}

export interface TeamlyzerJobDetail {
    summary: string | null;
    /** Titled lists of the description, e.g. "O que vais fazer", "O que é pedido", "Valorizado". */
    sections: { title: string; items: string[] }[];
    applyUrl: string | null;
    applyClicks: number | null;
    highDemand: boolean;
    companyAbout: string | null;
    interviewTime: string | null;
    /** 0-100, from the interview reviews of the company. */
    interviewDifficulty: number | null;
    interviewProcess: string | null;
    benefits: string[];
    values: string[];
}

/** Extracts the detail panel of a job page. Returns null when the page has no job panel. */
export function parseJobDetail($: CheerioAPI, pageUrl: string): TeamlyzerJobDetail | null {
    // The panel comes alone (XHR response) or inside the full page (browser navigation).
    const panel = $('.jobdetail').length > 0 ? $('.jobdetail').first() : $('body');
    if (panel.find('.jobdetail__title').length === 0) return null;

    const text = (selector: string) => clean(panel.find(selector).first().text());
    const texts = (elements: ReturnType<typeof panel.find>) => elements.toArray().flatMap((element) => clean($(element).text()) ?? []);
    const block = (heading: string) => panel.find('h4.small-title').filter((_, h4) => $(h4).text().includes(heading)).first().parent();

    const about = panel.find('.jobdetail__about').first().clone();
    about.find('a').remove();
    const difficulty = block('Investimento de tempo').find('.progress-bar[aria-valuenow]').attr('aria-valuenow');

    return {
        summary: text('.jobdescription__summary'),
        sections: panel
            .find('.jobdescription__title')
            .toArray()
            .flatMap((heading) => {
                const title = clean($(heading).text());
                const items = texts($(heading).nextAll('.jobdescription__list').first().find('li'));
                return title && items.length > 0 ? [{ title, items }] : [];
            }),
        applyUrl: webUrl(panel.find('.jobdetail__apply').attr('href'), pageUrl)?.href ?? null,
        applyClicks: toNumber(text('.jobdetail__clicks')),
        highDemand: panel.find('.jobdetail__demand').length > 0,
        companyAbout: clean(about.text()),
        interviewTime: clean(block('Investimento de tempo').find('.size-h2').first().text()),
        interviewDifficulty: difficulty ? Number(difficulty) : null,
        interviewProcess: text('.interview_process'),
        benefits: texts(block('Benefícios').find('.values_list li')),
        values: texts(block('Valores e cultura').find('.values_list li')),
    };
}

/** A job that closed after it was listed: the site answers 410 with a "this job is no longer open" page. */
export const isClosedJob = ($: CheerioAPI): boolean => $('.jobgone').length > 0;

const JOB_LABEL = 'job';

// The site's own job panel loads a job with these headers and gets only the panel (about 26 KB)
// instead of the full page with the whole listing again (about 430 KB).
const PANEL_HEADERS = { 'X-Requested-With': 'XMLHttpRequest', 'X-Job-Panel': 'board' };

/** Listing pages give the card fields and the job URLs; each job page adds the description. */
export const handleTeamlyzerJobs: PageHandler = async ({ request, parseWithCheerio, pushData, addRequests, enqueueLinks, log }) => {
    const pageUrl = request.loadedUrl ?? request.url;
    const $ = await parseWithCheerio();

    if (request.label === JOB_LABEL) {
        // Listings can still show a job for a while after it closed: skip it, it is not a failure.
        if (isClosedJob($)) {
            log.info(`Job already closed, skipped: ${pageUrl}`);
            return;
        }

        const detail = parseJobDetail($, pageUrl);
        // No panel means the markup changed or we were served a block page: fail loudly.
        if (!detail) throw new Error(`No job panel found on ${pageUrl}`);

        await pushData({ ...(request.userData.job as TeamlyzerJob), ...detail });
        return;
    }

    const jobs = parseJobs($, pageUrl);
    if (jobs.length === 0) throw new Error(`No job cards found on ${pageUrl}`);
    log.info(`${jobs.length} jobs on ${pageUrl}`);

    // Promoted jobs repeat on every page; the request queue drops URLs it has already seen.
    await addRequests(jobs.map((job) => ({ url: job.url, headers: PANEL_HEADERS, userData: { label: JOB_LABEL, job } })));

    // `?page=1` is the same page as the bare listing URL.
    await enqueueLinks({ selector: '#jobboard-pagination a', exclude: [/[?&]page=1$/] });
};
