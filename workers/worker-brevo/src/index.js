/**
 * AD Home Design — Brevo Proxy Worker
 * Mantém a API key do Brevo no servidor (nunca exposta ao browser).
 * Usado pelo formulário "Faça sua Encomenda".
 *
 * Endpoint: POST /contato
 * Body: { email, nome, telefone, servico, perfil, mensagem }
 */

function corsHeaders(origin, allowedOrigin) {
  const allowed = allowedOrigin === '*' ||
    origin === allowedOrigin ||
    origin === 'http://localhost:8080' ||
    origin === 'http://127.0.0.1:8080' ||
    origin === 'http://localhost:5500' ||
    origin === 'http://127.0.0.1:5500' ||
    origin === 'http://localhost:3000' ||
    origin === 'http://127.0.0.1:3000';
  return {
    'Access-Control-Allow-Origin': allowed ? origin : allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

function json(data, status, origin, allowedOrigin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin, allowedOrigin) },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, allowedOrigin) });
    }

    if (request.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405, origin, allowedOrigin);
    }

    const apiKey = env.BREVO_API_KEY;
    if (!apiKey) {
      return json({ error: 'Servidor mal configurado' }, 500, origin, allowedOrigin);
    }

    try {
      const body = await request.json();

      if (url.pathname === '/contato') {
        const { email, nome, telefone, servico, perfil, mensagem } = body;
        if (!email) return json({ error: 'E-mail obrigatório' }, 400, origin, allowedOrigin);

        const listId = parseInt(env.BREVO_CONTACT_LIST_ID || '0', 10);

        const res = await fetch('https://api.brevo.com/v3/contacts', {
          method: 'POST',
          headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
            'api-key': apiKey,
          },
          body: JSON.stringify({
            email,
            attributes: {
              NOME: nome || '',
              TELEFONE: telefone || '',
              SERVICO: servico || '',
              PERFIL: perfil || '',
              MENSAGEM: mensagem || '',
              ORIGEM: 'Faça sua Encomenda — AD Home',
            },
            listIds: listId ? [listId] : [],
            updateEnabled: true,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok || res.status === 201 || data.code === 'duplicate_parameter') {
          return json({ ok: true }, 200, origin, allowedOrigin);
        }
        return json({ ok: false, error: data.message || 'Erro ao enviar' }, 400, origin, allowedOrigin);
      }

      return json({ error: 'Rota não encontrada' }, 404, origin, allowedOrigin);
    } catch (err) {
      return json({ error: 'Erro interno', detail: err.message }, 500, origin, allowedOrigin);
    }
  },
};
