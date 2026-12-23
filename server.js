import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DIST_INDEX = path.resolve(__dirname, 'dist', 'index.html');
const ROOT_INDEX = path.resolve(__dirname, 'index.html');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ALLOWED_HOSTS = (process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 300;
const RATE_MAX_CLIENTS = 10_000;
const rateBuckets = new Map();

function pruneRateBuckets(now) {
  for (const [key, entry] of rateBuckets.entries()) {
    if (now >= entry.resetAt) {
      rateBuckets.delete(key);
    }
  }
}

app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Origin-Agent-Cluster', '?1');
  if (req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use((req, res, next) => {
  if (req.originalUrl.length > 512) {
    return res.status(414).type('text/plain').send('URI Too Long');
  }
  if (/[\x00-\x1f\x7f]/.test(req.originalUrl) || /%00/i.test(req.originalUrl)) {
    return res.status(400).type('text/plain').send('Bad Request');
  }
  if (ALLOWED_HOSTS.length > 0) {
    const reqHost = String(req.hostname || '').toLowerCase();
    if (!ALLOWED_HOSTS.includes(reqHost)) {
      return res.status(403).type('text/plain').send('Forbidden');
    }
  }
  next();
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).type('text/plain').send('Method Not Allowed');
  }
  next();
});

app.use((req, res, next) => {
  const now = Date.now();
  const clientIp = req.ip || 'unknown';
  let entry = rateBuckets.get(clientIp);

  if (!entry || now >= entry.resetAt) {
    if (rateBuckets.size >= RATE_MAX_CLIENTS) {
      pruneRateBuckets(now);
      if (rateBuckets.size >= RATE_MAX_CLIENTS) {
        res.setHeader('Retry-After', '60');
        return res.status(429).type('text/plain').send('Too Many Requests');
      }
    }
    entry = { count: 0, resetAt: now + RATE_WINDOW_MS };
    rateBuckets.set(clientIp, entry);
  }

  entry.count += 1;
  if (entry.count > RATE_MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).type('text/plain').send('Too Many Requests');
  }
  next();
});

app.get('/.well-known/security.txt', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type('text/plain').send(
    [
      'Contact: mailto:koyyanadill@gmail.com',
      'Preferred-Languages: en, te',
      'Expires: 2027-12-31T23:59:59.000Z',
    ].join('\n') + '\n'
  );
});

app.use(
  express.static(PUBLIC_DIR, {
    dotfiles: 'ignore',
    index: false,
    redirect: false,
    fallthrough: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.woff2')) {
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

function sendConfinedFile(res, baseDir, filename, options = {}) {
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  fs.lstat(resolved, (err, stats) => {
    if (err || !stats.isFile() || stats.isSymbolicLink()) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    if (options.downloadName) {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${options.downloadName}"`
      );
    }
    return res.sendFile(resolved, (sendErr) => {
      if (sendErr && !res.headersSent) {
        res.status(404).type('text/plain').send('Not Found');
      }
    });
  });
}

app.get(['/', '/index.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  const target = fs.existsSync(DIST_INDEX) ? DIST_INDEX : ROOT_INDEX;
  res.sendFile(target, (err) => {
    if (err && !res.headersSent) {
      res.status(404).type('text/plain').send('Not Found');
    }
  });
});

app.get('/resume.pdf', (_req, res) => {
  sendConfinedFile(res, PUBLIC_DIR, 'resume.pdf', {
    downloadName: 'Koyyana-Dileep-Kumar-Resume.pdf',
  });
});

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Not Found');
});

app.use((err, _req, res, _next) => {
  console.error('Server error:', err?.message || err);
  if (res.headersSent) {
    return;
  }
  res.status(500).type('text/plain').send('Internal Server Error');
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;
