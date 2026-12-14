import { parseConfig, USAGE, type Config } from './config.ts';
import { createCrawler } from './crawler.ts';

let config: Config;
try {
    config = parseConfig(process.argv.slice(2));
} catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(1);
}

await createCrawler(config).run(config.urls);
