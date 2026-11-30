// Shared OpenAI client + tiny abuse guard for the public API routes.
import OpenAI from 'openai';

export const MODEL = process.env.OPENAI_MODEL || 'gpt-5-mini';

let client = null;
export function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!client) client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 55_000, maxRetries: 0 });
  return client;
}

export function applyCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(200).end(); return true; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return true; }
  return false;
}

export function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return null; }
  }
  return body && typeof body==='object' && !Array.isArray(body)?body:null;
}

// Per-instance, per-IP throttle. Serverless instances are not shared, so this
// only blunts casual abuse — a public deployment that matters should sit behind
// real auth or a KV-backed limiter.
const hits = new Map();
export function rateLimited(req, max, windowMs) {
  const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < windowMs; });
  if(list.length>=max)return true;
  list.push(now);
  hits.set(ip, list);
  if(hits.size>500){for(const [key,times] of hits){if(now-times[times.length-1]>=windowMs)hits.delete(key);}
    if(hits.size>500)hits.delete(hits.keys().next().value);
  }
  return list.length > max;
}

// Maps SDK errors onto messages the app can show as-is.
export function errorResponse(res, e) {
  const status = e && e.status;
  if (status === 401 || status === 403) return res.status(500).json({ error: 'APIキーが無効です。サーバー設定を確認してください。' });
  if ((e?.code === 'insufficient_quota' || e?.code === 'credit_balance_exhausted' || e?.type === 'insufficient_quota')) return res.status(429).json({ error: 'OpenAI APIの利用残高または上限を確認してください。' });
  if (status === 429) return res.status(429).json({ error: 'リクエストが混み合っています。少し待って再試行してください。' });
  if (status === 400) return res.status(400).json({ error: '画像またはリクエストを処理できませんでした。入力を確認してください。' });
  console.error('OpenAI API error:', {status, code: e?.code});
  return res.status(502).json({ error: '解析サービスに接続できませんでした。' });
}

export function refused(message) {
  return message.output?.some(item => item.content?.some(part => part.type === 'refusal'));
}
