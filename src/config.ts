import { parseArgs } from 'node:util';

export const MODES = ['adaptive', 'http', 'browser'] as const;
export type Mode = (typeof MODES)[number];

export interface Config {
    urls: string[];
    mode: Mode;
    headless: boolean;
    maxRequests: number;
}

export const USAGE = `Usage: npm start -- <url...> [--mode=${MODES.join('|')}] [--headful] [--max=<n>]

  --mode     adaptive (default): HTTP first, browser only when the page needs it
             http: plain HTTP requests only
             browser: always render in a browser
  --headful  show the browser window (adaptive and browser modes)
  --max      maximum number of pages to crawl (default 50)`;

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

    return { urls: positionals, mode: values.mode, headless: !values.headful, maxRequests };
}
