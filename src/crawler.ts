import { AdaptivePlaywrightCrawler, CheerioCrawler, PlaywrightCrawler } from 'crawlee';

import type { Config } from './config.ts';
import type { PageContext, PageHandler } from './page-context.ts';
import { handleTeamlyzerJobs } from './sites/teamlyzer.ts';

/** Site-specific handlers, picked by the hostname of the page being crawled. */
const SITE_HANDLERS: Record<string, PageHandler> = {
    'pt.teamlyzer.com': handleTeamlyzerJobs,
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

export function createCrawler({ mode, headless, maxRequests, delaySecs }: Config) {
    let failedRequests = 0;
    const common = {
        maxRequestsPerCrawl: maxRequests,
        requestHandler: handlePage,

        // Politeness, so the target never sees a burst from our IP: one request at a time,
        // a pause between requests to the same domain, and robots.txt is obeyed.
        maxConcurrency: 1,
        sameDomainDelaySecs: delaySecs,
        respectRobotsTxtFile: true,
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
