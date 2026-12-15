import { AdaptivePlaywrightCrawler, CheerioCrawler, Configuration, PlaywrightCrawler } from 'crawlee';

import type { Config } from './config.ts';
import type { PageContext, PageHandler } from './page-context.ts';
import { handleLinkedinJob, LINKEDIN_HOSTNAME } from './sites/linkedin.ts';
import { handleTeamlyzerJobs } from './sites/teamlyzer.ts';

/** Site-specific handlers, picked by the hostname of the page being crawled. */
const SITE_HANDLERS: Record<string, PageHandler> = {
    'pt.teamlyzer.com': handleTeamlyzerJobs,
    [LINKEDIN_HOSTNAME]: handleLinkedinJob,
};

/** Fallback for sites without a dedicated handler: store the title and follow same-hostname links. */
const handleGenericPage: PageHandler = async ({ request, parseWithCheerio, pushData, enqueueLinks, log }) => {
    const $ = await parseWithCheerio();
    const url = request.loadedUrl ?? request.url;
    const title = $('title').first().text().trim();

    log.info(`${title || '(no title)'} — ${url}`);
    await pushData({ url, title, h1: $('h1').first().text().trim() });
    await enqueueLinks();
};

const MAX_FAILED_REQUESTS = 3;

async function handlePage(context: PageContext): Promise<void> {
    const handler = SITE_HANDLERS[new URL(context.request.url).hostname] ?? handleGenericPage;
    await handler(context);
}

export function createCrawler({ mode, headless, maxRequests, delaySecs, linkedinJobsOnly }: Config) {
    let failedRequests = 0;
    const common = {
        maxRequestsPerCrawl: maxRequests,
        requestHandler: handlePage,

        // Politeness, so the target never sees a burst from our IP: one request at a time,
        // a pause between requests to the same domain, and robots.txt is obeyed (see `Config.linkedinJobsOnly`
        // for the one exception).
        maxConcurrency: 1,
        sameDomainDelaySecs: delaySecs,
        respectRobotsTxtFile: !linkedinJobsOnly,
        // A LinkedIn run saves its jobs itself, so its working state stays in memory and the stored crawl is untouched.
        configuration: new Configuration({ persistStorage: !linkedinJobsOnly }),
        maxRequestRetries: 1,

        // Requests that still fail after their retry usually mean we are being blocked or the site
        // is struggling. A few are tolerated (a job can be removed mid-crawl), then the whole crawl
        // stops instead of hammering the site with more requests.
        failedRequestHandler: async ({ request }: { request: { url: string } }, error: Error) => {
            failedRequests += 1;
            if (failedRequests >= MAX_FAILED_REQUESTS) {
                crawler.stop(`Stopping to protect the IP: ${failedRequests} requests failed, last ${request.url} (${error.message})`);
            }
        },
    };

    const crawler =
        mode === 'http'
            ? new CheerioCrawler(common)
            : mode === 'browser'
              ? new PlaywrightCrawler({ ...common, headless })
              : new AdaptivePlaywrightCrawler({ ...common, browserOptions: { headless } });

    return crawler;
}
