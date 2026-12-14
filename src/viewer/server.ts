import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const DATASET_DIR = new URL('../../storage/datasets/default/', import.meta.url);
const PAGE = new URL('./index.html', import.meta.url);
const PORT = Number(process.env.PORT ?? 4173);

/** The crawler stores one JSON file per job; join them into a single JSON array. */
async function readJobs(): Promise<string> {
    const files = await readdir(DATASET_DIR).catch((error: NodeJS.ErrnoException) => {
        // No dataset yet just means nothing was crawled.
        if (error.code === 'ENOENT') return [];
        throw error;
    });
    const items = await Promise.all(
        files
            .filter((file) => /^\d+\.json$/.test(file))
            .sort()
            .map((file) => readFile(new URL(file, DATASET_DIR), 'utf8')),
    );
    return `[${items.join(',')}]`;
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
