#!/usr/bin/env node
/**
 * FuseSizeCalculator.com — zero-dependency local preview server for ./dist
 *
 *   node scripts/preview-server.mjs                 -> http://127.0.0.1:4173
 *   node scripts/preview-server.mjs --port 5000
 *   PORT=8080 node scripts/preview-server.mjs
 *
 * Mirrors production URL behaviour: clean trailing-slash redirects
 * (/slug -> /slug/), 404.html fallback, correct MIME types and security headers.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
};

function contentType(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

async function fileInfo(filePath) {
  try {
    const info = await stat(filePath);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
}

/**
 * Create (but do not start) the preview HTTP server.
 * @param {{ root?: string, quiet?: boolean }} options
 */
export function createPreviewServer({ root, quiet = false } = {}) {
  const base = path.resolve(root || path.join(PROJECT_ROOT, 'dist'));
  const baseWithSep = base.endsWith(path.sep) ? base : base + path.sep;

  const log = (...args) => { if (!quiet) console.log(...args); };

  async function handle(req, res) {
    const started = Date.now();
    const method = req.method || 'GET';
    let status = 200;

    const finish = (headers, body, note = '') => {
      res.writeHead(status, headers);
      if (method === 'HEAD' || body == null) res.end();
      else res.end(body);
      log(`[preview] ${status} ${method} ${req.url} ${note}${Date.now() - started}ms`);
    };

    const sendText = (code, text, extraHeaders = {}) => {
      status = code;
      const body = Buffer.from(text, 'utf8');
      finish({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extraHeaders }, body);
    };

    if (method !== 'GET' && method !== 'HEAD') {
      sendText(405, 'Method Not Allowed\n', { Allow: 'GET, HEAD' });
      return;
    }

    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendText(400, 'Bad Request\n');
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      sendText(400, 'Bad Request\n');
      return;
    }
    if (pathname.includes('\0')) { sendText(400, 'Bad Request\n'); return; }

    /* Resolve inside base only (block path traversal). */
    const rel = pathname.replace(/^\/+/, '');
    const target = path.resolve(base, rel);
    if (target !== base && !target.startsWith(baseWithSep)) {
      sendText(403, 'Forbidden\n');
      return;
    }

    const search = url.search || '';

    /* /slug -> /slug/ (clean trailing slash, like production) */
    if (!pathname.endsWith('/') && !path.extname(pathname)) {
      const dirIndex = await fileInfo(path.join(target, 'index.html'));
      if (dirIndex) {
        status = 301;
        const location = `${pathname.replace(/\/+$/, '')}/${search}`;
        finish({ Location: location, 'Cache-Control': 'no-store', ...SECURITY_HEADERS }, Buffer.from(''));
        return;
      }
    }

    /* Resolve file; directories serve index.html and normalise to a trailing slash */
    let filePath = target;
    let info = await fileInfo(filePath);
    if (info == null) {
      try {
        const dirInfo = await stat(filePath);
        if (dirInfo.isDirectory()) {
          if (!pathname.endsWith('/')) {
            status = 301;
            finish({ Location: `${pathname}/${search}`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS }, Buffer.from(''));
            return;
          }
          filePath = path.join(filePath, 'index.html');
          info = await fileInfo(filePath);
        }
      } catch { /* not found */ }
    }

    if (info) {
      const body = await readFile(filePath);
      status = 200;
      const headers = {
        'Content-Type': contentType(filePath),
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'Last-Modified': info.mtime.toUTCString(),
        ...SECURITY_HEADERS,
      };
      finish(headers, method === 'HEAD' ? null : body);
      return;
    }

    /* 404 — serve the static 404.html when available */
    const notFoundFile = path.join(base, '404.html');
    const notFoundInfo = await fileInfo(notFoundFile);
    if (notFoundInfo) {
      const body = await readFile(notFoundFile);
      status = 404;
      finish({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      }, method === 'HEAD' ? null : body, 'not-found ');
      return;
    }
    sendText(404, 'Not Found\n');
  }

  return createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error('[preview] request failed:', err);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error\n');
    });
  });
}

/**
 * Start the preview server. Resolves with { server, url, port, root }.
 */
export async function startPreviewServer({ root, port = 4173, host = '127.0.0.1', quiet = false } = {}) {
  const base = path.resolve(root || path.join(PROJECT_ROOT, 'dist'));
  const info = await fileInfo(path.join(base, 'index.html'));
  if (!info) {
    const err = new Error(`No built site found at ${base}. Run "node build.mjs" first.`);
    err.code = 'ENO_DIST';
    throw err;
  }
  const server = createPreviewServer({ root: base, quiet });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  const displayHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
  const url = `http://${displayHost}:${actualPort}`;
  return { server, url, port: actualPort, host, root: base };
}

/* ------------------------------------------------------------------ */
/* CLI                                                                */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' || a === '-p') out.port = argv[++i];
    else if (a.startsWith('--port=')) out.port = a.slice(7);
    else if (a === '--dir' || a === '-d') out.dir = argv[++i];
    else if (a.startsWith('--dir=')) out.dir = a.slice(6);
    else if (a === '--host') out.host = argv[++i];
    else if (a.startsWith('--host=')) out.host = a.slice(7);
    else if (a === '--quiet' || a === '-q') out.quiet = true;
    else if (a === '--help' || a === '-h') out.help = true;
  }
  return out;
}

const isDirectRun = (() => {
  try {
    return process.argv[1] && path.resolve(process.argv[1]) === __filename;
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage: node scripts/preview-server.mjs [--port 4173] [--host 127.0.0.1] [--dir dist] [--quiet]\n\nServes the built ./dist directory locally with trailing-slash redirects and 404 fallback.`);
    process.exit(0);
  }
  const port = Number(args.port ?? process.env.PORT ?? 4173);
  const host = args.host ?? process.env.HOST ?? '127.0.0.1';
  const root = args.dir ? path.resolve(process.cwd(), args.dir) : undefined;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid port "${args.port ?? process.env.PORT}".`);
    process.exit(1);
  }
  try {
    const { server, url, root: servedRoot } = await startPreviewServer({ root, port, host, quiet: args.quiet });
    console.log(`\n  FuseSizeCalculator.com preview`);
    console.log(`  Serving ${servedRoot}`);
    console.log(`  ➜  Local:   ${url}/\n`);
    const shutdown = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    if (err.code === 'ENO_DIST') console.error(`\n✖ ${err.message}\n`);
    else if (err.code === 'EADDRINUSE') console.error(`\n✖ Port ${port} is already in use. Try: node scripts/preview-server.mjs --port ${port + 1}\n`);
    else console.error('\n✖ Failed to start preview server:', err.message, '\n');
    process.exit(1);
  }
}
