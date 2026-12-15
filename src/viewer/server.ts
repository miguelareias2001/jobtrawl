import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

/** Jobs of the last crawl, and the LinkedIn jobs fetched one by one (which later crawls do not erase). */
const JOB_DIRS = ['datasets/default/', 'linkedin/'].map((dir) => new URL(`../../storage/${dir}`, import.meta.url));
const PAGE = new URL('./index.html', import.meta.url);
const PORT = Number(process.env.PORT ?? 4173);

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

const server = createServer(async (request, response) => {
    try {
        if (request.url === '/api/jobs') {
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(await readJobs());
        } else if (request.url === '/') {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(await readFile(PAGE));
        } else {
            response.writeHead(404).end('Not found');
        }
    } catch (error) {
        console.error(error);
        response.writeHead(500).end('Could not read the stored jobs');
    }
});

// Local only: the page is for the person running the crawler.
server.listen(PORT, '127.0.0.1', () => console.log(`Vagas em http://localhost:${PORT}`));
