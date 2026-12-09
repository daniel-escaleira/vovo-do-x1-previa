// Vovô do X1 — comportamento comum a todas as páginas
(function () {
  document.documentElement.classList.add('js');

  // Topo: fundo ao rolar
  var topo = document.querySelector('[data-topo]');
  function aoRolar() { topo.classList.toggle('is-rolado', window.scrollY > 12); }
  if (topo) { aoRolar(); window.addEventListener('scroll', aoRolar, { passive: true }); }

  // Menu do celular
  var botao = document.querySelector('[data-menu-botao]');
  var menu = document.querySelector('[data-menu]');
  function fechar() {
    topo.classList.remove('is-aberto');
    botao.setAttribute('aria-expanded', 'false');
    botao.querySelector('.topo__botao-texto').textContent = 'Menu';
    document.body.style.overflow = '';
  }
  if (botao && menu) {
    botao.addEventListener('click', function () {
      var abrir = !topo.classList.contains('is-aberto');
      if (!abrir) return fechar();
      topo.classList.add('is-aberto');
      botao.setAttribute('aria-expanded', 'true');
      botao.querySelector('.topo__botao-texto').textContent = 'Fechar';
      document.body.style.overflow = 'hidden';
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fechar(); });
    window.matchMedia('(min-width: 60rem)').addEventListener('change', fechar);
  }

  // Entrada dos blocos ao rolar
  var blocos = document.querySelectorAll('[data-entra]');
  if (!('IntersectionObserver' in window)) {
    blocos.forEach(function (b) { b.classList.add('is-visivel'); });
    return;
  }
  var obs = new IntersectionObserver(function (itens) {
    itens.forEach(function (i) {
      if (i.isIntersecting) { i.target.classList.add('is-visivel'); obs.unobserve(i.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  blocos.forEach(function (b) { obs.observe(b); });
})();
