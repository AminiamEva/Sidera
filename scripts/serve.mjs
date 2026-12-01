#!/usr/bin/env node
/**
 * Tiny static server for the built site. Serves dist/ under a configurable
 * base path so the Playwright suite exercises the GitHub Pages project URL
 * (https://<user>.github.io/Sidera/) rather than only a domain root.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 4173);
const base = `/${(process.argv[4] ?? '/').replace(/^\/|\/$/g, '')}/`.replace('//', '/');
const prefix = base === '/' ? '' : base.slice(0, -1);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  if (prefix && pathname === '/') {
    res.writeHead(302, { Location: base }).end();
    return;
  }
  if (prefix && pathname !== prefix && !pathname.startsWith(`${prefix}/`)) {
    res.writeHead(404).end('Not found');
    return;
  }

  let relative = prefix ? pathname.slice(prefix.length) : pathname;
  if (relative === '' || relative === '/') relative = '/index.html';
  const file = path.join(dir, relative);
  if (!file.startsWith(dir + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(data);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Sidera test server: http://127.0.0.1:${port}${base}`);
});
