/**
 * AD Home Design — Admin Worker
 * Sistema de publicação do blog:
 *  - POST /auth/login         { password }  → { token }
 *  - GET  /auth/verify        (Bearer)      → { ok: true }
 *  - GET  /articles           (Bearer)      → [{ slug, ... }]
 *  - POST /articles/publish   (Bearer)      → { ok, slug, url }
 *
 * Fluxo do publish: recebe JSON → renderiza template → commit via GitHub API.
 * Secrets esperados:
 *   ADMIN_PASSWORD_HASH  (SHA-256 hex da senha)
 *   JWT_SECRET           (string aleatória)
 *   GITHUB_TOKEN         (personal access token com repo scope)
 * Vars esperadas:
 *   ALLOWED_ORIGIN       (ex: https://adhomedesign.com.br)
 *   GITHUB_OWNER         (usuário/org do GitHub)
 *   GITHUB_REPO          (nome do repo)
 *   GITHUB_BRANCH        (branch de deploy, ex: main)
 *   TEMPLATE_PATH        (ex: templates/TEMPLATE-ARTIGO.html)
 *   ARTICLES_DIR         (ex: site/blog)
 *   SITE_DOMAIN          (ex: adhomedesign.com.br)
 */

function cors(origin, allowedOrigin) {
  const allowed = allowedOrigin === '*' || origin === allowedOrigin ||
    origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:');
  return {
    'Access-Control-Allow-Origin': allowed ? origin : allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

function json(data, status, origin, allowedOrigin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(origin, allowedOrigin) },
  });
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ═══ JWT simples (HS256) ═══ */
function b64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function b64urlStr(s) {
  return btoa(s).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return atob(s);
}

async function hmacSign(key, data) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
}

async function mintJWT(secret, payload, hours = 8) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const exp = Math.floor(Date.now() / 1000) + hours * 3600;
  const body = { ...payload, exp };
  const h = b64urlStr(JSON.stringify(header));
  const p = b64urlStr(JSON.stringify(body));
  const sig = await hmacSign(secret, `${h}.${p}`);
  return `${h}.${p}.${sig}`;
}

async function verifyJWT(secret, token) {
  try {
    const [h, p, s] = token.split('.');
    if (!h || !p || !s) return null;
    const expected = await hmacSign(secret, `${h}.${p}`);
    if (s !== expected) return null;
    const payload = JSON.parse(b64urlDecode(p));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

/* ═══ GitHub API ═══ */
async function ghFetch(env, path, options = {}) {
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}${path}`;
  return fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'adhome-admin-worker',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    },
  });
}

async function ghGetFile(env, filePath) {
  const ref = env.GITHUB_BRANCH || 'main';
  const res = await ghFetch(env, `/contents/${filePath}?ref=${ref}`);
  if (!res.ok) return null;
  return res.json();
}

async function ghPutFile(env, filePath, content, message) {
  const ref = env.GITHUB_BRANCH || 'main';
  const existing = await ghGetFile(env, filePath);
  const body = {
    message,
    content: btoa(unescape(encodeURIComponent(content))),
    branch: ref,
    ...(existing?.sha ? { sha: existing.sha } : {}),
  };
  return ghFetch(env, `/contents/${filePath}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

async function ghListArticles(env) {
  const ref = env.GITHUB_BRANCH || 'main';
  const res = await ghFetch(env, `/contents/${env.ARTICLES_DIR || 'site/blog'}?ref=${ref}`);
  if (!res.ok) return [];
  const items = await res.json();
  return items
    .filter(i => i.type === 'file' && i.name.endsWith('.html') && i.name !== 'index.html')
    .map(i => ({ slug: i.name.replace(/\.html$/, ''), path: i.path }));
}

/* ═══ Template rendering ═══ */
function escapeHTML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function faqSchema(faq) {
  return faq.map(f => ({
    '@type': 'Question', name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })).map(x => JSON.stringify(x)).join(',');
}

function faqHTML(faq) {
  return faq.map(f => `
    <div class="faq-item">
      <h3>${escapeHTML(f.q)}</h3>
      <p>${escapeHTML(f.a)}</p>
    </div>
  `).join('');
}

function renderArticle(template, data) {
  const wordCount = (data.conteudo || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  const tempoLeitura = Math.max(1, Math.round(wordCount / 220));

  const vars = {
    TITULO: data.titulo,
    TITULO_HTML: data.titulo,
    META_DESCRIPTION: data.metaDesc || data.titulo,
    OG_DESCRIPTION: data.metaDesc || data.titulo,
    KEYWORDS: data.categoria + ', AD Home Design, decoração artesanal, ' + data.titulo,
    SLUG: data.slug,
    CATEGORIA: data.categoria,
    BREADCRUMB_CURTO: data.titulo.length > 40 ? data.titulo.substring(0, 40) + '...' : data.titulo,
    DATA_ISO: new Date().toISOString(),
    DATA_DISPLAY: new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }),
    TEMPO_LEITURA: tempoLeitura,
    HERO_IMAGE: data.heroImageUrl || 'https://adhomedesign.com.br/img/og-cover.jpg',
    HERO_IMAGE_ALT: data.titulo,
    OG_IMAGE: data.heroImageUrl || 'https://adhomedesign.com.br/img/og-cover.jpg',
    OG_IMAGE_ALT: data.titulo,
    CONTEUDO: data.conteudo,
    FAQ_HTML: faqHTML(data.faq || []),
    FAQ_SCHEMA: faqSchema(data.faq || []),
  };

  let rendered = template;
  for (const [key, val] of Object.entries(vars)) {
    rendered = rendered.split(`{{${key}}}`).join(val);
  }
  return rendered;
}

/* ═══ Handler ═══ */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin, allowedOrigin) });
    }

    try {
      /* ═══ POST /auth/login ═══ */
      if (url.pathname === '/auth/login' && request.method === 'POST') {
        const { password } = await request.json();
        if (!password) return json({ error: 'Senha obrigatória' }, 400, origin, allowedOrigin);
        const hash = await sha256Hex(password);
        if (hash !== env.ADMIN_PASSWORD_HASH) {
          return json({ error: 'Senha incorreta' }, 401, origin, allowedOrigin);
        }
        const token = await mintJWT(env.JWT_SECRET, { sub: 'admin' }, 8);
        return json({ token }, 200, origin, allowedOrigin);
      }

      /* ═══ Rotas autenticadas ═══ */
      const authHeader = request.headers.get('Authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const payload = bearer ? await verifyJWT(env.JWT_SECRET, bearer) : null;

      if (url.pathname === '/auth/verify') {
        if (!payload) return json({ error: 'Token inválido' }, 401, origin, allowedOrigin);
        return json({ ok: true }, 200, origin, allowedOrigin);
      }

      if (!payload) return json({ error: 'Não autenticado' }, 401, origin, allowedOrigin);

      /* ═══ GET /articles ═══ */
      if (url.pathname === '/articles' && request.method === 'GET') {
        const articles = await ghListArticles(env);
        return json(articles, 200, origin, allowedOrigin);
      }

      /* ═══ POST /articles/publish ═══ */
      if (url.pathname === '/articles/publish' && request.method === 'POST') {
        const body = await request.json();
        if (!body.titulo || !body.slug || !body.conteudo) {
          return json({ error: 'Campos obrigatórios faltando' }, 400, origin, allowedOrigin);
        }

        // Busca template
        const tplPath = env.TEMPLATE_PATH || 'templates/TEMPLATE-ARTIGO.html';
        const tplFile = await ghGetFile(env, tplPath);
        if (!tplFile) return json({ error: 'Template não encontrado' }, 500, origin, allowedOrigin);
        const template = decodeURIComponent(escape(atob(tplFile.content.replace(/\n/g, ''))));

        // Renderiza
        const html = renderArticle(template, body);

        // Commita
        const articlesDir = env.ARTICLES_DIR || 'site/blog';
        const filePath = `${articlesDir}/${body.slug}.html`;
        const res = await ghPutFile(env, filePath, html, `Publicar artigo: ${body.titulo}`);

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          return json({ error: 'Erro ao commitar no GitHub', detail: err.message }, 500, origin, allowedOrigin);
        }

        return json({
          ok: true,
          slug: body.slug,
          url: `https://${env.SITE_DOMAIN || 'adhomedesign.com.br'}/blog/${body.slug}`,
        }, 200, origin, allowedOrigin);
      }

      return json({ error: 'Rota não encontrada' }, 404, origin, allowedOrigin);

    } catch (err) {
      return json({ error: 'Erro interno', detail: err.message }, 500, origin, allowedOrigin);
    }
  },
};
