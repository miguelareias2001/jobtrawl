import {
    AdaptivePlaywrightCrawler,
    CheerioCrawler,
    PlaywrightCrawler,
    type AdaptivePlaywrightCrawlerContext,
    type CheerioCrawlingContext,
    type PlaywrightCrawlingContext,
} from 'crawlee';

import type { Config } from './config.ts';

type PageContext = AdaptivePlaywrightCrawlerContext | CheerioCrawlingContext | PlaywrightCrawlingContext;

/**
 * Runs for every page in every mode. It only uses helpers that exist on all
 * three crawler contexts, so the extraction logic is written once.
 */
async function handlePage({ request, parseWithCheerio, pushData, enqueueLinks, log }: PageContext): Promise<void> {
    const $ = await parseWithCheerio();
    const url = request.loadedUrl ?? request.url;
    const title = $('title').first().text().trim();

    log.info(`${title || '(no title)'} — ${url}`);
    await pushData({ url, title, h1: $('h1').first().text().trim() });

    // Same-hostname links only (Crawlee's default strategy).
    await enqueueLinks();
}

export function createCrawler({ mode, headless, maxRequests }: Config) {
    const common = { maxRequestsPerCrawl: maxRequests, requestHandler: handlePage };

    switch (mode) {
        case 'http':
            return new CheerioCrawler(common);
        case 'browser':
            return new PlaywrightCrawler({ ...common, headless });
        case 'adaptive':
            return new AdaptivePlaywrightCrawler({ ...common, browserOptions: { headless } });
    }
}
