import { mkdir, writeFile } from 'node:fs/promises';

import type { Cheerio, CheerioAPI } from 'cheerio';
import type { AnyNode, Element } from 'domhandler';

import type { PageHandler } from '../page-context.ts';
import { clean, webUrl } from './shared.ts';

export const LINKEDIN_HOSTNAME = 'www.linkedin.com';

/**
 * Turns any link to one LinkedIn job into the address of its public page, or null when the URL is not one job.
 * Accepts `/jobs/view/<id>`, `/jobs/view/<slug>-<id>`, country subdomains, and search pages opened on a job
 * (`?currentJobId=<id>`).
 */
export function linkedinJobUrl(url: string): string | null {
    if (!URL.canParse(url)) return null;
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) return null;

    const id = pathname.match(/^\/jobs\/view\/(?:.*-)?(\d+)\/?$/)?.[1] ?? searchParams.get('currentJobId')?.match(/^\d+$/)?.[0];
    return id ? `https://${LINKEDIN_HOSTNAME}/jobs/view/${id}` : null;
}

export interface LinkedinJob {
    source: 'linkedin';
    id: string;
    url: string;
    title: string;
    company: string | null;
    companyUrl: string | null;
    location: string | null;
    seniority: string | null;
    employmentType: string | null;
    role: string | null;
    industries: string | null;
    postedAgo: string | null;
    applicants: string | null;
    /** Text of the description that comes before its first heading. */
    summary: string | null;
    /** The rest of the description, split at its bold headings. */
    sections: { title: string; items: string[] }[];
}

/**
 * Splits the free-form description into the text before the first bold heading and one section per heading.
 * Ads are written as paragraphs, as lists, or as loose text broken with `<br>`: every line that is entirely
 * bold starts a section, and every other line or list item belongs to the section above it.
 */
function parseDescription($: CheerioAPI, markup: Cheerio<Element>): Pick<LinkedinJob, 'summary' | 'sections'> {
    const intro: string[] = [];
    const sections: LinkedinJob['sections'] = [];
    let line: { text: string; bold: boolean }[] = [];

    const endLine = () => {
        const parts = line.filter((part) => part.text.trim());
        const text = clean(parts.map((part) => part.text).join(''));
        line = [];
        if (!text) return;
        if (parts.every((part) => part.bold)) sections.push({ title: text, items: [] });
        else (sections.at(-1)?.items ?? intro).push(text);
    };

    const walk = (nodes: AnyNode[]) => {
        for (const node of nodes) {
            const name = node.type === 'tag' ? node.name : null;
            if (name === 'br') {
                endLine();
            } else if (name === 'ul' || name === 'ol') {
                endLine();
                (sections.at(-1)?.items ?? intro).push(...$(node).find('li').toArray().flatMap((li) => clean($(li).text()) ?? []));
            } else if (name === 'p' || name === 'div') {
                endLine();
                walk($(node).contents().toArray());
                endLine();
            } else {
                line.push({ text: $(node).text(), bold: name === 'strong' || name === 'b' });
            }
        }
    };
    walk(markup.contents().toArray());
    endLine();

    return { summary: intro.join(' ') || null, sections: sections.filter((section) => section.items.length > 0) };
}

/**
 * Extracts the public page of one job. Returns null when the page shows no job, which is what a login wall looks like.
 * The criteria (seniority, employment type, ...) are found by their English labels: the page comes in English
 * when requested from `www.linkedin.com` without a session.
 */
export function parseLinkedinJob($: CheerioAPI, url: string): LinkedinJob | null {
    const text = (selector: string) => clean($(selector).first().text());
    const title = text('.top-card-layout__title');
    const id = url.match(/\d+$/)?.[0];
    if (!title || !id) return null;

    const criteria = new Map(
        $('.description__job-criteria-item')
            .toArray()
            .map((item) => [clean($(item).find('.description__job-criteria-subheader').text()), clean($(item).find('.description__job-criteria-text').text())]),
    );
    const companyUrl = webUrl($('.topcard__org-name-link').attr('href'), url);
    if (companyUrl) companyUrl.search = '';

    return {
        source: 'linkedin',
        id,
        url,
        title,
        company: text('.topcard__org-name-link'),
        companyUrl: companyUrl?.href ?? null,
        location: text('.topcard__flavor--bullet'),
        seniority: criteria.get('Seniority level') ?? null,
        employmentType: criteria.get('Employment type') ?? null,
        role: criteria.get('Job function') ?? null,
        industries: criteria.get('Industries') ?? null,
        postedAgo: text('.posted-time-ago__text'),
        applicants: text('.num-applicants__caption'),
        ...parseDescription($, $('.show-more-less-html__markup').first()),
    };
}

/** Jobs fetched one by one are kept here, one file per job id: later crawls do not erase them, and fetching a job again replaces it. */
export const LINKEDIN_JOB_DIR = new URL('../../storage/linkedin/', import.meta.url);

/** Saves the one job on the page. It follows no links: LinkedIn only ever gets the requests the person asked for. */
export const handleLinkedinJob: PageHandler = async ({ request, parseWithCheerio, log }) => {
    const job = parseLinkedinJob(await parseWithCheerio(), request.url);
    // No job means the markup changed or we were sent to the login page: fail loudly.
    if (!job) throw new Error(`No job found on ${request.url}`);

    await mkdir(LINKEDIN_JOB_DIR, { recursive: true });
    await writeFile(new URL(`${job.id}.json`, LINKEDIN_JOB_DIR), JSON.stringify(job, null, 4));
    log.info(`Saved "${job.title}" at ${job.company ?? '(unknown company)'}`);
};
