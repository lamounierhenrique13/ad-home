# AD Home Design — Setup do Site

Todos os arquivos já estão na pasta `Ad Home/`. Este documento é o roteiro para colocar o site no ar.

## Estrutura

```
Ad Home/
├── site.config.json              # Configuração central (já preenchida, com placeholders)
├── site/                         # Pasta que sobe pro Cloudflare Pages
│   ├── index.html
│   ├── sobre.html
│   ├── colecao.html
│   ├── faca-sua-encomenda.html
│   ├── 404.html
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── favicon.svg
│   ├── css/style.css
│   ├── js/main.js
│   ├── blog/
│   │   ├── index.html
│   │   ├── processo-peca-unica-artesanato.html
│   │   ├── materiais-naturais-decoracao-sustentavel.html
│   │   └── decoracao-consciente-pecas-autorais.html
│   └── admin/
│       └── index.html
├── templates/
│   └── TEMPLATE-ARTIGO.html      # Template usado pelo worker-admin
├── workers/
│   ├── worker-brevo/             # Proxy Brevo (formulário de encomenda)
│   │   ├── src/index.js
│   │   └── wrangler.toml
│   └── worker-admin/             # Sistema de publicação do blog
│       ├── src/index.js
│       └── wrangler.toml
└── Catalogo-*.pdf                # Catálogos originais (não vão pro site)
```

---

## Placeholders que precisam ser preenchidos

Antes de subir, substituir em **todos os arquivos HTML**:

| Placeholder | Onde | Substituir por |
|---|---|---|
| `G-XXXXXXXXXX` | GA4 em todas as páginas | Measurement ID do Google Analytics 4 |
| `(31) 00000-0000` | Footer de todas as páginas | Telefone real |
| `5531000000000` | Links WhatsApp em todas as páginas | Número com DDI+DDD (sem espaços) |
| `contato@adhomedesign.com.br` | Footer, contato | E-mail real |
| `https://adhomedesign.com.br` | Canonical, og:url, schema | Domínio real (quando registrar) |

Também preencher no `site.config.json`:
- `contact.phone`, `contact.phone_international`, `contact.whatsapp`, `contact.email`
- `site_domain`
- `analytics.ga4_id`
- `integrations.brevo_contact_list_id`

No `site/js/main.js` e `site/admin/index.html`:
- `BREVO_PROXY = ''` — URL do worker-brevo depois do deploy
- `ADMIN_API = ''` — URL do worker-admin depois do deploy

---

## Passo 1 — GitHub

```bash
# Na pasta Ad Home
git init
git add .
git commit -m "Initial commit"
git remote add origin git@github.com:SEU_USER/adhome-site.git
git push -u origin main
```

---

## Passo 2 — Cloudflare Pages

1. Dashboard Cloudflare → **Pages** → **Create project**
2. Conectar o repo GitHub
3. Build settings:
   - **Framework preset**: None
   - **Build command**: (vazio)
   - **Build output directory**: `site`
   - **Root directory**: `/`
4. Deploy → URL temporária `adhome-site.pages.dev`

### Verificação obrigatória pós-deploy

```bash
# Testar que .html NÃO está aparecendo na URL final
for url in \
  "https://adhome-site.pages.dev/" \
  "https://adhome-site.pages.dev/sobre" \
  "https://adhome-site.pages.dev/colecao" \
  "https://adhome-site.pages.dev/faca-sua-encomenda" \
  "https://adhome-site.pages.dev/blog/" \
  "https://adhome-site.pages.dev/blog/processo-peca-unica-artesanato"; do
  status=$(curl -s -o /dev/null -w "%{http_code}" -A "Mozilla/5.0" "$url")
  echo "$status $url"
done
```
Todas devem retornar **200**. Se retornar 307/301, revisar canonical/sitemap.

---

## Passo 3 — Domínio (quando comprar)

1. Registrar `adhomedesign.com.br` no Registro.br (~R$40/ano)
2. Apontar nameservers para Cloudflare (o dashboard informa quais são)
3. No Cloudflare Pages → **Custom domains** → adicionar `adhomedesign.com.br` + `www.adhomedesign.com.br`
4. SSL automático ativa em ~5 min
5. Cloudflare → **Email Routing** → criar regra `contato@adhomedesign.com.br` → e-mail pessoal da Dani/Adriana

---

## Passo 4 — Worker Brevo (formulário de encomenda)

```bash
cd workers/worker-brevo
npm install -g wrangler
wrangler login
# Edite wrangler.toml e ajuste ALLOWED_ORIGIN e BREVO_CONTACT_LIST_ID
wrangler deploy
# Copie a URL gerada (ex: https://adhome-brevo.SEU_USER.workers.dev)
wrangler secret put BREVO_API_KEY
# Cole a API key do Brevo quando pedir
```

Depois:
- Abrir `site/js/main.js` e preencher `BREVO_PROXY` com a URL do worker
- Commitar + push (dispara novo deploy automático)

### Brevo setup
1. Criar conta em brevo.com (free — até 300 emails/dia)
2. **Contacts → Lists → Create** → "AD Home — Encomendas" → copiar ID
3. Colar o ID em `workers/worker-brevo/wrangler.toml` (campo `BREVO_CONTACT_LIST_ID`)
4. **Settings → SMTP & API → API Keys** → criar key v3 → usar no secret do worker

---

## Passo 5 — Worker Admin (publicação do blog)

```bash
cd workers/worker-admin
# Edite wrangler.toml: GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH
wrangler deploy
```

Gerar senha e hash:
```bash
# No terminal, escolhida uma senha forte (SUBSTITUA 'minha_senha')
echo -n "minha_senha" | sha256sum
# Resultado: xxxxxxx...  - (copiar só o hash, sem espaços nem traço)

# Gerar JWT secret
openssl rand -hex 32
```

Configurar secrets:
```bash
wrangler secret put ADMIN_PASSWORD_HASH   # cole o SHA-256 da senha
wrangler secret put JWT_SECRET            # cole o hex aleatório
wrangler secret put GITHUB_TOKEN          # token pessoal GitHub com escopo 'repo'
```

Depois:
- Abrir `site/admin/index.html` e preencher `ADMIN_API` com a URL do worker
- Commitar + push

### Criar GitHub Personal Access Token
1. github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens
2. Create new → escolher o repo `adhome-site` → Permissions: **Contents: Read & write**
3. Gerar → copiar e guardar em local seguro

---

## Passo 6 — Google Analytics 4

1. analytics.google.com → Admin → **Create Property**
2. Nome: "AD Home Design" | Timezone: Brasília | Moeda: BRL
3. Copiar **Measurement ID** (formato `G-XXXXXXXXXX`)
4. Substituir `G-XXXXXXXXXX` em todos os HTMLs (busca global)
5. Commit + push

---

## Passo 7 — Imagens (importante para SEO e performance)

Todas as imagens atuais são do Pexels (placeholder). Antes de ir ao ar de verdade:

1. Adriana e Dani fotografam as peças reais (fundo neutro, luz natural, 3 ângulos)
2. Instalar `sharp` para gerar WebP + JPG responsivos:
   ```bash
   npm install sharp
   node _scripts/optimize-images.js
   ```
3. Substituir os URLs das imagens nos HTMLs
4. Criar `site/img/og-cover.jpg` (1200x630) — foto representativa da marca para compartilhamento social

Detalhes no `_framework/FRAMEWORK-KB.md` seção 5.6.

---

## Passo 8 — Conteúdo real

Antes do lançamento oficial:
- [ ] Substituir depoimentos placeholder por reais
- [ ] Ajustar textos "Quadro Duplo 1,10x0,60" etc. para nomes reais das peças
- [ ] Foto das duas fundadoras na página Sobre (substituir stock do Pexels)
- [ ] Foto do ateliê (substituir stock do Pexels)
- [ ] Revisar prazo de entrega / valores / condições nas FAQs
- [ ] Verificar links do Instagram feed (os iframes estão apontando para o perfil, não para posts específicos — podem ser ajustados para 6 posts específicos)

---

## Passo 9 — Testar tudo

- [ ] Abrir site no celular e desktop
- [ ] Enviar formulário de encomenda (deve criar contato no Brevo)
- [ ] Acessar `/admin` → logar → publicar um artigo teste → deve commitar no GitHub e fazer deploy
- [ ] WhatsApp flutuante abre com mensagem pré-preenchida
- [ ] Instagram feed carrega
- [ ] Testar no Lighthouse (Chrome DevTools → Lighthouse) — mirar Performance 90+, SEO 100, Accessibility 95+

---

## Suporte e evolução

Todos os arquivos seguem o framework documentado em `../_framework/FRAMEWORK-KB.md`.

Para evoluir o site:
- Adicionar páginas: criar HTML novo + adicionar em `sitemap.xml` + adicionar link no footer e nav
- Adicionar artigos: Dani/Adriana usam o painel `/admin` (não precisa de dev)
- Mudar cores: editar variáveis em `css/style.css` (`--terracotta`, `--moss`, etc)
- Mudar fontes: atualizar `link href` do Google Fonts e as variáveis CSS

---

**Última atualização:** 2026-04-16
