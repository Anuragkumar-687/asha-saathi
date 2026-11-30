// ASHA Saathi server: serves the web app and one parsing endpoint.
// Starts with no .env and no keys; Claude is used only when a key is set.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize as normPath, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseVisit } from '../public/js/core/parser.js';
import { claudeEnabled, extractWithClaude } from './claude.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 16 * 1024;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'microphone=(self)',
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}

async function handleParse(req, res) {
  let body;
  try { body = await readJson(req); } catch (e) { return send(res, 400, { error: e.message }); }
  const text = String(body.text || '').trim().slice(0, 2000);
  if (!text) return send(res, 400, { error: 'empty_text' });

  const started = Date.now();
  const fromClaude = await extractWithClaude(text);
  const record = fromClaude ?? parseVisit(text);
  send(res, 200, { record, engine: fromClaude ? 'claude' : 'rules', ms: Date.now() - started });
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let path = decodeURIComponent(url.pathname);
  if (path === '/') path = '/index.html';
  const file = normPath(join(ROOT, path));
  if (!file.startsWith(ROOT)) return send(res, 403, 'Forbidden', 'text/plain');
  try {
    const data = await readFile(file);
    send(res, 200, data, TYPES[extname(file)] || 'application/octet-stream');
  } catch {
    send(res, 404, 'Not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/api/health') {
      return send(res, 200, { ok: true, engine: claudeEnabled() ? 'claude' : 'rules' });
    }
    if (req.method === 'POST' && req.url === '/api/parse') return await handleParse(req, res);
    if (req.method === 'GET' || req.method === 'HEAD') return await serveStatic(req, res);
    send(res, 405, { error: 'method_not_allowed' });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: 'server_error' });
  }
});

server.listen(PORT, () => {
  console.log(`ASHA Saathi running on http://localhost:${PORT} (parser: ${claudeEnabled() ? 'Claude' : 'on-device rules, ANTHROPIC_API_KEY not set'})`);
});
