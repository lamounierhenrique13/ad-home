/* ═══════════════════════════════════════
   AD HOME DESIGN — GLOBAL JS
   ═══════════════════════════════════════ */

/* CONFIG — URLs preenchidas pós-deploy dos Workers */
var BREVO_PROXY = ''; // ex: https://adhome-brevo.lamounier-henrique13.workers.dev

/* Header scroll */
window.addEventListener('scroll', function () {
  var h = document.getElementById('header');
  if (h) h.classList.toggle('scrolled', window.scrollY > 80);
});

/* Mobile menu */
var mt = document.getElementById('menuToggle');
var mo = document.getElementById('mobileOverlay');
if (mt && mo) {
  mt.addEventListener('click', function () {
    mt.classList.toggle('active');
    mo.classList.toggle('active');
    document.body.style.overflow = mo.classList.contains('active') ? 'hidden' : '';
  });
}
function closeMenu() {
  if (mt) mt.classList.remove('active');
  if (mo) mo.classList.remove('active');
  document.body.style.overflow = '';
}

/* Scroll reveal */
var observer = new IntersectionObserver(function (entries) {
  entries.forEach(function (e) {
    if (e.isIntersecting) e.target.classList.add('visible');
  });
}, { threshold: 0.1, rootMargin: '0px 0px -60px 0px' });
document.querySelectorAll('.reveal').forEach(function (el) { observer.observe(el); });

/* Máscara de telefone BR */
var tel = document.getElementById('telefone');
if (tel) {
  tel.addEventListener('input', function (e) {
    var v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.slice(0, 11);
    if (v.length > 6) v = '(' + v.slice(0, 2) + ') ' + v.slice(2, 7) + '-' + v.slice(7);
    else if (v.length > 2) v = '(' + v.slice(0, 2) + ') ' + v.slice(2);
    else if (v.length > 0) v = '(' + v;
    e.target.value = v;
  });
}

/* ═══════ BREVO PROXY: Formulário de contato ═══════ */
function brevoContact(formData) {
  if (!BREVO_PROXY) {
    return Promise.resolve({ ok: false, error: 'Worker não configurado' });
  }
  return fetch(BREVO_PROXY + '/contato', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: formData.get('email'),
      nome: formData.get('nome') || '',
      telefone: formData.get('telefone') || '',
      servico: formData.get('servico') || '',
      perfil: formData.get('perfil') || '',
      mensagem: formData.get('mensagem') || ''
    })
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: data.ok || res.ok, error: data.error };
    });
  });
}

/* Toast */
function showFormMessage(form, text, type) {
  var prev = form.querySelector('.form-toast');
  if (prev) prev.remove();
  var t = document.createElement('div');
  t.className = 'form-toast ' + type;
  t.textContent = text;
  form.appendChild(t);
  setTimeout(function () { t.style.opacity = '0'; }, 5000);
  setTimeout(function () { t.remove(); }, 5500);
}

/* Submit do formulário de contato */
document.querySelectorAll('#contatoForm, #encomendaForm').forEach(function (form) {
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    var original = btn ? btn.innerHTML : '';
    if (btn) { btn.textContent = 'Enviando...'; btn.disabled = true; }
    brevoContact(new FormData(form)).then(function (res) {
      if (res.ok) {
        form.reset();
        showFormMessage(form, 'Mensagem recebida com carinho! Em breve entraremos em contato.', 'success');
      } else {
        showFormMessage(form, 'Tivemos um problema. Tente novamente ou fale por WhatsApp.', 'error');
      }
    }).catch(function () {
      showFormMessage(form, 'Erro de conexão. Verifique sua internet.', 'error');
    }).finally(function () {
      if (btn) { btn.innerHTML = original; btn.disabled = false; }
    });
  });
});

/* Filtro da Coleção (usado em index.html prévia e colecao.html) */
document.querySelectorAll('[data-collection-filter]').forEach(function (container) {
  var buttons = container.querySelectorAll('.cf-btn');
  var grid = document.getElementById(container.getAttribute('data-collection-filter'));
  if (!grid) return;
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      buttons.forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      var f = b.dataset.f;
      grid.querySelectorAll('.col-piece').forEach(function (p) {
        p.style.display = (f === 'todos' || p.dataset.cat === f) ? 'block' : 'none';
      });
    });
  });
});
