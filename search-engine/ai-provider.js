// Опциональный нейросетевой AI-ответ через OpenAI-совместимый endpoint.
// Включается переменными окружения: MIX_AI_ENDPOINT, MIX_AI_KEY, MIX_AI_MODEL.
// Без них возвращает null, и используется локальный экстрактивный ответ.
const https = require('node:https');
const http = require('node:http');

function postJson(url, headers, payload, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { return reject(new Error('bad url')); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return reject(new Error('bad protocol'));
    const mod = u.protocol === 'https:' ? https : http;
    const data = Buffer.from(JSON.stringify(payload));
    const req = mod.request(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length, ...headers },
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 2 * 1024 * 1024) req.destroy(); });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error('http-' + res.statusCode));
        try { resolve(JSON.parse(body)); } catch { reject(new Error('bad json')); }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function neuralAnswer(query, results) {
  const endpoint = String(process.env.MIX_AI_ENDPOINT || '').trim().replace(/\/+$/, '');
  const key = String(process.env.MIX_AI_KEY || '').trim();
  const model = String(process.env.MIX_AI_MODEL || 'gpt-4o-mini').trim();
  if (!endpoint || !key) return null;

  const sources = (results || []).slice(0, 5)
    .map((r) => '- ' + (r.title || '') + ' (' + (r.url || '') + '): ' + (r.description || ''))
    .join('\n');
  if (!sources) return null;

  const data = await postJson(endpoint + '/chat/completions', { Authorization: 'Bearer ' + key }, {
    model,
    temperature: 0.2,
    max_tokens: 400,
    messages: [
      { role: 'system', content: 'Ты поисковый ассистент MIX. Отвечай кратко на русском, только по переданным источникам, без выдумок.' },
      { role: 'user', content: 'Запрос: ' + query + '\nИсточники:\n' + sources },
    ],
  });

  const text = data && data.choices && data.choices[0] && data.choices[0].message
    ? String(data.choices[0].message.content || '').trim()
    : '';
  if (!text) return null;

  const first = (results || [])[0] || {};
  return {
    type: 'ai_answer',
    provider: 'neural',
    text,
    entities: {},
    structured: { facts: [], lists: [] },
    citation: first.url ? { url: first.url, domain: first.domain || '', authority: 0 } : undefined,
    timestamp: Date.now(),
  };
}

module.exports = { neuralAnswer, postJson };
