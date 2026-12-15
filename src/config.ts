import { parseArgs } from 'node:util';

import { linkedinJobUrl } from './sites/linkedin.ts';

export const MODES = ['adaptive', 'http', 'browser'] as const;
export type Mode = (typeof MODES)[number];

export interface Config {
    urls: string[];
    mode: Mode;
    headless: boolean;
    maxRequests: number;
    delaySecs: number;
    /**
     * True when every start URL is a single LinkedIn job, a run that differs in two ways. LinkedIn's robots.txt
     * disallows everything, so it is not consulted: the job the person asked for by URL is fetched anyway, and
     * that handler follows no links. And the run keeps its working state in memory, so the stored crawl is not erased.
     */
    linkedinJobsOnly: boolean;
}

export const USAGE = `Usage: npm start -- <url...> [--mode=${MODES.join('|')}] [--headful] [--max=<n>] [--delay=<secs>]

  --mode     adaptive (default): HTTP first, browser only when the page needs it
             http: plain HTTP requests only
             browser: always render in a browser
  --headful  show the browser window (adaptive and browser modes)
  --max      maximum number of pages to crawl (default 50)
  --delay    seconds to wait between requests to the same domain (default 5)`;

function isMode(value: string): value is Mode {
    return (MODES as readonly string[]).includes(value);
}

export function parseConfig(argv: string[]): Config {
    const { values, positionals } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
            mode: { type: 'string', default: 'adaptive' },
            headful: { type: 'boolean', default: false },
            max: { type: 'string', default: '50' },
            delay: { type: 'string', default: '5' },
        },
    });

    if (positionals.length === 0) throw new Error('At least one start URL is required.');
    for (const url of positionals) {
        const protocol = URL.canParse(url) ? new URL(url).protocol : '';
        if (protocol !== 'http:' && protocol !== 'https:') throw new Error(`Invalid URL: ${url}`);
    }

    if (!isMode(values.mode)) throw new Error(`Invalid mode: ${values.mode}`);
    if (values.headful && values.mode === 'http') throw new Error('--headful has no effect in http mode.');

    const maxRequests = Number(values.max);
    if (!Number.isInteger(maxRequests) || maxRequests < 1) throw new Error(`Invalid --max: ${values.max}`);

    const delaySecs = Number(values.delay);
    if (!Number.isFinite(delaySecs) || delaySecs < 0) throw new Error(`Invalid --delay: ${values.delay}`);

    const linkedinJobs = positionals.flatMap((url) => linkedinJobUrl(url) ?? []);
    if (linkedinJobs.length > 0 && linkedinJobs.length < positionals.length) {
        throw new Error('LinkedIn job URLs must be run on their own, not together with other URLs.');
    }
    const linkedinJobsOnly = linkedinJobs.length > 0;

    return {
        urls: linkedinJobsOnly ? linkedinJobs : positionals,
        mode: values.mode,
        headless: !values.headful,
        maxRequests,
        delaySecs,
        linkedinJobsOnly,
    };
}
