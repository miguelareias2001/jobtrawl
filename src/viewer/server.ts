import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { LINKEDIN_JOB_DIR, linkedinJobUrl } from '../sites/linkedin.ts';

const CRAWLER = fileURLToPath(new URL('../main.ts', import.meta.url));
const PAGE = new URL('./index.html', import.meta.url);
const PORT = Number(process.env.PORT ?? 4173);

/** Jobs of the last crawl, and the LinkedIn jobs fetched one by one (which later crawls do not erase). */
const JOB_DIRS = [new URL('../../storage/datasets/default/', import.meta.url), LINKEDIN_JOB_DIR];

/** The crawler stores one JSON file per job; join them into a single JSON array. */
async function readJobs(): Promise<string> {
    const items = await Promise.all(
        JOB_DIRS.map(async (dir) => {
            const files = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
                // A missing folder just means nothing was saved there yet.
                if (error.code === 'ENOENT') return [];
                throw error;
            });
            return Promise.all(
                files
                    .filter((file) => /^\d+\.json$/.test(file))
                    .sort()
                    .map((file) => readFile(new URL(file, dir), 'utf8')),
            );
        }),
    );
    return `[${items.flat().join(',')}]`;
}

/** Sites whose jobs can be saved one at a time from a link: how to recognise the link and where the job lands. */
const SINGLE_JOB_SITES: Record<string, { jobUrl: (url: string) => string | null; dir: URL }> = {
    linkedin: { jobUrl: linkedinJobUrl, dir: LINKEDIN_JOB_DIR },
};

class BadRequest extends Error {}

async function readBody(request: IncomingMessage): Promise<unknown> {
    // A JSON content type cannot be sent by another website without a CORS preflight, which this server never
    // answers: only this page can make the crawler fetch something.
    if (request.headers['content-type'] !== 'application/json') throw new BadRequest('Expected JSON');
    let body = '';
    for await (const chunk of request) {
        body += chunk;
        if (body.length > 10_000) throw new BadRequest('Request too large');
    }
    try {
        return JSON.parse(body);
    } catch {
        throw new BadRequest('Invalid JSON');
    }
}

let fetching = false;

/** Runs the crawler on one job link, the same way `npm start -- <link>` does, and returns the id of the saved job. */
async function saveJob(body: unknown): Promise<string> {
    const { site, url } = (body ?? {}) as { site?: unknown; url?: unknown };
    const target = typeof site === 'string' && Object.hasOwn(SINGLE_JOB_SITES, site) ? SINGLE_JOB_SITES[site] : null;
    const jobUrl = target && typeof url === 'string' ? target.jobUrl(url) : null;
    if (!target || !jobUrl) throw new BadRequest('Not a job link of that site');
    // One at a time, so a second click can never double the requests to the site.
    if (fetching) throw new BadRequest('Another job is being saved');

    fetching = true;
    const started = Date.now();
    try {
        await promisify(execFile)(process.execPath, ['--import', 'tsx', CRAWLER, jobUrl, '--mode=http'], { timeout: 120_000 });
    } finally {
        fetching = false;
    }

    // The crawler ends normally even when the page could not be fetched or read: the job file tells.
    const id = jobUrl.match(/\d+$/)![0];
    const saved = await stat(new URL(`${id}.json`, target.dir)).catch(() => null);
    if (!saved || saved.mtimeMs < started) throw new Error(`The crawler did not save ${jobUrl}`);
    return id;
}

/**
 * True when the request was addressed to this server by its local name and, if a page sent it, by this server's
 * own page. A website that points its own domain at 127.0.0.1 (DNS rebinding) fails the first check, and any
 * other website fails the second, so neither can read the stored jobs or make the crawler fetch something.
 */
function isLocalRequest({ headers }: IncomingMessage): boolean {
    const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    return hosts.includes(headers.host ?? '') && (headers.origin === undefined || hosts.includes(headers.origin.replace(/^http:\/\//, '')));
}

const server = createServer(async (request, response) => {
    try {
        if (!isLocalRequest(request)) {
            response.writeHead(403).end('Forbidden');
            return;
        }
        if (request.url === '/api/jobs' && request.method === 'POST') {
            const id = await saveJob(await readBody(request));
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ id }));
        } else if (request.url === '/api/jobs') {
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(await readJobs());
        } else if (request.url === '/') {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(await readFile(PAGE));
        } else {
            response.writeHead(404).end('Not found');
        }
    } catch (error) {
        if (error instanceof BadRequest) {
            response.writeHead(400).end(error.message);
            return;
        }
        console.error(error);
        response.writeHead(500).end('Could not complete the request');
    }
});

// Local only: the page is for the person running the crawler.
server.listen(PORT, '127.0.0.1', () => console.log(`Vagas em http://localhost:${PORT}`));
