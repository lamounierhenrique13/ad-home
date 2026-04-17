# AD Home Design — Site

Site oficial da **AD Home Design** — marca de decoração artesanal de Belo Horizonte, fundada por **Adriana Resende** (quadros, esculturas, colares) e **Dani Debian** (cerâmicas).

## Stack

- **Frontend:** HTML/CSS/JS vanilla (zero frameworks)
- **Hosting:** Cloudflare Pages (free tier)
- **Backend:** 2 Cloudflare Workers (Brevo proxy + Admin de publicação)
- **Blog:** Painel admin que commita HTMLs via GitHub API → deploy automático

## Estrutura

```
site/           # Pasta deployada pelo Cloudflare Pages
  index.html
  sobre.html
  colecao.html
  faca-sua-encomenda.html
  blog/
  admin/        # Painel SPA pra publicar artigos
  css/ js/ img/
templates/      # Template de artigo usado pelo worker-admin
workers/
  worker-brevo/   # Proxy Brevo (formulário de encomenda)
  worker-admin/   # Sistema de publicação + GitHub API
```

## Deploy

Siga o [SETUP.md](SETUP.md) para o roteiro completo — GitHub, Cloudflare Pages, domínio, Workers, GA4 e secrets.

## Links

- **Instagram:** [@adhomedesignoficial](https://www.instagram.com/adhomedesignoficial/)
- **Framework:** `_framework/FRAMEWORK-KB.md` (um nível acima)
