import type { AdaptivePlaywrightCrawlerContext, CheerioCrawlingContext, PlaywrightCrawlingContext } from 'crawlee';

/** Handlers only use helpers that exist on all three crawler contexts, so they run in every mode. */
export type PageContext = AdaptivePlaywrightCrawlerContext | CheerioCrawlingContext | PlaywrightCrawlingContext;

export type PageHandler = (context: PageContext) => Promise<void>;
