# jobtrawl

Build your own database of job ads and browse it on your computer.

jobtrawl crawls job boards slowly and politely, saves every job (description,
requirements, salary, benefits, interview details) as a JSON file, and shows
them in a local page with search and filters.

Supported sites so far: [Teamlyzer](https://pt.teamlyzer.com/companies/jobs).

## Use it

You need [Node.js](https://nodejs.org) 22.15 or newer.

```bash
npm install
```

Crawl the jobs:

```bash
npm start -- https://pt.teamlyzer.com/companies/jobs --mode=http --max=2000 --delay=3
```

Open them in the browser at http://localhost:4173:

```bash
npm run view
```

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `--mode` | `adaptive` | `http` (fast, no browser), `browser`, or `adaptive` (picks per page) |
| `--headful` | off | Show the browser window |
| `--max` | `50` | Most pages to request in one run |
| `--delay` | `5` | Seconds between requests to the same site |

## Being a good guest

jobtrawl makes one request at a time, waits between requests, follows
`robots.txt`, and stops after 3 failed requests. Keep it that way: check each
site's terms before you crawl it, and keep the data for your own use.

## Add a site

Write a handler in `src/sites/` (see `teamlyzer.ts`), add a test with a small
HTML fixture, and register the hostname in `SITE_HANDLERS` in `src/crawler.ts`.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free for personal and other
noncommercial use. Commercial use needs permission from the author.
