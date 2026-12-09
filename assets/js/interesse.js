// Formulário de interesse (Parcerias).
// Monta um e-mail pronto para a equipe e abre o aplicativo de e-mail de quem
// preencheu. Nada do que a pessoa escreve é enviado ou guardado pelo site.
(function () {
  var form = document.querySelector('[data-interesse]');
  var retorno = document.querySelector('[data-interesse-retorno]');
  if (!form || !retorno) return;

  var texto = retorno.querySelector('[data-interesse-texto]');
  var abrir = retorno.querySelector('[data-interesse-abrir]');
  var copiar = retorno.querySelector('[data-interesse-copiar]');
  var destino = form.getAttribute('data-destino');
  var mensagem = { assunto: '', corpo: '' };

  function valor(nome) { return (form.elements[nome].value || '').trim(); }

  function montar() {
    var linhas = [
      'Nome: ' + valor('Nome'),
      'Marca ou empresa: ' + valor('Marca'),
      'Formato de interesse: ' + valor('Formato')
    ];
    if (valor('Quando')) linhas.push('Data ou período: ' + valor('Quando'));
    if (valor('Link')) linhas.push('Site ou perfil da marca: ' + valor('Link'));
    linhas.push('', 'A ideia:', valor('Ideia').replace(/\r?\n/g, '\r\n'));
    return { assunto: 'Interesse em parceria: ' + valor('Marca'), corpo: linhas.join('\r\n') };
  }

  form.addEventListener('submit', function (evento) {
    evento.preventDefault();
    mensagem = montar();
    texto.textContent = mensagem.corpo;
    abrir.href = 'mailto:' + destino +
      '?subject=' + encodeURIComponent(mensagem.assunto) +
      '&body=' + encodeURIComponent(mensagem.corpo);
    copiar.textContent = 'Copiar mensagem';
    retorno.hidden = false;
    retorno.focus();
    abrir.click();
  });

  copiar.addEventListener('click', function () {
    var tudo = 'Para: ' + destino + '\r\nAssunto: ' + mensagem.assunto + '\r\n\r\n' + mensagem.corpo;
    function pronto() { copiar.textContent = 'Mensagem copiada'; }
    function marcar() {
      // Sem acesso à área de transferência: deixa o texto selecionado pra copiar na mão.
      var faixa = document.createRange();
      faixa.selectNodeContents(texto);
      var selecao = window.getSelection();
      selecao.removeAllRanges();
      selecao.addRange(faixa);
      copiar.textContent = 'Texto selecionado: copia com Ctrl+C';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tudo).then(pronto, marcar);
    } else {
      marcar();
    }
  });
})();
