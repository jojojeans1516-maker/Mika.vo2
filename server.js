'use strict';
/*
 * MIKA.VO2 : serveur minimal, sans dépendance.
 *  - sert index.html
 *  - GET  /api/health    -> { ai: true|false }
 *  - POST /api/messages  -> relaie la demande vers l'API Claude avec TA clé (jamais visible du navigateur)
 *
 * Variables d'environnement :
 *   ANTHROPIC_API_KEY  (obligatoire pour l'IA)
 *   DAILY_LIMIT        demandes IA par jour pour tout le site (défaut 500)
 *   RATE_LIMIT         demandes IA par visiteur et par 10 minutes (défaut 40)
 *   MODEL_QUICK / MODEL_DEFAULT / MODEL_COMPLEX   identifiants de modèles
 *   ANTHROPIC_BASE_URL (tests uniquement)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 8080;
const KEY = process.env.ANTHROPIC_API_KEY || '';
const BASE = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
const DAILY = Number(process.env.DAILY_LIMIT) || 500;
const RATE = Number(process.env.RATE_LIMIT) || 40;
const MODELS = {
  quick: process.env.MODEL_QUICK || 'claude-haiku-5-5',
  default: process.env.MODEL_DEFAULT || 'claude-sonnet-5-5',
  complex: process.env.MODEL_COMPLEX || 'claude-opus-5-5'
};
const INDEX = fs.readFileSync(path.join(__dirname, 'index.html'));
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const hits = new Map();
let day = new Date().toISOString().slice(0, 10), dayCount = 0;
function limited(ip) {
  const now = Date.now();
  const a = (hits.get(ip) || []).filter(t => now - t < 600000);
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < 600000)) hits.delete(k);
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; dayCount = 0; }
  dayCount++;
  if (dayCount > DAILY) return 'daily';
  if (a.length > RATE) return 'rate';
  return null;
}
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', d => { n += d.length; if (n > max) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; } chunks.push(d); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return xf.length ? xf[xf.length - 1] : (req.socket.remoteAddress || 'unknown');
}

const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  const send = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');

  if (req.method === 'GET' && (url === '/' || url === '/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'cache-control': 'no-cache' });
    return res.end(INDEX);
  }
  if (req.method === 'GET' && url === '/api/health') return send(200, { ai: Boolean(KEY) });
  if (req.method === 'GET' && url === '/favicon.ico') { res.writeHead(204); return res.end(); }

  if (req.method === 'POST' && url === '/api/messages') {
    if (!KEY) return send(503, { error: 'IA non configurée sur ce serveur.' });
    const lim = limited(clientIp(req));
    if (lim) return send(429, { error: lim === 'daily' ? 'Limite quotidienne atteinte.' : 'Trop de demandes, réessaie dans quelques minutes.' });
    let b;
    try { b = JSON.parse(await readBody(req, 6e6)); } catch (e) { return send(e.status || 400, { error: 'Requête invalide.' }); }
    if (!b || !Array.isArray(b.messages) || !b.messages.length || b.messages.length > 60) return send(400, { error: 'Requête invalide.' });
    const tier = MODELS[b.tier] ? b.tier : 'default';
    const payload = { model: MODELS[tier], max_tokens: tier === 'quick' ? 2048 : 4096, messages: b.messages };
    if (Array.isArray(b.tools) && b.tools.length) {
      if (b.tools.length > 12) return send(400, { error: 'Trop d’outils.' });
      payload.tools = b.tools.map(t => ({ name: String(t.name).slice(0, 64), description: String(t.description || '').slice(0, 1000), input_schema: t.input_schema }));
    }
    try {
      const r = await fetch(BASE + '/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(120000)
      });
      const txt = await r.text();
      if (!r.ok) { console.error('upstream', r.status, txt.slice(0, 300)); return send(r.status === 429 ? 429 : 502, { error: 'Service IA indisponible.' }); }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(txt);
    } catch (e) {
      console.error('upstream error', e && e.message);
      return send(502, { error: 'Service IA indisponible.' });
    }
  }
  send(404, { error: 'Introuvable.' });
});
server.listen(PORT, () => console.log('MIKA.VO2 sur le port ' + PORT + (KEY ? ' (IA activée)' : ' (IA désactivée : ANTHROPIC_API_KEY manquante)')));
