// Vai encarar? — X1 em três rodadas contra o Vovô.
// Canvas 2D, sem dependências. Campo lógico de 360 × 560, escalado para a tela.
(function () {
  'use strict';

  const palco = document.querySelector('[data-jogo]');
  const tela = palco && palco.querySelector('canvas');
  if (!tela || !tela.getContext) return;

  const ctx = tela.getContext('2d');
  const painel = palco.querySelector('[data-painel]');
  const elVoce = palco.querySelector('[data-voce]');
  const elVovo = palco.querySelector('[data-vovo-gols]');
  const elPlacar = palco.querySelector('[data-placar]');
  const elRelogio = palco.querySelector('[data-relogio]');
  const elRodadas = palco.querySelectorAll('[data-rodadas] i');
  const elAviso = palco.querySelector('[data-aviso]');
  const elSom = palco.querySelector('[data-som]');
  const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Medidas e regras ----------
  const TAU = Math.PI * 2;
  const L = 360, A = 560;
  const CAMPO = { x0: 14, y0: 36, x1: 346, y1: 544 };
  const GOL = { x0: 128, x1: 232, y: 36, fundo: 22 };
  const MEIO = 180;
  const RAIO_J = 12, RAIO_V = 14, RAIO_B = 5.5;
  const VEL_J = 150, VEL_CHUTE = 540;
  const TEMPO_RODADA = 30;
  const ALAVANCA = 30;
  const PASSO = 1 / 60;
  const COR = { verde: '#101B18', lima: '#D9F45B', branco: '#F4F1E8', coral: '#F1694D', oliva: '#536719' };
  const FONTE = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif';

  // O Vovô aperta a cada rodada: corre mais, avisa menos, antecipa e volta mais rápido.
  const RODADAS = [
    { vel: 112, dist: 74, alcance: 96, aviso: 0.50, bote: 360, recupera: 0.60, batido: 1.50, espera: [1.2, 1.9], previsao: 0 },
    { vel: 132, dist: 66, alcance: 98, aviso: 0.38, bote: 410, recupera: 0.45, batido: 1.15, espera: [0.9, 1.5], previsao: 0.5 },
    { vel: 150, dist: 58, alcance: 100, aviso: 0.28, bote: 460, recupera: 0.32, batido: 0.90, espera: [0.6, 1.1], previsao: 1 }
  ];

  const LANCE = {
    gol: { titulo: ['Gol!'], cor: 'lima', falas: ['Respeita o Vovô… mas foi bonito.', 'Golaço. Quem é do jogo sabe.', 'Tá levado, hein. Gostei.'] },
    roubo: { titulo: ['O Vovô', 'roubou.'], cor: 'coral', falas: ['Roubei. Pega la vision.', 'Essa o Vovô já viu, tropa.', 'Bote certo. Dribla na hora que eu vier.'] },
    caneta: { titulo: ['Fechou', 'as pernas.'], cor: 'coral', falas: ['Caneta fora de hora, não. Espera o bote.', 'Fechei as pernas. Aqui não, tropa.'] },
    travou: { titulo: ['O Vovô', 'travou.'], cor: 'coral', falas: ['Travei o chute. Passa primeiro, chuta depois.', 'Chutou em cima de mim, tropa.'] },
    fora: { titulo: ['Pra', 'fora.'], cor: 'coral', falas: ['Pra fora. Chega mais perto pra bater.', 'Calma na hora do chute, tropa.'] },
    trave: { titulo: ['Na', 'trave!'], cor: 'coral', falas: ['Na trave! Foi quase, tropa.', 'A trave jogou comigo nessa.'] },
    tempo: { titulo: ['Acabou', 'o tempo.'], cor: 'coral', falas: ['O relógio fechou e o Vovô segurou.', 'Trinta segundos passam rápido. Vem pra cima.'] }
  };
  const FINAL = {
    '3-0': 'Três a zero? Tá brabo. Respeita o Vovô… mas foi bonito.',
    '2-1': 'Ganhou, mas foi na última bola. Gostei do jogo.',
    '1-2': 'Essa o Vovô levou. Pega la vision e pede a revanche.',
    '0-3': 'Hoje o Vovô passeou. Volta pra revanche, tropa.'
  };

  // ---------- Estado ----------
  const jogo = { fase: 'inicio', rodada: 0, voce: 0, vovo: 0, tempo: TEMPO_RODADA, relogio: 0, resultados: [], canetas: 0, elasticos: 0, fim: null, espera: 0, segundo: -1 };
  const jog = { x: MEIO, y: 462, vx: 0, vy: 0, dx: 0, dy: -1, drible: null, recarga: 0, ciclo: 0 };
  const vov = { x: MEIO, y: 372, estado: 'marca', t: 0, espera: 1.5, dx: 0, dy: 1, sx: 0, sy: 0, ang: Math.PI / 2, giro: 0, ciclo: 0 };
  const bola = { x: MEIO, y: 447, vx: 0, vy: 0, livre: false, giro: 0 };
  const efeitos = { particulas: [], textos: [], tremor: 0 };
  const entrada = { teclas: new Set(), toque: null, atual: { x: 0, y: 0 } };
  const cartao = { url: null, arquivo: null };

  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const sorteio = (a, b) => a + Math.random() * (b - a);
  const escolher = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
  const config = () => RODADAS[Math.max(0, jogo.rodada - 1)];

  function fase(nome) { jogo.fase = nome; palco.dataset.fase = nome; }
  function marcar(estado) { vov.estado = estado; palco.dataset.vovo = estado; }
  function avisar(texto) { elAviso.textContent = texto; }

  // ---------- Som (só depois do primeiro toque) ----------
  const som = { ctx: null, ligado: true };
  try { som.ligado = localStorage.getItem('vovo-som') !== '0'; } catch (e) { /* sem armazenamento */ }

  function tocar(nome) {
    if (!som.ligado) return;
    try {
      if (!som.ctx) som.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (som.ctx.state === 'suspended') som.ctx.resume();
    } catch (e) { return; }
    const c = som.ctx, t = c.currentTime;
    const nota = (f0, f1, ini, dur, tipo, vol) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(f0, t + ini);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + ini + dur);
      g.gain.setValueAtTime(0.0001, t + ini);
      g.gain.exponentialRampToValueAtTime(vol, t + ini + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ini + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t + ini); o.stop(t + ini + dur + 0.03);
    };
    switch (nome) {
      case 'chute': nota(190, 55, 0, 0.13, 'triangle', 0.5); break;
      case 'drible': nota(420, 940, 0, 0.11, 'sine', 0.2); break;
      case 'aviso': nota(880, 880, 0, 0.06, 'square', 0.06); break;
      case 'apito': nota(2100, 2100, 0, 0.14, 'square', 0.07); nota(2100, 2100, 0.2, 0.3, 'square', 0.07); break;
      case 'gol': [523, 659, 784, 1047].forEach((f, i) => nota(f, f, i * 0.09, 0.24, 'triangle', 0.22)); break;
      case 'perdeu': nota(330, 120, 0, 0.36, 'sawtooth', 0.1); break;
      case 'tique': nota(1200, 1200, 0, 0.04, 'square', 0.04); break;
    }
  }
  function vibrar(ms) { if (navigator.vibrate && !calmo.matches) { try { navigator.vibrate(ms); } catch (e) { /* sem vibração */ } } }

  function pintarSom() {
    elSom.setAttribute('aria-pressed', String(som.ligado));
    elSom.setAttribute('aria-label', som.ligado ? 'Som ligado. Toque para desligar.' : 'Som desligado. Toque para ligar.');
  }
  elSom.addEventListener('click', () => {
    som.ligado = !som.ligado;
    try { localStorage.setItem('vovo-som', som.ligado ? '1' : '0'); } catch (e) { /* sem armazenamento */ }
    pintarSom();
    if (som.ligado) tocar('aviso');
  });
  pintarSom();

  // ---------- Efeitos ----------
  function texto(x, y, txt, cor, tam, dur) {
    efeitos.textos.push({ x: limitar(x, 60, L - 60), y: Math.max(64, y), txt, cor, tam: tam || 22, t: 0, dur: dur || 0.9 });
  }
  function fogos(x, y) {
    if (calmo.matches) return;
    const cores = [COR.lima, COR.branco, COR.coral];
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * TAU, v = sorteio(60, 300);
      efeitos.particulas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 60, t: 0, dur: sorteio(0.7, 1.4), cor: cores[i % 3], r: sorteio(1.6, 3.4) });
    }
  }

  // ---------- Rodadas ----------
  function posicionar() {
    const cfg = config();
    jog.x = MEIO; jog.y = 462; jog.vx = jog.vy = 0; jog.dx = 0; jog.dy = -1; jog.drible = null; jog.recarga = 0; jog.ciclo = 0;
    vov.x = MEIO; vov.y = jog.y - 15 - cfg.dist; vov.t = 0; vov.espera = jogo.rodada === 1 ? 2.4 : 1.5; vov.sx = vov.sy = 0; vov.ang = Math.PI / 2; vov.giro = 0; vov.ciclo = 0;
    marcar('marca');
    bola.x = jog.x; bola.y = jog.y - 15; bola.vx = bola.vy = 0; bola.livre = false; bola.giro = 0;
    efeitos.particulas.length = 0; efeitos.textos.length = 0; efeitos.tremor = 0;
    palco.dataset.drible = 'pronto';
  }

  function novaRodada() {
    jogo.rodada += 1;
    jogo.tempo = TEMPO_RODADA; jogo.relogio = 0; jogo.fim = null; jogo.segundo = -1;
    posicionar();
    fecharPainel();
    fase('jogando');
    pintarPlacar(); pintarRelogio();
    texto(MEIO, 300, 'Rodada ' + jogo.rodada, COR.lima, 46, 1.3);
    if (jogo.rodada === 3) texto(MEIO, 338, '3.8 turbo', COR.coral, 26, 1.3);
    avisar('Rodada ' + jogo.rodada + ' de 3. Valendo.');
    tocar('apito');
    acumulado = 0;
    tela.focus({ preventScroll: true });
  }

  function comecar() {
    jogo.rodada = 0; jogo.voce = 0; jogo.vovo = 0; jogo.resultados = []; jogo.canetas = 0; jogo.elasticos = 0;
    if (cartao.url) { URL.revokeObjectURL(cartao.url); cartao.url = null; cartao.arquivo = null; }
    const r = palco.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) palco.scrollIntoView({ block: 'nearest', behavior: calmo.matches ? 'auto' : 'smooth' });
    novaRodada();
  }

  function fim(motivo) {
    const gol = motivo === 'gol';
    if (gol) jogo.voce += 1; else jogo.vovo += 1;
    jogo.resultados.push(gol);
    jogo.fim = motivo;
    jogo.espera = gol ? 1.5 : 1.0;
    entrada.toque = null;
    if (vov.estado !== 'batido') marcar('marca');
    fase('lance');
    pintarPlacar();
    if (gol) {
      fogos(bola.x, GOL.y + 6);
      texto(MEIO, 200, 'GOL!', COR.lima, 74, 1.5);
      tocar('gol'); vibrar([30, 40, 60]);
    } else {
      if (motivo === 'trave') { bola.vy = Math.abs(bola.vy) * 0.35; bola.vx *= 0.35; }
      if (motivo === 'roubo') texto(vov.x, vov.y - 30, 'Roubou!', COR.coral, 26);
      if (motivo === 'travou') texto(vov.x, vov.y - 30, 'Travou!', COR.coral, 26);
      if (motivo === 'tempo') texto(MEIO, 260, 'Tempo!', COR.coral, 40);
      efeitos.tremor = 1;
      tocar('perdeu'); vibrar(80);
    }
  }

  function intervalo() {
    const l = LANCE[jogo.fim];
    const ultima = jogo.rodada >= 3;
    avisar(l.titulo.join(' ') + ' Placar: você ' + jogo.voce + ', Vovô ' + jogo.vovo + '.');
    if (ultima) return apitoFinal();
    fase('intervalo');
    const proxima = jogo.rodada + 1;
    abrirPainel({
      etiqueta: 'Rodada ' + jogo.rodada + ' de 3',
      titulo: l.titulo, cor: l.cor,
      fala: escolher(l.falas),
      nota: proxima === 2 ? 'Na rodada 2 ele avisa menos e antecipa a jogada.' : 'Rodada 3: o Vovô vem 3.8 turbo.',
      acoes: [{ rotulo: 'Rodada ' + proxima, seta: true, classe: 'botao botao--lima', fn: novaRodada }]
    });
  }

  function apitoFinal() {
    fase('final');
    const venceu = jogo.voce > jogo.vovo;
    const placar = jogo.voce + ' × ' + jogo.vovo;
    const acoes = [];
    const compartilhar = { rotulo: 'Compartilhar o placar', classe: 'botao botao--lima', desativado: true, oculto: true, fn: compartilharCartao };
    const baixar = { rotulo: 'Baixar card', classe: 'botao botao--contorno botao--p meio', desativado: true, href: '#', download: nomeDoCartao() };
    acoes.push(compartilhar, baixar);
    acoes.push({ rotulo: venceu ? 'De novo' : 'Revanche', classe: 'botao botao--contorno botao--p meio', fn: comecar });
    acoes.push({ rotulo: 'Seguir @vovodox1', seta: true, classe: 'link-seta', href: 'https://www.instagram.com/vovodox1/', externo: true });
    abrirPainel({
      etiqueta: 'Apito final',
      titulo: venceu ? ['Ganhou', 'do Vovô.'] : ['O Vovô', 'segurou.'],
      cor: venceu ? 'lima' : 'coral',
      placar: placar,
      fala: FINAL[jogo.voce + '-' + jogo.vovo],
      nota: jogo.canetas || jogo.elasticos ? resumoDosDribles() : null,
      acoes: acoes
    });
    tocar('apito');
    gerarCartao().then((blob) => {
      if (!blob || jogo.fase !== 'final') return;
      cartao.url = URL.createObjectURL(blob);
      const bBaixar = painel.querySelector('[data-id="1"]');
      if (bBaixar) { bBaixar.href = cartao.url; bBaixar.removeAttribute('aria-disabled'); }
      try {
        cartao.arquivo = new File([blob], nomeDoCartao(), { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [cartao.arquivo] })) {
          const bComp = painel.querySelector('[data-id="0"]');
          if (bComp) { bComp.hidden = false; bComp.disabled = false; }
        }
      } catch (e) { cartao.arquivo = null; }
    });
  }

  function nomeDoCartao() { return (jogo.voce > jogo.vovo ? 'ganhei-do-vovo-' : 'x1-com-o-vovo-') + jogo.voce + 'x' + jogo.vovo + '.png'; }
  function resumoDosDribles() {
    const partes = [];
    if (jogo.canetas) partes.push(jogo.canetas + (jogo.canetas === 1 ? ' caneta' : ' canetas'));
    if (jogo.elasticos) partes.push(jogo.elasticos + (jogo.elasticos === 1 ? ' elástico' : ' elásticos'));
    if (partes.length) return partes.join(' · ');
    return jogo.voce > jogo.vovo ? 'Quem é do jogo sabe.' : 'Revanche marcada.';
  }
  function compartilharCartao() {
    if (!cartao.arquivo || !navigator.share) return;
    const venceu = jogo.voce > jogo.vovo;
    const placar = jogo.voce + '×' + jogo.vovo;
    const endereco = location.origin + location.pathname;
    navigator.share({
      files: [cartao.arquivo],
      title: 'Vai encarar?',
      text: (venceu ? 'Ganhei do Vovô do X1 por ' + placar + '.' : 'O Vovô do X1 me segurou: ' + placar + '.') + ' Vai encarar? ' + endereco
    }).catch(() => { /* a pessoa desistiu de compartilhar */ });
  }

  function pausar() {
    if (jogo.fase !== 'jogando') return;
    entrada.toque = null; entrada.teclas.clear();
    fase('pausa');
    abrirPainel({
      etiqueta: 'Pausa', titulo: ['Respira,', 'tropa.'], cor: 'lima',
      nota: 'O relógio parou em ' + elRelogio.textContent + '.',
      acoes: [{ rotulo: 'Voltar pro jogo', seta: true, classe: 'botao botao--lima', fn: () => { fecharPainel(); fase('jogando'); acumulado = 0; tela.focus({ preventScroll: true }); } }]
    });
  }

  // ---------- Painel ----------
  function no(tag, classe, conteudo) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (conteudo != null) n.textContent = conteudo;
    return n;
  }
  function seta() { const s = no('span', 'seta', '→'); s.setAttribute('aria-hidden', 'true'); return s; }

  function abrirPainel(c) {
    const itens = [];
    if (c.etiqueta) itens.push(no('p', 'etiqueta lima', c.etiqueta));
    const h = no('h2', 'painel__titulo');
    h.append(c.titulo[0]);
    if (c.titulo[1]) h.append(' ', no('span', c.cor || 'lima', c.titulo[1]));
    else h.className += ' ' + (c.cor || 'lima');
    itens.push(h);
    if (c.placar) {
      const p = no('p', 'placar');
      p.setAttribute('aria-label', 'Placar final: você ' + jogo.voce + ', Vovô ' + jogo.vovo);
      p.append(no('span', null, 'Você'), no('b', null, c.placar), no('span', null, 'Vovô'));
      itens.push(p);
    }
    if (c.fala) {
      const b = no('blockquote', 'painel__fala');
      b.append(no('p', null, c.fala), no('cite', null, 'Vovô'));
      itens.push(b);
    }
    if (c.nota) itens.push(no('p', 'painel__nota', c.nota));
    const linha = no('div', 'painel__acoes');
    c.acoes.forEach((a, i) => {
      const b = no(a.href ? 'a' : 'button', a.classe, a.rotulo);
      b.dataset.id = String(i);
      if (a.seta) b.append(' ', seta());
      if (a.href) {
        b.href = a.href;
        if (a.download) b.download = a.download;
        if (a.externo) { b.target = '_blank'; b.rel = 'noopener'; }
        if (a.desativado) b.setAttribute('aria-disabled', 'true');
      } else {
        b.type = 'button';
        b.disabled = !!a.desativado;
        b.addEventListener('click', a.fn);
      }
      if (a.oculto) b.hidden = true;
      linha.append(b);
    });
    itens.push(linha);
    painel.replaceChildren(...itens);
    painel.hidden = false;
    painel.scrollTop = 0;
    const foco = linha.querySelector('button:not([disabled]):not([hidden])') || linha.querySelector('a');
    if (foco) foco.focus({ preventScroll: true });
  }
  function fecharPainel() { painel.hidden = true; painel.replaceChildren(); }

  function pintarPlacar() {
    elVoce.textContent = jogo.voce;
    elVovo.textContent = jogo.vovo;
    elPlacar.setAttribute('aria-label', 'Placar: você ' + jogo.voce + ', Vovô ' + jogo.vovo);
    elRodadas.forEach((i, n) => {
      i.className = n < jogo.resultados.length ? (jogo.resultados[n] ? 'is-voce' : 'is-vovo') : (n === jogo.rodada - 1 ? 'is-atual' : '');
    });
  }
  function pintarRelogio() {
    const s = Math.max(0, Math.ceil(jogo.tempo));
    if (s === jogo.segundo) return;
    jogo.segundo = s;
    elRelogio.textContent = '0:' + String(s).padStart(2, '0');
    elRelogio.classList.toggle('is-fim', s <= 5);
    if (s <= 5 && s > 0 && jogo.fase === 'jogando') tocar('tique');
  }

  // ---------- Entrada ----------
  const TECLAS = { ArrowLeft: 'esq', a: 'esq', A: 'esq', ArrowRight: 'dir', d: 'dir', D: 'dir', ArrowUp: 'cima', w: 'cima', W: 'cima', ArrowDown: 'baixo', s: 'baixo', S: 'baixo' };

  window.addEventListener('keydown', (e) => {
    if (jogo.fase !== 'jogando' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    const direcao = TECLAS[e.key];
    if (direcao) { entrada.teclas.add(direcao); e.preventDefault(); return; }
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) chutar(); return; }
    if (e.repeat) return;
    if (e.key === 'z' || e.key === 'Z') driblar('elastico');
    else if (e.key === 'x' || e.key === 'X') driblar('caneta');
    else if (e.key === 'p' || e.key === 'P') pausar();
  });
  window.addEventListener('keyup', (e) => { const d = TECLAS[e.key]; if (d) entrada.teclas.delete(d); });
  window.addEventListener('blur', () => { entrada.teclas.clear(); });

  function ponto(e) {
    const r = tela.getBoundingClientRect();
    return { x: (e.clientX - r.left) * L / r.width, y: (e.clientY - r.top) * A / r.height };
  }
  tela.addEventListener('pointerdown', (e) => {
    if (jogo.fase !== 'jogando' || entrada.toque) return;
    const p = ponto(e);
    entrada.toque = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    try { tela.setPointerCapture(e.pointerId); } catch (err) { /* sem captura */ }
    e.preventDefault();
  });
  tela.addEventListener('pointermove', (e) => {
    const q = entrada.toque;
    if (!q || q.id !== e.pointerId) return;
    const p = ponto(e);
    q.x = p.x; q.y = p.y;
    // a base da alavanca acompanha o dedo, para a virada sair rápida
    const dx = q.x - q.ox, dy = q.y - q.oy, m = Math.hypot(dx, dy);
    if (m > ALAVANCA * 1.4) { q.ox = q.x - dx / m * ALAVANCA * 1.4; q.oy = q.y - dy / m * ALAVANCA * 1.4; }
  });
  const soltar = (e) => { if (entrada.toque && entrada.toque.id === e.pointerId) entrada.toque = null; };
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('contextmenu', (e) => e.preventDefault());

  palco.querySelectorAll('[data-acao]').forEach((b) => {
    const agir = () => {
      const a = b.dataset.acao;
      if (a === 'chute') chutar(); else driblar(a);
    };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); agir(); });
    b.addEventListener('click', (e) => { if (e.detail === 0) agir(); }); // teclado e leitor de tela
  });

  function lerEntrada() {
    let x = 0, y = 0;
    const t = entrada.teclas;
    if (t.has('esq')) x -= 1;
    if (t.has('dir')) x += 1;
    if (t.has('cima')) y -= 1;
    if (t.has('baixo')) y += 1;
    if (x || y) {
      const m = Math.hypot(x, y); x /= m; y /= m;
    } else if (entrada.toque) {
      const q = entrada.toque;
      x = (q.x - q.ox) / ALAVANCA; y = (q.y - q.oy) / ALAVANCA;
      const m = Math.hypot(x, y);
      if (m < 0.18) { x = 0; y = 0; } else if (m > 1) { x /= m; y /= m; }
    }
    entrada.atual.x = x; entrada.atual.y = y;
    return entrada.atual;
  }

  // ---------- Jogadas ----------
  function derrubar(tempo) {
    // o Vovô passa lotado pelo lugar onde a bola estava
    const dx = bola.x - vov.x, dy = bola.y - vov.y, d = Math.hypot(dx, dy) || 1;
    vov.t = tempo; vov.sx = dx / d * 300; vov.sy = dy / d * 300; vov.giro = calmo.matches ? 0 : 14;
    marcar('batido');
    vibrar(25);
  }

  function driblar(tipo) {
    if (jogo.fase !== 'jogando' || bola.livre || jog.drible || jog.recarga > 0) return;
    const cfg = config();
    const caiu = vov.estado === 'arma' || vov.estado === 'bote';
    const dvx = vov.x - jog.x, dvy = vov.y - jog.y, d = Math.hypot(dvx, dvy) || 1;

    if (tipo === 'caneta') {
      if (d > 108) { texto(jog.x, jog.y - 26, 'Longe demais', COR.branco, 16); jog.recarga = 0.4; return; }
      if (!caiu) { texto(vov.x, vov.y - 30, 'Fechou as pernas!', COR.coral, 22); fim('caneta'); return; }
      const alcance = d + 32, dur = 0.32;
      jog.dx = dvx / d; jog.dy = dvy / d;
      jog.drible = { tipo: tipo, t: dur, vx: jog.dx * alcance / dur, vy: jog.dy * alcance / dur };
      jog.recarga = 0.8;
      derrubar(cfg.batido + 0.35);
      jogo.canetas += 1;
      texto(vov.x, vov.y - 34, 'CANETA!', COR.lima, 34, 1.0);
    } else {
      const e = entrada.atual;
      let lado = Math.abs(e.x) > 0.3 ? Math.sign(e.x) : (vov.x >= jog.x ? -1 : 1);
      if (jog.x + lado * 62 < CAMPO.x0 + RAIO_J || jog.x + lado * 62 > CAMPO.x1 - RAIO_J) lado = -lado;
      const dur = 0.26;
      jog.drible = { tipo: tipo, t: dur, vx: lado * 62 / dur, vy: -16 / dur };
      if (caiu) {
        derrubar(cfg.batido);
        jogo.elasticos += 1;
        jog.recarga = 0.8;
        texto(jog.x + lado * 40, jog.y - 34, 'ELÁSTICO!', COR.lima, 30, 1.0);
      } else {
        jog.recarga = 1.1;
      }
    }
    tocar('drible');
  }

  function chutar() {
    if (jogo.fase !== 'jogando' || bola.livre || jog.drible) return;
    const e = entrada.atual;
    const dg = Math.hypot(MEIO - bola.x, GOL.y - bola.y);
    const alvo = MEIO + limitar(e.x, -1, 1) * 36 + gauss() * dg * 0.075;
    const dx = alvo - bola.x, dy = (GOL.y - 10) - bola.y, d = Math.hypot(dx, dy) || 1;
    bola.vx = dx / d * VEL_CHUTE; bola.vy = dy / d * VEL_CHUTE;
    bola.livre = true;
    tocar('chute');
  }

  // ---------- Simulação ----------
  function irPara(o, tx, ty, vel, dt) {
    const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy);
    if (d < 0.5) return 0;
    const p = Math.min(d, vel * dt);
    o.x += dx / d * p; o.y += dy / d * p;
    return p;
  }

  // O Vovô fecha a linha entre a bola e o gol; a correção lateral vem antes da de profundidade.
  function marcarBola(cfg, vel, dt) {
    let nx = MEIO - bola.x, ny = GOL.y - bola.y;
    const dg = Math.hypot(nx, ny) || 1;
    nx /= dg; ny /= dg;
    const alvoDist = Math.min(cfg.dist, Math.max(12, dg - 24));
    const t = (vov.x - bola.x) * nx + (vov.y - bola.y) * ny;
    let tx, ty;
    if (t < 4) { // ficou para trás: corre para voltar à frente da bola
      tx = bola.x + nx * alvoDist; ty = bola.y + ny * alvoDist;
    } else {
      const lx = bola.x + nx * t - vov.x, ly = bola.y + ny * t - vov.y;
      const prof = (alvoDist - t) * 0.4;
      tx = vov.x + lx + nx * prof; ty = vov.y + ly + ny * prof;
    }
    const andou = irPara(vov, tx, ty, vel, dt);
    vov.ciclo += andou * 0.09;
  }

  function passo(dt) {
    if (jogo.fase === 'lance') { passoLance(dt); return; }
    const cfg = config();
    jogo.tempo -= dt; jogo.relogio += dt;
    pintarRelogio();

    // quem joga
    const e = lerEntrada();
    if (jog.drible) {
      const d = jog.drible, p = Math.min(dt, d.t);
      jog.x += d.vx * p; jog.y += d.vy * p; jog.vx = d.vx; jog.vy = d.vy;
      d.t -= dt;
      if (d.t <= 0) jog.drible = null;
    } else {
      jog.vx = e.x * VEL_J; jog.vy = e.y * VEL_J;
      jog.x += jog.vx * dt; jog.y += jog.vy * dt;
      const m = Math.hypot(e.x, e.y);
      if (m > 0.2) { jog.dx = e.x / m; jog.dy = e.y / m; }
      if (jog.recarga > 0) jog.recarga -= dt;
    }
    jog.x = limitar(jog.x, CAMPO.x0 + RAIO_J, CAMPO.x1 - RAIO_J);
    jog.y = limitar(jog.y, CAMPO.y0 + RAIO_J + 2, CAMPO.y1 - RAIO_J);
    jog.ciclo += Math.hypot(jog.vx, jog.vy) * dt * 0.09;
    const pronto = jog.recarga <= 0 && !jog.drible ? 'pronto' : 'recarga';
    if (palco.dataset.drible !== pronto) palco.dataset.drible = pronto;

    // bola
    if (bola.livre) {
      bola.x += bola.vx * dt; bola.y += bola.vy * dt;
    } else {
      const k = 1 - Math.exp(-24 * dt);
      bola.x += (jog.x + jog.dx * 15 - bola.x) * k;
      bola.y += (jog.y + jog.dy * 15 - bola.y) * k;
      bola.x = limitar(bola.x, CAMPO.x0 + RAIO_B, CAMPO.x1 - RAIO_B);
      bola.y = limitar(bola.y, CAMPO.y0 + RAIO_B, CAMPO.y1 - RAIO_B);
      bola.vx = jog.vx; bola.vy = jog.vy;
    }
    bola.giro += Math.hypot(bola.vx, bola.vy) * dt * 0.06;

    // o Vovô
    if (vov.estado === 'marca') {
      marcarBola(cfg, cfg.vel, dt);
      if (!bola.livre) {
        if (dist(vov, bola) < cfg.alcance) vov.espera -= dt;
        if (vov.espera <= 0) { vov.t = cfg.aviso; marcar('arma'); tocar('aviso'); }
      }
    } else if (vov.estado === 'arma') {
      vov.t -= dt;
      if (bola.livre) { marcar('marca'); vov.espera = sorteio(cfg.espera[0], cfg.espera[1]); }
      else if (vov.t <= 0) {
        const ax = bola.x + bola.vx * cfg.previsao * 0.22 - vov.x, ay = bola.y + bola.vy * cfg.previsao * 0.22 - vov.y;
        const d = Math.hypot(ax, ay) || 1;
        vov.dx = ax / d; vov.dy = ay / d; vov.t = 0.3;
        marcar('bote');
      }
    } else if (vov.estado === 'bote') {
      vov.x += vov.dx * cfg.bote * dt; vov.y += vov.dy * cfg.bote * dt;
      vov.ciclo += cfg.bote * dt * 0.09;
      vov.t -= dt;
      if (vov.t <= 0) { vov.t = cfg.recupera; marcar('recupera'); }
    } else if (vov.estado === 'recupera') {
      marcarBola(cfg, cfg.vel * 0.35, dt);
      vov.t -= dt;
      if (vov.t <= 0) { marcar('marca'); vov.espera = sorteio(cfg.espera[0], cfg.espera[1]); }
    } else if (vov.estado === 'batido') {
      deslizar(dt);
      vov.t -= dt;
      if (vov.t <= 0) { marcar('marca'); vov.espera = sorteio(cfg.espera[0], cfg.espera[1]); }
    }
    vov.x = limitar(vov.x, CAMPO.x0 + RAIO_V, CAMPO.x1 - RAIO_V);
    vov.y = limitar(vov.y, CAMPO.y0 + RAIO_V, CAMPO.y1 - RAIO_V);
    if (vov.estado !== 'batido') vov.ang = Math.atan2(bola.y - vov.y, bola.x - vov.x);

    // corpo a corpo: quem joga não atravessa o Vovô em pé
    if (!jog.drible && vov.estado !== 'batido') {
      const d = dist(jog, vov), minimo = RAIO_J + RAIO_V - 3;
      if (d < minimo && d > 0.01) {
        jog.x += (jog.x - vov.x) / d * (minimo - d);
        jog.y += (jog.y - vov.y) / d * (minimo - d);
      }
    }

    // decisões do lance
    if (bola.livre) {
      if (vov.estado !== 'batido' && dist(vov, bola) < RAIO_V + RAIO_B + 2) return fim('travou');
      if (bola.y <= GOL.y) {
        if (bola.x > GOL.x0 + 3 && bola.x < GOL.x1 - 3) return fim('gol');
        if (Math.abs(bola.x - GOL.x0) <= 3 || Math.abs(bola.x - GOL.x1) <= 3) return fim('trave');
        return fim('fora');
      }
      if (bola.x < CAMPO.x0 || bola.x > CAMPO.x1 || bola.y > CAMPO.y1) return fim('fora');
    } else if (!jog.drible) {
      const db = dist(vov, bola);
      if (vov.estado === 'bote' && db < RAIO_V + RAIO_B + 3) return fim('roubo');
      if (vov.estado === 'marca' && db < RAIO_V + RAIO_B) return fim('roubo');
      if (jogo.tempo <= 0) return fim('tempo');
    }
  }

  function deslizar(dt) {
    vov.x += vov.sx * dt; vov.y += vov.sy * dt;
    const atrito = Math.pow(0.012, dt);
    vov.sx *= atrito; vov.sy *= atrito;
    vov.ang += vov.giro * dt; vov.giro *= Math.pow(0.05, dt);
  }

  // Depois do lance decidido, a cena continua por um instante antes do painel.
  function passoLance(dt) {
    jogo.espera -= dt;
    if (jogo.fim === 'gol' || jogo.fim === 'fora' || jogo.fim === 'trave') {
      bola.x += bola.vx * dt; bola.y += bola.vy * dt;
      const atrito = Math.pow(jogo.fim === 'gol' ? 0.004 : 0.2, dt);
      bola.vx *= atrito; bola.vy *= atrito;
      if (jogo.fim === 'gol') {
        bola.y = Math.max(bola.y, GOL.y - GOL.fundo + 7);
        bola.x = limitar(bola.x, GOL.x0 + 7, GOL.x1 - 7);
      }
      if (vov.estado === 'batido') deslizar(dt);
    } else {
      // a bola fica com o Vovô
      const k = 1 - Math.exp(-14 * dt);
      vov.ang = Math.atan2(jog.y - vov.y, jog.x - vov.x);
      bola.x += (vov.x + Math.cos(vov.ang) * 15 - bola.x) * k;
      bola.y += (vov.y + Math.sin(vov.ang) * 15 - bola.y) * k;
    }
    if (jogo.espera <= 0) intervalo();
  }

  function passoEfeitos(dt) {
    for (let i = efeitos.particulas.length - 1; i >= 0; i--) {
      const p = efeitos.particulas[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.12, dt); p.vy = p.vy * Math.pow(0.12, dt) + 140 * dt;
      if (p.t >= p.dur) efeitos.particulas.splice(i, 1);
    }
    for (let i = efeitos.textos.length - 1; i >= 0; i--) {
      const t = efeitos.textos[i];
      t.t += dt;
      if (t.t >= t.dur) efeitos.textos.splice(i, 1);
    }
    if (efeitos.tremor > 0) efeitos.tremor = Math.max(0, efeitos.tremor - dt * 3.5);
  }

  // ---------- Desenho ----------
  let escala = 2;
  function ajustar() {
    const r = tela.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(r.width * dpr), h = Math.round(r.width * dpr * A / L);
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    escala = w / L;
  }
  if ('ResizeObserver' in window) new ResizeObserver(ajustar).observe(tela);
  window.addEventListener('resize', ajustar);

  function caixaRedonda(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  function disco(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

  function desenharCampo() {
    ctx.fillStyle = COR.verde;
    ctx.fillRect(0, 0, L, A);
    const faixa = (CAMPO.y1 - CAMPO.y0) / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#16271F' : '#1A2D24';
      ctx.fillRect(CAMPO.x0, CAMPO.y0 + i * faixa, CAMPO.x1 - CAMPO.x0, faixa + 0.5);
    }
    // luz do refletor
    const luz = ctx.createRadialGradient(MEIO, 150, 10, MEIO, 150, 320);
    luz.addColorStop(0, 'rgba(217,244,91,.10)'); luz.addColorStop(1, 'rgba(217,244,91,0)');
    ctx.fillStyle = luz; ctx.fillRect(CAMPO.x0, CAMPO.y0, CAMPO.x1 - CAMPO.x0, CAMPO.y1 - CAMPO.y0);

    ctx.strokeStyle = 'rgba(244,241,232,.34)'; ctx.lineWidth = 2;
    ctx.strokeRect(CAMPO.x0, CAMPO.y0, CAMPO.x1 - CAMPO.x0, CAMPO.y1 - CAMPO.y0);
    const meioY = (CAMPO.y0 + CAMPO.y1) / 2;
    ctx.beginPath(); ctx.moveTo(CAMPO.x0, meioY); ctx.lineTo(CAMPO.x1, meioY); ctx.stroke();
    ctx.beginPath(); ctx.arc(MEIO, meioY, 42, 0, TAU); ctx.stroke();
    ctx.strokeRect(96, CAMPO.y0, 168, 66);
    ctx.strokeRect(96, CAMPO.y1 - 66, 168, 66);
    ctx.fillStyle = 'rgba(244,241,232,.34)'; disco(MEIO, meioY, 3);

    // gol do Vovô (em cima), com rede
    ctx.fillStyle = 'rgba(217,244,91,.07)';
    ctx.fillRect(GOL.x0, GOL.y - GOL.fundo, GOL.x1 - GOL.x0, GOL.fundo);
    ctx.strokeStyle = 'rgba(217,244,91,.28)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = GOL.x0 + 8; x < GOL.x1; x += 8) { ctx.moveTo(x, GOL.y - GOL.fundo); ctx.lineTo(x, GOL.y); }
    for (let y = GOL.y - GOL.fundo + 7; y < GOL.y; y += 7) { ctx.moveTo(GOL.x0, y); ctx.lineTo(GOL.x1, y); }
    ctx.stroke();
    ctx.strokeStyle = COR.lima; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(GOL.x0, GOL.y); ctx.lineTo(GOL.x0, GOL.y - GOL.fundo); ctx.lineTo(GOL.x1, GOL.y - GOL.fundo); ctx.lineTo(GOL.x1, GOL.y); ctx.stroke();
    // gol de baixo, só de enfeite
    ctx.strokeStyle = 'rgba(244,241,232,.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(GOL.x0, CAMPO.y1); ctx.lineTo(GOL.x0, CAMPO.y1 + 12); ctx.lineTo(GOL.x1, CAMPO.y1 + 12); ctx.lineTo(GOL.x1, CAMPO.y1); ctx.stroke();
  }

  function boneco(o, ang, tipo) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(2, 4, 13, 10, 0, 0, TAU); ctx.fill();
    ctx.rotate(ang);
    const p = Math.sin(o.ciclo) * 5;
    ctx.fillStyle = tipo === 'vovo' ? '#0B1210' : '#26302C';
    ctx.beginPath(); ctx.ellipse(3 + p, -6, 4.5, 3, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3 - p, 6, 4.5, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = tipo === 'vovo' ? COR.lima : COR.branco;
    ctx.strokeStyle = tipo === 'vovo' ? COR.oliva : '#B9B5A8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 13, 0, 0, TAU); ctx.fill(); ctx.stroke();
    if (tipo === 'vovo') {
      ctx.fillStyle = '#6B4530'; disco(1.5, 0, 6.8);
      ctx.strokeStyle = '#D5D1C6'; ctx.lineWidth = 2.2; // barba grisalha
      ctx.beginPath(); ctx.arc(1.5, 0, 6, -0.95, 0.95); ctx.stroke();
      ctx.fillStyle = COR.branco; // óculos brancos
      caixaRedonda(2.2, -6.2, 3.6, 5.4, 1.4); caixaRedonda(2.2, 0.8, 3.6, 5.4, 1.4);
    } else {
      ctx.fillStyle = COR.coral; // boné
      ctx.beginPath(); ctx.ellipse(6.5, 0, 4.2, 5.6, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
      disco(1, 0, 6.6);
      ctx.fillStyle = COR.branco; disco(1, 0, 1.2);
    }
    ctx.restore();
  }

  function desenharBola() {
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(bola.x + 1.5, bola.y + 2.5, RAIO_B, RAIO_B * 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = COR.branco; disco(bola.x, bola.y, RAIO_B);
    ctx.strokeStyle = COR.verde; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(bola.x, bola.y, RAIO_B - 2.2, bola.giro, bola.giro + 2.2); ctx.stroke();
  }

  function rotulo(txt, x, y, cor, alfa) {
    ctx.globalAlpha = alfa;
    ctx.font = '700 11px ' + FONTE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = cor; ctx.fillText(txt, x, y);
    ctx.globalAlpha = 1;
  }

  function desenhar() {
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    if (efeitos.tremor > 0 && !calmo.matches) ctx.translate((Math.random() - 0.5) * 6 * efeitos.tremor, (Math.random() - 0.5) * 6 * efeitos.tremor);
    desenharCampo();

    // alavanca de toque
    const q = entrada.toque;
    if (q && jogo.fase === 'jogando') {
      ctx.strokeStyle = 'rgba(244,241,232,.28)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.ox, q.oy, ALAVANCA, 0, TAU); ctx.stroke();
      const dx = q.x - q.ox, dy = q.y - q.oy, m = Math.hypot(dx, dy) || 1, k = Math.min(1, ALAVANCA / m);
      ctx.fillStyle = 'rgba(244,241,232,.4)'; disco(q.ox + dx * k, q.oy + dy * k, 10);
    }

    // aviso do bote
    if (vov.estado === 'arma' && jogo.fase !== 'final') {
      const cfg = config(), avanco = 1 - Math.max(0, vov.t) / cfg.aviso;
      ctx.strokeStyle = COR.coral; ctx.lineWidth = 3; ctx.globalAlpha = 0.9 - avanco * 0.5;
      ctx.beginPath(); ctx.arc(vov.x, vov.y, 17 + avanco * 14, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.35; ctx.fillStyle = COR.coral; disco(vov.x, vov.y, 17);
      ctx.globalAlpha = 1;
      ctx.font = '800 22px ' + FONTE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = COR.coral; ctx.fillText('!', vov.x, vov.y - 28);
    }
    if (vov.estado === 'bote') {
      ctx.strokeStyle = 'rgba(241,105,77,.55)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(vov.x - vov.dx * 34, vov.y - vov.dy * 34); ctx.lineTo(vov.x - vov.dx * 8, vov.y - vov.dy * 8); ctx.stroke();
      ctx.lineCap = 'butt';
    }

    const frenteJ = Math.atan2(jog.dy, jog.dx);
    // quem está mais abaixo no campo é desenhado por cima
    if (vov.y <= jog.y) { boneco(vov, vov.ang, 'vovo'); desenharBola(); boneco(jog, frenteJ, 'voce'); }
    else { boneco(jog, frenteJ, 'voce'); desenharBola(); boneco(vov, vov.ang, 'vovo'); }

    // Vovô batido: estrelinhas girando
    if (vov.estado === 'batido') {
      const g = performance.now() / 140;
      ctx.fillStyle = COR.lima;
      for (let i = 0; i < 3; i++) disco(vov.x + Math.cos(g + i * TAU / 3) * 17, vov.y - 6 + Math.sin(g + i * TAU / 3) * 7, 2.2);
    }

    // nomes no começo da rodada
    if (jogo.fase === 'jogando' && jogo.relogio < 2.6) {
      const alfa = Math.min(1, (2.6 - jogo.relogio) / 0.5);
      rotulo('VOVÔ', vov.x, vov.y - 24, COR.lima, alfa);
      rotulo('VOCÊ', jog.x, jog.y + 25, COR.branco, alfa);
    }

    for (const p of efeitos.particulas) {
      ctx.globalAlpha = 1 - p.t / p.dur; ctx.fillStyle = p.cor; disco(p.x, p.y, p.r);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of efeitos.textos) {
      const a = t.t / t.dur;
      const entrou = calmo.matches ? 1 : Math.min(1, t.t / 0.12);
      ctx.globalAlpha = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3;
      ctx.font = '800 ' + (t.tam * (0.7 + 0.3 * entrou)).toFixed(1) + 'px ' + FONTE;
      const y = t.y - (calmo.matches ? 0 : a * 16);
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(16,27,24,.85)'; ctx.lineJoin = 'round';
      ctx.strokeText(t.txt.toUpperCase(), t.x, y);
      ctx.fillStyle = t.cor; ctx.fillText(t.txt.toUpperCase(), t.x, y);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Card para compartilhar ----------
  function imagem(src) {
    return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  }
  async function gerarCartao() {
    const venceu = jogo.voce > jogo.vovo;
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    try {
      await Promise.all([
        document.fonts.load('800 100px "Barlow Condensed"'),
        document.fonts.load('italic 800 100px "Barlow Condensed"'),
        document.fonts.load('600 30px "Barlow"'),
        document.fonts.load('500 30px "Barlow"')
      ]);
    } catch (e) { /* segue com a fonte do sistema */ }
    const marca = await imagem('assets/img/marca-horizontal.svg');
    const caber = (txt, peso, px, largura) => {
      g.font = peso + ' ' + px + 'px ' + FONTE;
      const w = g.measureText(txt).width;
      if (w > largura) g.font = peso + ' ' + Math.floor(px * largura / w) + 'px ' + FONTE;
    };

    g.fillStyle = COR.verde; g.fillRect(0, 0, 1080, 1350);
    g.strokeStyle = 'rgba(244,241,232,.07)'; g.lineWidth = 6;
    g.beginPath(); g.arc(1080, 1350, 540, 0, TAU); g.stroke();
    g.beginPath(); g.arc(1080, 1350, 300, 0, TAU); g.stroke();
    g.strokeRect(56, 56, 968, 1238);
    if (marca) g.drawImage(marca, 110, 116, 313, 90);

    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = COR.lima; g.font = '600 30px "Barlow", sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '5px';
    g.fillText('VAI ENCARAR? · X1 EM 3 RODADAS', 112, 340);
    if ('letterSpacing' in g) g.letterSpacing = '0px';

    const linha1 = venceu ? 'GANHEI' : 'O VOVÔ';
    const linha2 = venceu ? 'DO VOVÔ.' : 'ME SEGUROU.';
    caber(linha1, '800', 216, 860); g.fillStyle = COR.branco; g.fillText(linha1, 104, 540);
    caber(linha2, '800', 216, 860); g.fillStyle = venceu ? COR.lima : COR.coral; g.fillText(linha2, 104, 722);

    // placar
    const py = 800, ph = 230;
    g.strokeStyle = COR.branco; g.lineWidth = 6; g.strokeRect(110, py, 860, ph);
    g.fillStyle = COR.branco; g.fillRect(330, py, 420, ph);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 76px ' + FONTE; g.fillText('VOCÊ', 220, py + ph / 2 + 4); g.fillText('VOVÔ', 860, py + ph / 2 + 4);
    g.fillStyle = COR.verde; g.font = '800 190px ' + FONTE; g.fillText(jogo.voce + ' × ' + jogo.vovo, 540, py + ph / 2 + 10);

    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(244,241,232,.82)'; g.font = '500 40px "Barlow", sans-serif';
    g.fillText(resumoDosDribles(), 112, 1112);

    g.font = '800 78px ' + FONTE; g.fillStyle = COR.branco; g.fillText('pega', 112, 1238);
    const w = g.measureText('pega ').width;
    g.font = 'italic 800 78px ' + FONTE; g.fillStyle = COR.lima; g.fillText('la vision', 112 + w, 1238);
    g.textAlign = 'right'; g.fillStyle = COR.branco; g.font = '600 36px "Barlow", sans-serif';
    g.fillText('@vovodox1', 968, 1236);

    return new Promise((ok) => { try { c.toBlob(ok, 'image/png'); } catch (e) { ok(null); } });
  }

  // ---------- Laço ----------
  let anterior = 0, acumulado = 0;
  function quadro(agora) {
    const dt = Math.min(0.1, Math.max(0, (agora - anterior) / 1000));
    anterior = agora;
    if (jogo.fase === 'jogando' || jogo.fase === 'lance') {
      acumulado += dt;
      let voltas = 0;
      while (acumulado >= PASSO && voltas < 8 && (jogo.fase === 'jogando' || jogo.fase === 'lance')) { passo(PASSO); acumulado -= PASSO; voltas += 1; }
      if (voltas === 8) acumulado = 0;
    }
    passoEfeitos(dt);
    desenhar();
    requestAnimationFrame(quadro);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
  const botaoMenu = document.querySelector('[data-menu-botao]');
  if (botaoMenu) botaoMenu.addEventListener('click', pausar);

  const botaoComecar = palco.querySelector('[data-comecar]');
  if (botaoComecar) botaoComecar.addEventListener('click', comecar);

  posicionar();
  ajustar();
  requestAnimationFrame((t) => { anterior = t; requestAnimationFrame(quadro); });
})();
