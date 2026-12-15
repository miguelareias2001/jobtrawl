/** Collapses whitespace; null when nothing is left. */
export const clean = (value: string): string | null => value.replace(/\s+/g, ' ').trim() || null;

/** Resolves a link and keeps it only when it is a web URL, so `javascript:` and similar never reach the stored jobs. */
export const webUrl = (href: string | undefined, pageUrl: string): URL | null => {
    if (!href || !URL.canParse(href, pageUrl)) return null;
    const url = new URL(href, pageUrl);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
};
