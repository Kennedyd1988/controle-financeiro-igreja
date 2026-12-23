// Relatórios em PDF do SOFT+ Financeiro de Igrejas — visual único para todos.
//
// Este módulo NÃO conhece Firebase nem a tela: recebe os dados já prontos e
// devolve o objeto jsPDF (quem chama decide salvar). Por isso dá para testar
// em Node, com dados de exemplo, sem abrir o app.
//
// Decisões de design (por quê):
// - Mesmo propósito do Modo simples: quem não é da área lê a resposta primeiro.
//   O quadro azul do topo diz quanto ficou e mostra a conta (saldo anterior, entradas, saídas);
//   as relações vêm depois, para quem quer conferir.
// - Mesmas cores do Modo simples. Verde = entrada, vermelho = saída, sempre com a
//   palavra ao lado, para valer também na impressão em preto e branco.
// - Letra de 8,5 pontos ou mais nas relações (antes 6,5), sem grade. Cada parte tem a sua
//   cor (TONS): faixa no título, linhas alternadas e valores; azul no que não é entrada nem saída.
// - O total fica no título de cada relação, junto da quantidade.
// - Fluxo contínuo: quebra sozinho, repete o cabeçalho das tabelas e numera as
//   páginas. Da segunda folha em diante o cabeçalho é uma linha só. A assinatura
//   aparece UMA vez, no final.

export const TEMA = {
  tinta:  [15, 41, 66],      // --ink
  mudo:   [77, 100, 128],    // --dim
  linha:  [211, 223, 235],   // --line
  suave:  [238, 244, 251],   // --soft
  quadro: [11, 79, 174],     // quadro do saldo
  quadroLinha: [92, 137, 203],
  verde:  [11, 107, 70],     // --in
  verdeBarra: [143, 211, 180],
  vermelho: [176, 47, 47],   // --out
  vermelhoBarra: [239, 177, 171],
};
// Cor de cada parte: faixa do título, linhas alternadas, riscos e letra.
const TONS = {
  entrou: { faixa: [208, 237, 223], zebra: [241, 250, 245], risco: [185, 226, 207], letra: TEMA.verde },
  saiu:   { faixa: [250, 220, 217], zebra: [254, 245, 244], risco: [240, 202, 198], letra: TEMA.vermelho },
  geral:  { faixa: [214, 229, 248], zebra: [243, 247, 253], risco: [191, 211, 236], letra: [11, 79, 174] },
};
const T = TEMA;
const ESQ = 14, DIR = 196, LARG = DIR - ESQ, COL = 87;   // mm; COL = largura de cada uma das duas colunas
const FIM_UTIL = 280, TOPO_SEGUINTE = 20;
const FONTE = 8.5, ALT_LINHA = 5.7;

// O espaço especial que vem depois do "R$" é medido errado pelo jsPDF e desalinha à direita.
export const fmtBRL = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace('-', '- ').replace(/\u00a0/g, ' ');
const dataBR = (iso) => { if(!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const soma = (lista, campo) => lista.reduce((s, l) => s + (l[campo] || 0), 0);
const pct = (a, b) => (b > 0 ? Math.round(a / b * 100) + '%' : '');
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const juntar = (...partes) => partes.filter(Boolean).join(' - ');
const ehDizimo = (nome) => (nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes('dizimo');

// ---------------------------------------------------------------------------
// Construtor: devolve "R", um pequeno kit de desenho que controla a posição
// vertical (R.y) e a paginação. d: { igreja, titulo, periodo }
// ---------------------------------------------------------------------------
function novoRelatorio(JsPDF, d){
  const pdf = new JsPDF(), igreja = d.igreja;
  const R = { pdf, y: 0 };
  const comCabecalho = new Set();
  const nome = igreja.nomeRelatorio || igreja.nome || 'Igreja';
  const letra = (tam, cor = T.tinta, estilo = 'normal') => { pdf.setFont('helvetica', estilo); pdf.setFontSize(tam); pdf.setTextColor(...cor); };
  // Diminui a letra até o texto caber; se nem na menor couber, corta com reticências.
  const caber = (t, larg, tam, min) => {
    t = String(t ?? '');
    pdf.setFontSize(tam);
    while(tam > min && pdf.getTextWidth(t) > larg){ tam -= 0.25; pdf.setFontSize(tam); }
    if(pdf.getTextWidth(t) > larg){ while(t && pdf.getTextWidth(t + '...') > larg) t = t.slice(0, -1); t = t.trimEnd() + '...'; }
    return t;
  };
  const risco = (x1, x2, y, cor = T.linha, esp = 0.2) => { pdf.setDrawColor(...cor); pdf.setLineWidth(esp); pdf.line(x1, y, x2, y); };

  R.cabecalho = () => {
    const pag = pdf.getCurrentPageInfo().pageNumber;
    comCabecalho.add(pag);
    if(pag > 1){
      letra(8.5, T.mudo); pdf.text(caber(nome, 95, 8.5, 7), ESQ, 13);
      letra(8.5, T.mudo); pdf.text(caber(juntar(d.titulo, d.periodo), 82, 8.5, 6.5), DIR, 13, { align: 'right' });
      risco(ESQ, DIR, 15.5);
      R.y = TOPO_SEGUINTE;
      return;
    }
    let x = ESQ;
    if(igreja.logo){
      try{
        const p = pdf.getImageProperties(igreja.logo), k = Math.min(24 / p.width, 16 / p.height);
        pdf.addImage(igreja.logo, p.fileType, ESQ, 11 + (16 - p.height * k) / 2, p.width * k, p.height * k);
        x = ESQ + p.width * k + 5;
      } catch(e){ /* segue sem logo */ }
    }
    // Nome à esquerda (até duas linhas), relatório e período à direita.
    const largNome = 122 - x;
    letra(13, T.tinta, 'bold');
    let linhas = pdf.splitTextToSize(nome, largNome);
    if(linhas.length > 2){ pdf.setFontSize(10.5); linhas = pdf.splitTextToSize(nome, largNome).slice(0, 2); }
    const y0 = linhas.length > 1 ? 15 : 18;
    pdf.text(linhas, x, y0);
    letra(9, T.mudo); pdf.text('Departamento de Tesouraria', x, y0 + (linhas.length - 1) * 5.2 + 5.2);
    letra(9, T.mudo); pdf.text(d.titulo, DIR, 18, { align: 'right' });
    letra(13, T.tinta, 'bold'); pdf.text(caber(d.periodo, 70, 13, 8), DIR, 23.8, { align: 'right' });
    R.y = 33;
  };
  R.novaPagina = () => { pdf.addPage(); R.cabecalho(); };
  // Garante "h" mm livres; senão abre página nova (já com cabeçalho).
  R.garantir = (h) => { if(R.y + h > FIM_UTIL) R.novaPagina(); };

  // Quadro azul: a resposta à esquerda e a conta à direita.
  // conta: [[rotulo, texto]]; a última linha sai em negrito.
  R.quadro = ({ rotulo, valor, nota, conta, semTotal }) => {
    R.resposta = `${rotulo}: ${valor}`;
    const passo = 7, h = Math.max(34, conta.length * passo + 9), y = R.y, meio = y + h / 2, branco = [255, 255, 255];
    pdf.setFillColor(...T.quadro); pdf.roundedRect(ESQ, y, LARG, h, 4, 4, 'F');
    const notas = nota ? (pdf.setFontSize(8.5), pdf.splitTextToSize(nota, 82).slice(0, 2)) : [];
    const y0 = meio - (notas.length ? 3.6 + (notas.length - 1) * 1.8 : 0.4);
    letra(10, branco); pdf.text(rotulo, ESQ + 8, y0 - 3.5);
    letra(25, branco, 'bold'); pdf.text(caber(valor, 82, 25, 14), ESQ + 8, y0 + 7);
    if(notas.length){ letra(8.5, branco); pdf.text(notas, ESQ + 8, y0 + 13.5); }
    const x1 = 114, x2 = DIR - 8, yc = meio - conta.length * passo / 2;
    conta.forEach(([rot, val], i) => {
      const yy = yc + i * passo, ult = !semTotal && i === conta.length - 1;
      if(i) risco(x1, x2, yy, T.quadroLinha);
      letra(9.5, branco, ult ? 'bold' : 'normal');
      pdf.text(rot, x1, yy + 4.7); pdf.text(val, x2, yy + 4.7, { align: 'right' });
    });
    R.y = y + h + 8;
  };

  // Título de uma parte, com a quantidade ao lado e o total à direita.
  // "reserva" evita deixar o título sozinho no pé da página.
  // A tabela que vier depois usa a mesma cor (R.tom).
  R.secao = (titulo, { qtd = '', total = '', tom = 'geral', x1 = ESQ, x2 = DIR, reserva = 30 } = {}) => {
    if(reserva) R.garantir(reserva);
    const c = R.tom = TONS[tom];
    pdf.setFillColor(...c.faixa); pdf.roundedRect(x1, R.y, x2 - x1, 8, 1.5, 1.5, 'F');
    letra(11.5, c.letra, 'bold'); pdf.text(titulo, x1 + 2.5, R.y + 5.5);
    const w = pdf.getTextWidth(titulo);
    if(qtd){ letra(8.5, T.tinta); pdf.text(qtd, x1 + w + 5.5, R.y + 5.4); }
    if(total){ letra(11.5, c.letra, 'bold'); pdf.text(total, x2 - 2, R.y + 5.5, { align: 'right' }); }
    R.y += 9;
  };
  R.nota = (texto) => {
    letra(8.5, T.mudo); const l = pdf.splitTextToSize(texto, LARG - 5);
    R.garantir(l.length * 4 + 4); pdf.text(l, ESQ + 2.5, R.y + 3); R.y += l.length * 4 + 4;
  };

  // Tabela só com linhas finas. Repete o cabeçalho dela e o da igreja em cada folha.
  // colunas: [{ t, w, num, cor }]; destaque: índices das linhas em negrito.
  R.tabela = ({ colunas, corpo, x1 = ESQ, x2 = DIR, destaque = [], apagadas = [], espaco = 7, pad = 1.05, fonte = FONTE, semTitulos }) => {
    // Não deixa só uma ou duas linhas perdidas na folha seguinte: leva três.
    const cabem = Math.floor((FIM_UTIL - R.y) / (fonte * 0.4057 + 2 * pad)) - 1, n = corpo.length - 3;
    if(cabem > 5 && corpo.length > cabem && corpo.length - cabem < 3){
      R.tabela({ colunas, corpo: corpo.slice(0, n), x1, x2, destaque: destaque.filter(i => i < n), pad, fonte });
      R.novaPagina();
      corpo = corpo.slice(n); destaque = destaque.filter(i => i >= n).map(i => i - n);
    }
    pdf.autoTable({
      startY: R.y, theme: 'plain', head: semTitulos ? undefined : [colunas.map(c => c.t)], body: corpo,
      margin: { left: x1, right: 210 - x2, top: TOPO_SEGUINTE, bottom: 297 - FIM_UTIL },
      styles: { font: 'helvetica', fontSize: fonte, textColor: T.tinta, lineColor: R.tom.risco, lineWidth: { bottom: 0.15 } },
      alternateRowStyles: { fillColor: R.tom.zebra },
      headStyles: { fontSize: 8, fontStyle: 'bold', textColor: R.tom.letra, lineColor: R.tom.letra, lineWidth: { bottom: 0.3 } },
      columnStyles: Object.fromEntries(colunas.map((c, i) => [i, { cellWidth: c.w || 'auto', halign: c.num ? 'right' : 'left' }])),
      rowPageBreak: 'avoid',
      didParseCell: (x) => {
        const i = x.column.index, c = colunas[i], s = x.cell.styles;
        // Nas pontas, o mesmo recuo da faixa do título e do total.
        s.cellPadding = { top: pad, bottom: pad, left: i ? 0.8 : 2.5, right: i < colunas.length - 1 ? 0.8 : 2 };
        if(x.section === 'head'){ if(c.num) s.halign = 'right'; return; }
        if(apagadas.includes(x.row.index)) s.textColor = T.mudo;
        else if(c.cor && x.cell.raw) s.textColor = typeof c.cor === 'function' ? c.cor(x.row.index) || T.tinta : c.cor;
        if(destaque.includes(x.row.index)){ s.fontStyle = 'bold'; s.fillColor = R.tom.faixa; }
        // Nas duas colunas de nomes a linha tem altura fixa: a letra diminui para caber.
        if(c.caber){ x.cell.text = [caber(x.cell.raw, c.w - (i ? 1.8 : 3.5), fonte, 6.5)]; s.fontSize = pdf.getFontSize(); }
      },
      // d.pageNumber do autoTable é relativo à tabela (começa em 1 mesmo que ela
      // comece na página 2); por isso a página real vem do próprio jsPDF.
      willDrawPage: () => { if(!comCabecalho.has(pdf.getCurrentPageInfo().pageNumber)) R.cabecalho(); },
    });
    R.y = pdf.lastAutoTable.finalY + espaco;
  };

  // Relação de nomes em duas colunas, folha a folha: enche a esquerda, depois a direita.
  R.duasColunas = ({ colunas, corpo }) => {
    let resto = corpo;
    while(resto.length){
      let cabem = Math.floor((FIM_UTIL - R.y) / ALT_LINHA) - 1;
      if(cabem < 3 && resto.length > cabem * 2){ R.novaPagina(); cabem = Math.floor((FIM_UTIL - R.y) / ALT_LINHA) - 1; }
      const n = Math.min(cabem, Math.ceil(resto.length / 2)), y0 = R.y;
      R.tabela({ colunas, corpo: resto.slice(0, n), x2: ESQ + COL });
      const fim = R.y;
      if(resto.length > n){ R.y = y0; R.tabela({ colunas, corpo: resto.slice(n, n * 2), x1: DIR - COL }); }
      R.y = Math.max(fim, R.y);
      resto = resto.slice(n * 2);
      if(resto.length) R.novaPagina();
    }
  };

  // Barras por tipo (as 5 maiores e o restante somado), em uma coluna.
  const barras = (titulo, itens, total, tom, x1, x2) => {
    const cor = tom === 'entrou' ? T.verdeBarra : T.vermelhoBarra;
    const y0 = R.y;
    R.secao(titulo, { tom, x1, x2, reserva: 0 });
    R.y += 2;
    if(!itens.length){ letra(FONTE, T.mudo); pdf.text('Nada registrado.', x1, R.y + 3); R.y += 8; }
    const max = Math.max(...itens.map(i => i[1]), 0.01);
    itens.forEach(([rot, v]) => {
      const val = fmtBRL(v), p = pct(v, total);
      letra(9, T.tinta, 'bold'); pdf.text(val, x2, R.y + 3, { align: 'right' });
      const wv = pdf.getTextWidth(val);
      letra(8.5, T.mudo); pdf.text(p, x2 - wv - 2, R.y + 3, { align: 'right' });
      const wp = pdf.getTextWidth(p);
      letra(9); pdf.text(caber(rot, x2 - x1 - wv - wp - 6, 9, 7.5), x1, R.y + 3);
      pdf.setFillColor(...T.suave); pdf.rect(x1, R.y + 4.4, x2 - x1, 1.7, 'F');
      pdf.setFillColor(...cor); pdf.rect(x1, R.y + 4.4, Math.max((x2 - x1) * v / max, 0.6), 1.7, 'F');
      R.y += 8.2;
    });
    const fim = R.y; R.y = y0;
    return fim;
  };
  const porTipo = (lista) => {
    const g = {};
    lista.forEach(l => { const k = l.categoriaNome || l.categoria || 'Sem tipo'; g[k] = (g[k] || 0) + (l.valor || 0); });
    const o = Object.entries(g).sort((a, b) => b[1] - a[1]);
    if(o.length <= 6) return o;
    return [...o.slice(0, 5), [`Outros ${o.length - 5} tipos`, o.slice(5).reduce((s, i) => s + i[1], 0)]];
  };
  R.porCategoria = (entradas, saidas) => {
    const e = porTipo(entradas), s = porTipo(saidas);
    R.garantir(16 + Math.max(e.length, s.length) * 8.2);
    const f1 = barras('Entradas por categoria', e, soma(entradas, 'valor'), 'entrou', ESQ, ESQ + COL);
    const f2 = barras('Saídas por categoria', s, soma(saidas, 'valor'), 'saiu', DIR - COL, DIR);
    R.y = Math.max(f1, f2) + 4;
  };
  R.porTipo = (titulo, lista) => { const t = porTipo(lista); if(t.length < 2) return; R.garantir(16 + t.length * 8.2); R.y = barras(titulo, t, soma(lista, 'valor'), 'entrou', ESQ, DIR) + 4; };

  // Quanto falta para a meta (campanha).
  R.meta = (arrecadado, meta) => {
    R.secao('Meta da campanha', { total: fmtBRL(meta) });
    R.y += 2;
    pdf.setFillColor(...T.suave); pdf.roundedRect(ESQ, R.y, LARG, 5, 2.5, 2.5, 'F');
    const w = LARG * Math.min(arrecadado / meta, 1);
    if(w > 5){ pdf.setFillColor(...T.verdeBarra); pdf.roundedRect(ESQ, R.y, w, 5, 2.5, 2.5, 'F'); }
    letra(9); pdf.text(arrecadado >= meta ? `Meta alcançada (${pct(arrecadado, meta)}).` : `Arrecadado: ${pct(arrecadado, meta)} da meta. Falta arrecadar ${fmtBRL(meta - arrecadado)}.`, ESQ, R.y + 9.5);
    R.y += 17;
  };

  // Colunas de entrou e saiu por mês (relatório do ano).
  R.graficoMensal = (meses) => {
    R.secao('Mês a mês', { reserva: 60 });
    const base = R.y + 34, altMax = 30, slot = LARG / meses.length, larg = 5;
    const max = Math.max(...meses.map(m => Math.max(m.receitas, m.despesas)), 0.01);
    letra(8.5, T.mudo);
    pdf.setFillColor(...T.verdeBarra); pdf.rect(DIR - 38, R.y - 6.5, 3, 3, 'F'); pdf.text('Entradas', DIR - 33.5, R.y - 3.9);
    pdf.setFillColor(...T.vermelhoBarra); pdf.rect(DIR - 17, R.y - 6.5, 3, 3, 'F'); pdf.text('Saídas', DIR - 12.5, R.y - 3.9);
    meses.forEach((m, i) => {
      const x = ESQ + i * slot + (slot - 2 * larg - 0.6) / 2, ha = altMax * m.receitas / max, hb = altMax * m.despesas / max;
      pdf.setFillColor(...T.verdeBarra); if(ha > 0) pdf.rect(x, base - ha, larg, ha, 'F');
      pdf.setFillColor(...T.vermelhoBarra); if(hb > 0) pdf.rect(x + larg + 0.6, base - hb, larg, hb, 'F');
      letra(8.5, T.mudo); pdf.text(m.nome.slice(0, 3), ESQ + i * slot + slot / 2, base + 4.5, { align: 'center' });
    });
    risco(ESQ, DIR, base);
    R.y = base + 10;
  };

  // Assinaturas: uma única vez, no final do relatório.
  R.assinaturas = () => {
    // Se as assinaturas forem para uma folha nova, o resultado vai junto: ninguém assina uma folha vazia.
    if(R.y + 21 > FIM_UTIL + 4){ R.novaPagina(); letra(11, T.tinta, 'bold'); pdf.text(R.resposta, ESQ, R.y + 5); R.y += 12; }
    const y = R.y + 12;
    [[55, igreja.pastor, 'Pastor'], [155, igreja.tesoureiro, 'Tesoureiro']].forEach(([x, quem, cargo]) => {
      risco(x - 36, x + 36, y, T.tinta, 0.25);
      if(quem){ letra(9.5); pdf.text(caber(quem, 72, 9.5, 7), x, y + 4.8, { align: 'center' }); }
      letra(8.5, T.mudo); pdf.text(cargo, x, y + (quem ? 9 : 4.8), { align: 'center' });
    });
    R.y = y + 10;
  };

  // Numeração só quando o relatório tem mais de uma página.
  R.finalizar = () => {
    const n = pdf.getNumberOfPages();
    if(n > 1) for(let i = 1; i <= n; i++){ pdf.setPage(i); letra(8.5, T.mudo); pdf.text(`Página ${i} de ${n}`, DIR, 289, { align: 'right' }); }
    return pdf;
  };

  R.cabecalho();
  return R;
}

// ---------------------------------------------------------------------------
// Blocos reaproveitados
// ---------------------------------------------------------------------------
const VALOR = (t, cor, w = 26) => ({ t, w, num: true, cor });
const menos = (v) => (v ? '- ' : '') + fmtBRL(v);
const mais = (v) => (v ? '+ ' : '') + fmtBRL(v);

function secaoEntradas(R, receitas){
  const dizimos = receitas.filter(l => ehDizimo(l.categoriaNome));
  const ofertas = receitas.filter(l => !ehDizimo(l.categoriaNome));
  R.secao('Dízimos', { qtd: dizimos.length ? quantos(dizimos.length, 'registro', 'registros') : '', total: fmtBRL(soma(dizimos, 'valor')), tom: 'entrou' });
  const linhas = dizimos.map(l => [l.membroNome || 'Sem nome', dataBR(l.dataStr), fmtBRL(l.valor)]);
  if(!linhas.length) R.nota('Nenhum dízimo registrado neste mês.');
  else R.duasColunas({ corpo: linhas, colunas: [{ t: 'Nome', w: 45, caber: true }, { t: 'Data', w: 18 }, VALOR('Valor', T.verde, 24)] });

  R.secao('Ofertas e outras entradas', { qtd: ofertas.length ? quantos(ofertas.length, 'registro', 'registros') : '', total: fmtBRL(soma(ofertas, 'valor')), tom: 'entrou' });
  if(!ofertas.length) R.nota('Nenhuma oferta registrada neste mês.');
  else R.tabela({
    colunas: [{ t: 'Tipo' }, { t: 'Nome', w: 62 }, { t: 'Data', w: 20 }, VALOR('Valor', T.verde)],
    corpo: ofertas.map(l => [juntar(l.categoriaNome, l.descricao), l.membroNome || '', dataBR(l.dataStr), fmtBRL(l.valor)]),
  });
}
function secaoSaidas(R, titulo, despesas, vazio){
  R.secao(titulo, { qtd: despesas.length ? quantos(despesas.length, 'registro', 'registros') : '', total: fmtBRL(soma(despesas, 'valor')), tom: 'saiu' });
  if(!despesas.length) R.nota(vazio);
  else R.tabela({
    colunas: [{ t: 'Descrição' }, { t: 'Data', w: 20 }, VALOR('Valor', T.vermelho)],
    corpo: despesas.map(l => [juntar(l.categoriaNome, l.descricao), dataBR(l.dataStr), fmtBRL(l.valor)]),
  });
}
const notaRes = (v, quando) => `Resultado do ${quando}: ${v > 0 ? '+ ' : ''}${fmtBRL(v)}`;

// ---------------------------------------------------------------------------
// Relatórios — todos recebem { igreja, titulo, periodo, ... }
// ---------------------------------------------------------------------------

// + { receitas, despesas, saldoAnterior, contas:[[nome, valor]] }
export function pdfMensal(JsPDF, d){
  const R = novoRelatorio(JsPDF, d);
  const entrou = soma(d.receitas, 'valor'), saiu = soma(d.despesas, 'valor'), saldo = d.saldoAnterior + entrou - saiu;
  R.quadro({
    rotulo: 'Saldo para o próximo mês', valor: fmtBRL(saldo), nota: entrou || saiu ? notaRes(entrou - saiu, 'mês') : 'Nada registrado no mês.',
    conta: [['Saldo anterior', fmtBRL(d.saldoAnterior)], ['Entradas do mês', mais(entrou)], ['Saídas do mês', menos(saiu)], ['Saldo final', fmtBRL(saldo)]],
  });
  R.porCategoria(d.receitas, d.despesas);
  secaoEntradas(R, d.receitas);
  secaoSaidas(R, 'Saídas', d.despesas, 'Nenhuma saída registrada neste mês.');
  const contas = d.contas || [];
  if(contas.length){
    const total = soma(contas.map(c => ({ v: c[1] })), 'v'), difere = Math.abs(total - saldo) >= 0.005;
    R.garantir(16 + (contas.length + 1) * ALT_LINHA + (difere ? 10 : 0));
    R.secao('Saldo das contas no fim do mês', { total: fmtBRL(total), reserva: 0 });
    R.tabela({ colunas: [{ t: 'Conta' }, VALOR('Saldo real', null, 40)], corpo: contas.map(([n, v]) => [n, fmtBRL(v)]), espaco: difere ? 2 : 7 });
    if(difere) R.nota('Este total considera a data em que o valor entrou ou saiu da conta. O saldo para o próximo mês considera o mês de competência de cada registro; por isso os dois podem ser diferentes.');
  }
  R.assinaturas();
  return R.finalizar();
}

// + { receitasBase, despCaeb, c:{...calcularCaeb} }
export function pdfCaeb(JsPDF, d){
  const R = novoRelatorio(JsPDF, d), c = d.c;
  R.quadro({
    rotulo: c.liquido >= 0 ? 'A CAEB repassa à igreja' : 'A igreja repassa à CAEB', valor: fmtBRL(Math.abs(c.liquido)),
    nota: 'Apuração completa no fim do relatório.',
    conta: [['Receitas computáveis', fmtBRL(c.totalReceitas)], ['Despesas computáveis', menos(c.totalDespesas)], ['Resultado do mês', fmtBRL(c.resultado)]],
  });
  R.porCategoria(d.receitasBase, d.despCaeb);
  secaoEntradas(R, d.receitasBase);
  secaoSaidas(R, 'Despesas computáveis da CAEB', d.despCaeb, 'Nenhuma despesa da CAEB neste mês.');
  const linhas = [
    ['Receitas computáveis (sem o repasse da CAEB)', fmtBRL(c.totalReceitas)],
    ['Despesas computáveis', menos(c.totalDespesas)],
    ['Resultado do mês', fmtBRL(c.resultado)],
    ['Saldo anterior da CAEB', fmtBRL(c.saldoAnterior)],
    c.saldoAcumulado < 0 ? ['Valor a ser coberto pela CAEB', fmtBRL(c.aCobrir)] : ['Saldo acumulado (sem necessidade de cobertura)', fmtBRL(c.excedente)],
    ['Contribuição da igreja à CAEB', fmtBRL(c.totalContribuicao)],
    [c.liquido >= 0 ? 'Valor líquido que a CAEB repassa à igreja' : 'Valor líquido que a igreja repassa à CAEB', fmtBRL(Math.abs(c.liquido))],
  ];
  // A conta e as assinaturas ficam sempre na mesma folha.
  R.garantir(9 + 8 * 7 + 26);
  R.secao('Apuração da CAEB', { reserva: 0 });
  R.tabela({ colunas: [{ t: '' }, VALOR('', null, 40)], corpo: linhas, semTitulos: true, destaque: [linhas.length - 1], pad: 1.5, fonte: 9 });
  R.assinaturas();
  return R.finalizar();
}

// + { meses:[{ nome, saldoAnterior, receitas, despesas }] }
export function pdfAnual(JsPDF, d){
  const R = novoRelatorio(JsPDF, d), meses = d.meses;
  const entrou = soma(meses, 'receitas'), saiu = soma(meses, 'despesas'), inicio = meses[0].saldoAnterior, saldo = inicio + entrou - saiu;
  // Meses que ainda não têm registro não entram na média nem aparecem como zero.
  let ult = -1; meses.forEach((m, i) => { if(m.receitas || m.despesas) ult = i; });
  const n = ult + 1, res = entrou - saiu;
  R.quadro({
    rotulo: n && n < 12 ? `Saldo no fim de ${meses[ult].nome.toLowerCase()}` : 'Saldo no fim do ano', valor: fmtBRL(saldo),
    nota: !n ? 'Nada registrado no ano.' : notaRes(res, 'ano'),
    conta: [['Saldo anterior', fmtBRL(inicio)], ['Entradas do ano', mais(entrou)], ['Saídas do ano', menos(saiu)], ['Saldo final', fmtBRL(saldo)]],
  });
  R.graficoMensal(meses);
  const corpo = meses.map((m, i) => (i > ult ? [m.nome, '', '', '', ''] : [m.nome, fmtBRL(m.saldoAnterior), fmtBRL(m.receitas), fmtBRL(m.despesas), fmtBRL(m.receitas - m.despesas), fmtBRL(m.saldoAnterior + m.receitas - m.despesas)]));
  corpo.push(['Total', '', fmtBRL(entrou), fmtBRL(saiu), fmtBRL(res), fmtBRL(saldo)]);
  if(n) corpo.push(['Média por mês', '', fmtBRL(entrou / n), fmtBRL(saiu / n), fmtBRL(res / n), '']);
  R.tabela({
    colunas: [{ t: 'Mês' }, VALOR('Saldo anterior', null, 31), VALOR('Entradas', T.verde, 31), VALOR('Saídas', T.vermelho, 31),
      VALOR('Resultado', (i) => (i < 12 && meses[i].receitas < meses[i].despesas ? T.vermelho : null), 31), VALOR('Saldo final', null, 31)],
    corpo, destaque: [12], apagadas: meses.map((m, i) => i).filter(i => i > ult), pad: 1.5, fonte: 9,
  });
  R.assinaturas();
  return R.finalizar();
}

// + { periodoTexto, lancs:[{ dataStr, categoriaNome, valor }] }; periodo = nome do fiel
export function pdfFiel(JsPDF, d){
  const R = novoRelatorio(JsPDF, d), total = soma(d.lancs, 'valor'), n = d.lancs.length;
  const linha = l => [dataBR(l.dataStr), l.categoriaNome || '', fmtBRL(l.valor)];
  R.quadro({
    rotulo: 'Total das contribuições', valor: fmtBRL(total), nota: d.periodoTexto, semTotal: true,
    conta: [['Contribuições', String(n)], ...(n ? [['Primeira do período', dataBR(d.lancs[0].dataStr)], ['Última do período', dataBR(d.lancs[n - 1].dataStr)]] : [])],
  });
  R.porTipo('Contribuições por categoria', d.lancs);
  R.secao('Contribuições', { qtd: n ? quantos(n, 'registro', 'registros') : '', total: fmtBRL(total), tom: 'entrou' });
  if(!n) R.nota('Nenhuma contribuição registrada.');
  else if(n > 24) R.duasColunas({ corpo: d.lancs.map(linha), colunas: [{ t: 'Data', w: 21 }, { t: 'Tipo', w: 42, caber: true }, VALOR('Valor', T.verde, 24)] });
  else R.tabela({ colunas: [{ t: 'Data', w: 30 }, { t: 'Tipo' }, VALOR('Valor', T.verde)], corpo: d.lancs.map(linha) });
  R.assinaturas();
  return R.finalizar();
}

// + { ex:{ anterior, entradas, saidas, final, linhas:[{ dataStr, historico, contaEntrada, contaSaida, saldo }] } }
export function pdfExtrato(JsPDF, d){
  const R = novoRelatorio(JsPDF, d), ex = d.ex;
  R.quadro({
    rotulo: 'Saldo da conta no fim do mês', valor: fmtBRL(ex.final), nota: d.conta,
    conta: [['Saldo anterior', fmtBRL(ex.anterior)], ['Entradas', mais(ex.entradas)], ['Saídas', menos(ex.saidas)], ['Saldo final', fmtBRL(ex.final)]],
  });
  const corpo = [
    ['', 'Saldo anterior', '', '', fmtBRL(ex.anterior)],
    ...ex.linhas.map(l => [dataBR(l.dataStr), l.historico, l.contaEntrada ? fmtBRL(l.contaEntrada) : '', l.contaSaida ? fmtBRL(l.contaSaida) : '', fmtBRL(l.saldo)]),
    ['', 'Saldo final', fmtBRL(ex.entradas), fmtBRL(ex.saidas), fmtBRL(ex.final)],
  ];
  R.secao('Movimento da conta', { qtd: quantos(ex.linhas.length, 'registro', 'registros') });
  R.tabela({
    colunas: [{ t: 'Data', w: 20 }, { t: 'Histórico' }, VALOR('Entradas', T.verde), VALOR('Saídas', T.vermelho), VALOR('Saldo', null, 28)],
    corpo, destaque: [0, corpo.length - 1],
  });
  R.assinaturas();
  return R.finalizar();
}

// + { campanha:{ nome, meta }, entradas:[{ fielNome, categoria, data, valor }], saidas:[{ categoria, descricao, data, valor }] }
export function pdfCampanha(JsPDF, d){
  const R = novoRelatorio(JsPDF, d);
  const entrou = soma(d.entradas, 'valor'), saiu = soma(d.saidas, 'valor'), meta = d.campanha.meta || 0;
  R.quadro({
    rotulo: 'Saldo da campanha', valor: fmtBRL(entrou - saiu),
    nota: meta ? `Arrecadado: ${pct(entrou, meta)} da meta` : '',
    conta: [['Entradas', mais(entrou)], ['Saídas', menos(saiu)], ['Saldo final', fmtBRL(entrou - saiu)]],
  });
  if(meta) R.meta(entrou, meta);
  R.secao('Entradas', { qtd: d.entradas.length ? quantos(d.entradas.length, 'registro', 'registros') : '', total: fmtBRL(entrou), tom: 'entrou' });
  if(!d.entradas.length) R.nota('Nenhuma entrada registrada.');
  else R.tabela({
    colunas: [{ t: 'Nome' }, { t: 'Tipo', w: 50 }, { t: 'Data', w: 20 }, VALOR('Valor', T.verde)],
    corpo: d.entradas.map(l => [l.fielNome || 'Sem nome', l.categoria || '', dataBR(l.data), fmtBRL(l.valor)]),
  });
  R.secao('Saídas', { qtd: d.saidas.length ? quantos(d.saidas.length, 'registro', 'registros') : '', total: fmtBRL(saiu), tom: 'saiu' });
  if(!d.saidas.length) R.nota('Nenhuma saída registrada.');
  else R.tabela({
    colunas: [{ t: 'Descrição' }, { t: 'Data', w: 20 }, VALOR('Valor', T.vermelho)],
    corpo: d.saidas.map(l => [juntar(l.categoria, l.descricao), dataBR(l.data), fmtBRL(l.valor)]),
  });
  R.assinaturas();
  return R.finalizar();
}
