// "Modo simples" do SOFT+ Financeiro de Igrejas.
//
// É só outra forma de ver o MESMO sistema: usa os mesmos lançamentos, fiéis,
// contas, competências e PDFs do app.js, recebidos por `iniciarModoSimples`
// (mesmo jeito do agendas.js). Nada aqui tem regra de cálculo própria.
//
// O que é da pessoa fica em perfis/{uid} (cada um só lê e grava o seu):
//   modoVisual     'simples' | 'completo' (sem o campo = completo)
//   letrasMaiores  true | false
//   tutorialModo   { vezes, fim }  → aviso das primeiras entradas
//   simplesMeses   { "igreja|AAAA-MM": { dispensas:[categoriaId], banco:{conta:centavos}, pulados:[etapa], relatorio } }
import {
  collection, doc, writeBatch, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore.js";

const VEZES_TUTORIAL = 3;
const DIA_DE_FECHAR = 20;   // a partir deste dia o Início lembra de fechar o mês atual

const I = {
  casa:'<path d="M3 11 12 4l9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
  lista:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  gente:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-1-5-3-6"/>',
  mais:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  entra:'<path d="M12 4v14M6 12l6 6 6-6"/>', sai:'<path d="M12 20V6M6 12l6-6 6 6"/>',
  culto:'<path d="M12 2v6M9.500 4.500h5M4 21V13l8-5 8 5v8zM10 21v-5h4v5"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>', volta:'<path d="m14 6-6 6 6 6"/>', vai:'<path d="m9 6 6 6-6 6"/>',
  mao:'<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11z"/>',
  luz:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', agua:'<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
  net:'<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9 17a4 4 0 0 1 6 0"/>',
  chave:'<path d="M14 6a4 4 0 0 0 5 5L9 21l-4-4L15 7"/>',
  caixa:'<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  pessoa:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
  trava:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  papel:'<path d="M6 2h9l4 4v16H6zM9 12h7M9 16h7"/>',
};
const ic = (k)=> `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
// Ícone pelo nome do tipo cadastrado (cada igreja cadastra os seus).
const ICONES = [[/dizimo|avulsa|doac/,'mao'],[/oferta|culto/,'culto'],[/energia|luz|consumo/,'luz'],[/agua/,'agua'],[/internet|telefone/,'net'],
  [/pastor|prebenda|salario/,'pessoa'],[/manuten|reforma|obra/,'chave'],[/material|limpeza|compra/,'caixa']];
const NAV = [['inicio','Início','casa'],['registros','Registros','lista'],['fechar','Fechar o mês','check'],['pessoas','Pessoas','gente'],['mais','Mais','mais']];
// Telas do menu completo que o Modo simples já substitui, e nomes mais fáceis para as outras.
const SUBSTITUIDAS = ['painel','lancamentos','competencias','fieis'];
const NOMES_FACEIS = { relatorios:'Relatórios e resumo do ano', cadastros:'Tipos de entrada e saída', financeiro:'Bancos e extrato' };

let C = null;            // contexto recebido do app.js
let ir_, entrouNaSessao = false;
const S = { v:'inicio', ini:null, mes:null, fechar:null, filtro:'tudo', busca:'', meses:{}, bancoDigitado:{} };
let w = null;            // janela aberta (passo a passo)
let desfazer = null, ocupado = false, tToast = null, tBusca = null, passoT = 0, vez = 0;

// ---------- utilitários ----------
const $ = (id)=> document.getElementById(id);
const e = (s)=> String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const R = (v)=> { const n = Math.round((v||0)*100)/100; return (n < 0 ? '- ' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits:2, maximumFractionDigits:2 }); };
const cent = (s)=> +String(s).replace(/\D/g,'').slice(0,11) || 0;   // digitação em centavos: 1234 vira 12,34
const centS = (s)=> cent(s) * (/^\s*-/.test(s) ? -1 : 1);            // conta no vermelho: aceita o sinal
const masc = (c)=> c ? (c/100).toLocaleString('pt-BR', { minimumFractionDigits:2 }) : '';
const cts = (v)=> Math.round((v||0)*100);
const soma = (l)=> cts(l.reduce((t,x)=> t + (x.valor||0), 0)) / 100;
const totais = (l)=> { const entrou = soma(l.filter(x=>x.tipo==='receita')), saiu = soma(l.filter(x=>x.tipo==='despesa')); return { entrou, saiu, saldo: entrou - saiu }; };
const hojeISO = ()=> C.dataLocalISO(new Date());
const somaDias = (iso, n)=> { const [a,m,d] = iso.split('-').map(Number); return C.dataLocalISO(new Date(a, m-1, d+n)); };
const partes = (k)=> { const [ano, mes] = k.split('-').map(Number); return { ano, mes }; };
const chave = (iso)=> iso.slice(0,7);
const outroMes = (k, n)=> { const { ano, mes } = partes(k); return C.dataLocalISO(new Date(ano, mes-1+n, 1)).slice(0,7); };
const nomeMes = (k)=> C.MESES[partes(k).mes-1].toLowerCase();
const nomeMesAno = (k)=> `${nomeMes(k)} de ${partes(k).ano}`;
const maiusc = (t)=> t[0].toUpperCase() + t.slice(1);
const fechado = (k)=> C.isCompetenciaBloqueada(partes(k).mes, partes(k).ano);
const dia = (iso)=> iso === hojeISO() ? 'Hoje' : iso === somaDias(hojeISO(),-1) ? 'Ontem'
  : `${+iso.slice(8)} de ${nomeMes(chave(iso))}${iso.slice(0,4) === hojeISO().slice(0,4) ? '' : ' de '+iso.slice(0,4)}`;
const iniciais = (n)=> e((n||'').split(/\s+/).filter(x=>x.length>2).slice(0,2).map(x=>x[0].toUpperCase()).join('') || '?');
const icone = (nome, tipo)=> (ICONES.find(([r])=> r.test(C.normalizarTexto(nome))) || [,tipo === 'receita' ? 'mao' : 'caixa'])[1];
const podeLancar = ()=> C.podeEditarAba('lancamentos');
// Os três botões de registrar, iguais no Início e em Entradas e saídas.
const botoesRegistrar = ()=> `<div class="acoes"><button type="button" class="acao e" data-a="novo" data-k="receita">${ic('entra')}<span>Registrar receita</span></button><button type="button" class="acao s" data-a="novo" data-k="despesa">${ic('sai')}<span>Registrar despesa</span></button><button type="button" class="acao c" data-a="culto">${ic('culto')}<span>Registrar um culto<small>Ofertas e dízimos de uma vez</small></span></button></div>`;
const categorias = (tipo)=> tipo === 'receita' ? C.state.categoriasReceita : C.state.categoriasDespesa;
const conta = (id)=> C.state.contas.find(c=>c.id===id);
const contasTipo = (t)=> C.ordenarPorNome(C.state.contas.filter(c => (c.tipo === 'caixa') === (t === 'caixa')));
// Com uma conta só de cada tipo, a pessoa não precisa saber o nome dela.
const nomeConta = (c)=> !c ? '' : contasTipo(c.tipo).length > 1 ? c.nome : c.tipo === 'caixa' ? 'Dinheiro' : 'Pix ou banco';
const contaPadrao = (tipo)=> (contasTipo(tipo).find(c=>c.principal) || contasTipo(tipo)[0] || C.state.contas.find(c=>c.principal) || C.state.contas[0])?.id || null;
const chips = (a, l, v)=> `<div class="filtros">${l.map(([k,n])=>`<button type="button" class="chip" data-a="${a}" data-k="${e(k)}" aria-pressed="${v===k}">${e(n)}</button>`).join('')}</div>`;
// Escolha do mês, igual em todas as telas: setas para o mês ao lado e lista para ir direto.
// "ate" é o último mês permitido (sem ele, dá para avançar à vontade).
function seletorMes(a, k, ate){
  const atual = chave(hojeISO()), fim = k > atual ? k : atual, l = [];
  for(let m = fim; m >= outroMes(atual, -24) || m >= k; m = outroMes(m, -1)) l.push(m);
  return `<div class="mes"><button type="button" class="redondo" data-a="${a}" data-k="${outroMes(k,-1)}" aria-label="Mês anterior">${ic('volta')}</button><select data-mes="${a}" aria-label="Escolher o mês">${l.map(m=>`<option value="${m}" ${m===k?'selected':''}>${maiusc(nomeMesAno(m))}</option>`).join('')}</select><button type="button" class="redondo" data-a="${a}" data-k="${outroMes(k,1)}" aria-label="Próximo mês" ${ate && k >= ate ? 'disabled' : ''}>${ic('vai')}</button></div>`;
}
const chipsConta = (v)=> C.state.contas.length > 1 ? `<div class="g"><b>Como foi?</b>${chips('conta', [...contasTipo('banco'),...contasTipo('caixa')].map(c=>[c.id,nomeConta(c)]), v)}</div>` : '';

// Preferências da pessoa (perfis/{uid}). A tela muda na hora; se a gravação
// falhar (sem internet), vale só até fechar o app.
function guardar(campos){
  Object.assign(C.state.perfil, campos);
  updateDoc(doc(C.db, 'perfis', C.state.user.uid), campos).catch(er => console.warn('Preferência não salva:', er.message));
}
const doMes = (k)=> (C.state.perfil.simplesMeses || {})[`${C.state.igrejaAtualId}|${k}`] || {};
// Etapas do fechamento puladas pela pessoa ("pulou" é da versão 33 para trás: só o banco).
const etapasPuladas = (k)=> doMes(k).pulados || (doMes(k).pulou ? ['banco'] : []);
function guardarMes(k, campos){
  const limite = outroMes(chave(hojeISO()), -3), novo = {};
  for(const [c, v] of Object.entries(C.state.perfil.simplesMeses || {})) if(c.split('|')[1] >= limite) novo[c] = v;
  novo[`${C.state.igrejaAtualId}|${k}`] = { ...doMes(k), ...campos };
  guardar({ simplesMeses: novo });
}

// ---------- dados (sempre pelas funções do app.js) ----------
const lancs = (k)=> S.meses[k] ||= C.buscarLancamentos(partes(k).mes, partes(k).ano).catch(er => { delete S.meses[k]; throw er; });
const recentes = (l)=> [...l].sort((a,b)=> (b.dataStr||'').localeCompare(a.dataStr||'') || (b.criadoEm?.seconds||0) - (a.criadoEm?.seconds||0));

// Contas de todo mês: tipos de despesa lançados nos dois meses anteriores (ou só
// no anterior, se a igreja está começando) e ainda não lançados neste.
async function contasQueFaltam(k){
  const [este, ant, ant2] = await Promise.all([lancs(k), lancs(outroMes(k,-1)), lancs(outroMes(k,-2))]);
  const desp = (l)=> l.filter(x=>x.tipo==='despesa');
  const em2 = new Set(desp(ant2).map(x=>x.categoriaId)), ja = new Set(desp(este).map(x=>x.categoriaId)), disp = doMes(k).dispensas || [];
  const vistos = new Map();
  recentes(desp(ant)).forEach(x => { if(!vistos.has(x.categoriaId)) vistos.set(x.categoriaId, x); });
  return [...vistos.values()].filter(x => (!em2.size || em2.has(x.categoriaId)) && !ja.has(x.categoriaId) && !disp.includes(x.categoriaId)
    && C.state.categoriasDespesa.some(c => c.id === x.categoriaId && !['contribuicao','ajuda'].includes(c.caebPapel)));
}

// Quanto a igreja tem hoje ou tinha no fim de um mês que já passou. Com contas
// cadastradas é o dinheiro de verdade (mesma soma do extrato); sem contas, é o "Saldo
// atual" do Painel. Mês anterior ao saldo inicial das contas: só dá para dizer o que
// entrou e saiu, então "antes" volta nulo e "agora" é a diferença do mês.
async function saldoDoMes(k){
  const { mes, ano } = partes(k), ini = k+'-01', fim = k === chave(hojeISO()) ? somaDias(hojeISO(), 1) : outroMes(k,1)+'-01';
  const todas = C.state.contas.filter(c=>c.dataSaldo), contas = todas.filter(c=>c.dataSaldo < fim);
  if(contas.length){
    const l = await Promise.all(contas.map(async c => {
      const de = c.dataSaldo > ini ? c.dataSaldo : ini;
      const [antes, m] = await Promise.all([C.saldoDaContaAntesDe(c, de), C.somaConta(c, de, fim)]);
      return { c, antes, ...m, agora: antes + m.entradas - m.saidas };
    }));
    const t = (campo)=> l.reduce((s,x)=> s + x[campo], 0);
    return { antes:t('antes'), entrou:t('entradas'), saiu:t('saidas'), agora:t('agora'), contas:l };
  }
  if(todas.length){ const t = totais(await lancs(k)); return { antes:null, ...t, agora:t.saldo, contas:[] }; }
  const caeb = !!C.state.igrejaDados?.caebeira, fora = caeb ? C.tiposForaDoGeral() : new Set();
  const [antes, todos] = await Promise.all([caeb ? C.saldoAnteriorGeral(mes, ano) : C.saldoAnteriorA(mes, ano), lancs(k)]);
  const l = todos.filter(x => !fora.has(x.categoriaId));
  const t = totais(l);
  return { antes, ...t, agora: antes + t.saldo, contas:[] };
}

// Grava tudo de uma vez (ou nada) e guarda como voltar atrás.
async function gravar({ criar = [], mudar = [], apagar = [] }){
  const col = (n)=> collection(C.db, 'igrejas', C.state.igrejaAtualId, n), b = writeBatch(C.db), volta = [];
  criar.forEach(x => { const ref = x.ref || doc(col(x.col || 'lancamentos')); b.set(ref, { ...x.dados, criadoEm: serverTimestamp() }); volta.push(v => v.delete(ref)); });
  mudar.forEach(({ antes, dados }) => {
    const ref = doc(col('lancamentos'), antes.id); b.update(ref, dados);
    volta.push(v => v.update(ref, Object.fromEntries(Object.keys(dados).map(c => [c, antes[c] ?? null]))));
  });
  apagar.forEach(({ id, ...dados }) => { const ref = doc(col('lancamentos'), id); b.delete(ref); volta.push(v => v.set(ref, dados)); });
  await b.commit();
  S.meses = {};
  const igreja = C.state.igrejaAtualId;
  desfazer = async ()=>{
    if(igreja !== C.state.igrejaAtualId) return;
    const v = writeBatch(C.db); volta.forEach(f => f(v)); await v.commit(); S.meses = {};
  };
}
// Um toque por vez: evita gravar em dobro e mostra o erro dentro da janela.
async function fazendo(f){
  if(ocupado) return;
  ocupado = true; document.querySelectorAll('.sm .pri').forEach(b => b.disabled = true); erro('');
  try{ await C.comCarregando(f()); }
  catch(er){ console.error(er); erro('Não deu para salvar. Confira a internet e tente de novo.' + (er.code === 'permission-denied' ? ' Se continuar, fale com o administrador: pode faltar permissão ou o mês foi fechado.' : '')); }
  finally{ ocupado = false; document.querySelectorAll('.sm .pri').forEach(b => b.disabled = false); if(w?.n === 'novo' && w.p === 2 && $('smVal')) $('smCont').disabled = !w.v; }
}
function erro(t){ const el = $('smErro'); if(el && $('smDlg').open){ el.textContent = t; el.hidden = !t; if(t) el.scrollIntoView({ block:'nearest' }); } else if(t) avisar(t); }
function avisar(t, comDesfazer){
  const b = $('smToast');
  b.innerHTML = `<span>${e(t)}</span>${comDesfazer ? '<button type="button" data-a="desfaz">Desfazer</button>' : '<span></span>'}`;
  b.hidden = false; clearTimeout(tToast); tToast = setTimeout(()=> b.hidden = true, 7000);
}

// ---------- telas ----------
const linha = (l)=> `<button type="button" class="lin" data-a="item" data-i="${l.id}" data-k="${l.competenciaKey || C.competenciaKey(l.ano,l.mes)}">
  <span class="bola ${l.tipo==='receita'?'e':'s'}">${ic(l.tipo==='receita'?'entra':'sai')}</span>
  <span class="t"><b>${e(l.categoriaNome)}</b><small>${e([l.membroNome, nomeConta(conta(l.contaId)), l.descricao,
    l.dataStr && chave(l.dataStr) !== C.competenciaKey(l.ano,l.mes) ? 'conta em '+nomeMes(C.competenciaKey(l.ano,l.mes)) : ''].filter(Boolean).join(', '))}</small></span>
  <span class="n ${l.tipo==='receita'?'in':'out'}">${l.tipo==='receita'?'+':'-'} ${R(l.valor)}</span></button>`;
const tarefa = (a, dados, i, t, s)=> `<button type="button" class="lin" data-a="${a}" ${dados}><span class="bola w">${ic(i)}</span><span class="t"><b>${t}</b><small>${s}</small></span>${ic('vai')}</button>`;
const semAcesso = (t)=> `<div class="topo"><div><h1>${e(C.igrejaAtual()?.nome||'')}</h1></div></div><p>${t} Fale com um administrador da igreja.</p>`;

const V = {
  async inicio(){
    if(!C.temAcesso('lancamentos')) return semAcesso('Você não tem acesso às entradas e saídas.');
    const atual = chave(hojeISO()), k = S.ini || atual, passado = k < atual, ant = outroMes(k,-1);
    const [s, l, la, f] = await Promise.all([saldoDoMes(k), lancs(k), passado ? [] : lancs(ant), passado ? [] : contasQueFaltam(k)]);
    const fc = fechado(k), tar = [], edita = podeLancar();
    if(edita && passado){
      if(l.length && !fc) tar.push(tarefa('irFechar', `data-k="${k}"`, 'trava', `Fechar ${nomeMes(k)}`, 'O mês já acabou e ainda está aberto'));
    } else if(edita){
      if(la.length && !fechado(ant)) tar.push(tarefa('irFechar', `data-k="${ant}"`, 'trava', `Fechar ${nomeMes(ant)}`, 'O mês já acabou e ainda está aberto'));
      if(!fc){
        const soltos = C.state.contas.length ? l.filter(x => !x.contaId && C.state.contas.some(c=> c.dataSaldo && x.dataStr >= c.dataSaldo)) : [];
        if(soltos.length) tar.push(tarefa('soltos', '', 'caixa', soltos.length === 1 ? '1 registro sem dizer onde está o dinheiro' : `${soltos.length} registros sem dizer onde está o dinheiro`, 'Diga se foi no banco ou em dinheiro para o saldo ficar certo'));
        f.forEach(x => tar.push(tarefa('pagar', `data-i="${x.categoriaId}" data-m="${k}"`, 'sai', `Registrar ${e(x.categoriaNome)}`, `Todo mês. No último foi ${R(x.valor)}`)));
        if(+hojeISO().slice(8) >= DIA_DE_FECHAR) tar.push(tarefa('irFechar', `data-k="${k}"`, 'check', `Conferir e fechar ${nomeMes(k)}`, 'Compara com o banco e gera o relatório'));
      }
    }
    return `<div class="topo"><div><h1>${e(C.igrejaAtual()?.nome||'')}</h1><p>${fc ? 'Este mês está fechado.' : passado ? 'Este mês já passou e ainda está aberto.' : 'Resumo do mês. Escolha outro para ver.'}</p></div></div>
    ${seletorMes('mesIni', k, atual)}
    <section class="saldo"><div><div>${s.antes === null ? `Saldo do mês de ${nomeMes(k)}` : passado ? `A igreja tinha no fim de ${nomeMes(k)}` : 'A igreja tem hoje'}</div><div class="v n">${R(s.agora)}</div>
      <div class="onde">${s.contas.length > 1 ? s.contas.map(x=>`<span>${e(x.c.tipo==='caixa' && contasTipo('caixa').length===1 ? 'Em dinheiro' : contasTipo('banco').length===1 && x.c.tipo!=='caixa' ? 'No banco' : x.c.nome)} <b class="n">${R(x.agora)}</b></span>`).join('') : ''}</div></div>
      <div class="conta">${s.antes === null ? '' : `<div><span>Começou o mês com</span><b class="n">${R(s.antes)}</b></div>`}<div><span>Entrou</span><b class="n">+ ${R(s.entrou)}</b></div><div><span>Saiu</span><b class="n">- ${R(s.saiu)}</b></div></div></section>
    ${passado ? `<button type="button" class="bt" data-a="mesIni" data-k="${atual}" style="margin:14px 0 22px">Voltar para ${nomeMes(atual)}</button>` : edita ? botoesRegistrar() : '<div style="height:26px"></div>'}
    <div class="${edita ? 'duas' : ''}">${edita ? `<section><div class="cab"><h2>${tar.length ? 'Falta fazer' : 'Tudo em dia'}</h2></div>${tar.join('') || `<div class="nota ok">${fc ? maiusc(nomeMes(k))+' está fechado.' : passado ? 'Nada registrado neste mês.' : 'Nenhuma conta esperando registro.'}</div>`}</section>` : ''}
    <section><div class="cab"><h2>Últimos registros</h2><button type="button" class="link" data-a="verMes" data-k="${k}">Ver todos</button></div>${recentes(l).slice(0,5).map(linha).join('') || `<p class="dim">Nada registrado em ${nomeMes(k)}${passado ? '' : ' ainda'}.</p>`}</section></div>`;
  },
  async registros(){
    if(!C.temAcesso('lancamentos')) return semAcesso('Você não tem acesso às entradas e saídas.');
    S.mes ||= chave(hojeISO());
    const l = await lancs(S.mes);
    return `<div class="topo"><div><h1>Entradas e saídas</h1><p>${fechado(S.mes) ? 'Este mês está fechado.' : podeLancar() ? 'Toque em um registro para corrigir ou apagar.' : 'Tudo o que foi registrado no mês.'}</p></div></div>
    ${podeLancar() ? botoesRegistrar() : ''}
    ${seletorMes('mes', S.mes)}
    ${chips('filtro', [['tudo','Tudo'],['receita','Entradas'],['despesa','Saídas']], S.filtro)}
    <input class="campo" id="smBusca" placeholder="Procurar por nome ou tipo" aria-label="Procurar" value="${e(S.busca)}" style="margin-bottom:14px"><div id="smLista">${listaRegistros(l)}</div>`;
  },
  async fechar(){
    if(!C.temAcesso('lancamentos')) return semAcesso('Você não tem acesso às entradas e saídas.');
    const atual = chave(hojeISO()), ant = outroMes(atual,-1);
    S.fechar ||= !fechado(ant) && (await lancs(ant)).length ? ant : atual;
    const k = S.fechar, p = await passosFechar(k), ag = p.findIndex(x=>!x.ok);
    return `<div class="topo"><div><h1>Fechar ${nomeMes(k)}</h1><p>${ag < 0 ? 'Tudo pronto.' : `Etapa ${ag+1} de ${p.length}. O sistema leva você até o fim.`}</p></div></div>
    ${seletorMes('mesFechar', k, atual)}
    ${p.map((x,i)=>`<section class="passo ${x.pulado ? '' : x.ok ? 'ok' : i === ag ? 'ag' : ''}"><div class="num">${x.ok && !x.pulado ? ic('check') : i+1}</div><div><h2>${x.t}</h2>${x.ok || i === ag ? `<div class="corpo">${x.c}</div>` : ''}</div></section>`).join('')}`;
  },
  async pessoas(){
    if(!C.temAcesso('fieis')) return semAcesso('Você não tem acesso à lista de pessoas.');
    if(!C.state.fieisPagina.length) await C.buscarFieisPagina(true);
    return `<div class="topo"><div><h1>Pessoas</h1><p>Toque em um nome para ver as contribuições.</p></div>${C.podeEditarAba('fieis') ? '<button type="button" class="bt pri" data-a="novaPessoa">Cadastrar pessoa</button>' : ''}</div>
    <input class="campo" id="smBuscaP" placeholder="Procurar pelo começo do nome" aria-label="Procurar pessoa" value="${e(C.state.fieisBuscaAtual)}" style="margin-bottom:12px"><div id="smPessoas">${listaPessoas()}</div>`;
  },
  mais(){
    const p = C.state.perfil, outras = [...document.querySelectorAll('#sidebar .nav-btn[data-view]')].filter(b => b.style.display !== 'none' && !SUBSTITUIDAS.includes(b.dataset.view));
    const ig = C.ordenarPorNome(C.state.igrejas);
    return `<div class="topo"><div><h1>Mais</h1><p>O que se usa de vez em quando fica aqui.</p></div></div><div class="duas"><section>
      <div class="cab"><h2>Do seu jeito</h2></div>
      <button type="button" class="lin" data-a="modo"><span class="t"><b>Modo de visualização</b><small>Em uso: Modo simples. Toque para trocar pelo completo.</small></span>${ic('vai')}</button>
      <label class="lin" for="smGrande"><span class="t"><b>Letras maiores</b><small>Para quem tem dificuldade de ler</small></span><input type="checkbox" role="switch" class="sw" id="smGrande" ${p.letrasMaiores ? 'checked' : ''}></label>
      ${C.temAcesso('lancamentos') ? `<div class="cab" style="margin-top:22px"><h2>Relatório</h2></div><button type="button" class="lin" data-a="rel"><span class="bola">${ic('papel')}</span><span class="t"><b>Relatório do mês</b><small>Prestação de contas em PDF, com assinaturas</small></span>${ic('vai')}</button>` : ''}
      <div class="cab" style="margin-top:22px"><h2>Sua conta</h2></div>
      ${ig.length > 1 ? `<div class="g" style="padding:8px 0 14px"><label for="smIgreja">Igreja aberta</label><select class="campo" id="smIgreja">${ig.map(i=>`<option value="${i.id}" ${i.id===C.state.igrejaAtualId?'selected':''}>${e(i.nome)}</option>`).join('')}</select></div>` : ''}
      ${$('btnInstalarSidebar').style.display !== 'none' ? '<button type="button" class="lin" data-a="instalar"><span class="t"><b>Instalar no celular ou computador</b></span></button>' : ''}
      <button type="button" class="lin" data-a="sair"><span class="t"><b>Sair</b><small>${e(p.nome)}</small></span></button>
      <p class="dim" style="padding-top:14px">${versao()}</p>
    </section><section><div class="cab"><h2>Outras telas</h2></div>${outras.map(b=>`<button type="button" class="lin" data-a="tela" data-k="${b.dataset.view}"><span class="bola">${b.querySelector('svg').outerHTML}</span><span class="t"><b>${e(NOMES_FACEIS[b.dataset.view] || b.textContent.trim())}</b></span>${ic('vai')}</button>`).join('')}</section></div>`;
  },
};
const versao = ()=> e(document.querySelector('.versao-app').textContent);
function listaRegistros(l){
  const q = C.normalizarTexto(S.busca);
  const x = recentes(l).filter(m => (S.filtro==='tudo' || m.tipo===S.filtro) && C.normalizarTexto([m.categoriaNome, m.membroNome, m.descricao].join(' ')).includes(q));
  // O quadro é sempre do mês inteiro; com filtro ou busca, a soma do que aparece vem embaixo.
  const t = totais(l), b = totais(x), valor = (n, v, c)=> `<span>${n} <b class="n ${c}">${R(v)}</b></span>`;
  let u = '';
  return `<div class="res">${valor('Entrou', t.entrou, 'in')}${valor('Saiu', t.saiu, 'out')}${valor('Saldo do mês', t.saldo, t.saldo < 0 ? 'out' : 'in')}</div>`
    + (x.length && x.length < l.length ? `<p class="dim">Nesta lista: ${[b.entrou && 'entrou '+R(b.entrou), b.saiu && 'saiu '+R(b.saiu)].filter(Boolean).join(' e ')}.</p>` : '')
    + (x.map(m => { const h = m.dataStr !== u ? `<div class="dia">${dia(m.dataStr)}</div>` : ''; u = m.dataStr; return h + linha(m); }).join('') || `<p class="dim" style="padding:24px 0">${l.length ? 'Nada encontrado. Tente outro nome.' : 'Nada registrado neste mês.'}</p>`);
}
function listaPessoas(){
  const nome = (l, id)=> l.find(x=>x.id===id)?.nome;
  return C.state.fieisPagina.map(f => `<button type="button" class="lin" data-a="pessoa" data-i="${f.id}"><span class="bola">${iniciais(f.nome)}</span><span class="t"><b>${e(f.nome)}</b><small>${e([nome(C.state.cargos,f.cargoId), nome(C.state.grupos,f.grupoId), f.telefone].filter(Boolean).join(', '))}</small></span>${ic('vai')}</button>`).join('')
    + (C.state.fieisTemMais ? '<button type="button" class="link" data-a="maisPessoas">Mostrar mais</button>' : '') || '<p class="dim">Ninguém com esse nome.</p>';
}

// Passos para fechar um mês. Cada passo sabe dizer se já está pronto olhando os
// próprios registros, então dá para parar no meio e continuar depois.
async function passosFechar(k){
  const { mes, ano } = partes(k), fc = fechado(k), atual = k === chave(hojeISO()), d = doMes(k), edita = podeLancar(), p = [];
  const [f, l] = await Promise.all([contasQueFaltam(k), lancs(k)]);
  p.push({ id:'contas', t:'Contas do mês', ok: fc || !f.length || !edita, c: f.length && !fc && edita
    ? `<p>${f.length === 1 ? 'Ainda falta 1 conta' : `Ainda faltam ${f.length} contas`} que a igreja costuma pagar todo mês.</p>${f.map(x=>`<div class="par"><button type="button" class="bt" data-a="pagar" data-i="${x.categoriaId}" data-m="${k}">Registrar ${e(x.categoriaNome)}</button><button type="button" class="link" data-a="dispensa" data-i="${x.categoriaId}">Não teve neste mês</button></div>`).join('')}`
    : `<p class="dim">${fc && f.length ? 'Mês já fechado.' : 'As contas de todo mês já foram registradas.'}</p>` });
  // CAEB antes do banco: os lançamentos dela mudam o saldo que vai ser conferido.
  const ig = C.state.igrejaDados || {};
  if(ig.caebeira && !(ig.caebDesde && k < ig.caebDesde) && (ig.caebPercentual > 0 || ig.caebAjudaFixa > 0)){
    const c = C.calcularCaeb(l, await C.saldoAnteriorCaeb(mes, ano)), contrib = l.find(x=>x.origem==='caeb-contribuicao');
    const feito = l.some(x=>x.origem==='caeb-contribuicao' || x.origem==='caeb-ajuda'), mudou = contrib && cts(contrib.caebBase) !== cts(c.totalReceitas);
    p.push({ id:'caeb', t:'CAEB', ok: fc || (feito && !mudou) || !edita, c: fc || (feito && !mudou) || !edita
      ? `<p class="dim">${feito ? 'Contribuição e ajuda fixa já calculadas e registradas.' : 'Sem cálculo da CAEB registrado neste mês.'}</p>${c.aCobrir > 0 && !fc && edita ? `<p>A CAEB cobre <b class="n">${R(c.aCobrir)}</b> deste mês. Quando o dinheiro chegar, registre aqui.</p><button type="button" class="link" data-a="repasse">O repasse da CAEB chegou</button>` : ''}`
      : `<p>${mudou ? 'Entrou dinheiro depois do último cálculo. Calcule de novo para ficar certo.' : `O sistema calcula ${[ig.caebPercentual > 0 ? `a contribuição (${String(ig.caebPercentual).replace('.',',')}% das entradas)` : '', ig.caebAjudaFixa > 0 ? `a ajuda fixa de ${R(ig.caebAjudaFixa)}` : ''].filter(Boolean).join(' e ')}.`}</p><button type="button" class="bt pri" data-a="caeb">Calcular e registrar</button>` });
  }
  const bancos = contasTipo('banco').filter(c=>c.dataSaldo);
  if(bancos.length){
    const limite = atual ? somaDias(hojeISO(),1) : outroMes(k,1)+'-01';
    const sis = await Promise.all(bancos.map(async c => cts(await C.saldoDaContaAntesDe(c, limite))));
    const bate = bancos.map((c,i)=> d.banco?.[c.id] === sis[i]), ok = fc || bate.every(Boolean);
    p.push({ id:'banco', t:'Conferir com o banco', ok, c: ok ? `<p class="dim">${bate.every(Boolean) ? 'O saldo do sistema é igual ao do banco.' : 'Mês já fechado.'}</p>`
      : bancos.map((c,i)=>{
        if(bate[i]) return `<div class="nota ok"><b>${e(c.nome)}: bateu certinho.</b></div>`;
        const dig = S.bancoDigitado[c.id+k], dif = dig === undefined ? 0 : dig - sis[i];
        return `<label for="smB${i}"><b>${e(c.nome)}</b><br>${atual ? 'Abra o aplicativo do banco. Quanto aparece de saldo?' : `Veja no extrato do banco: qual era o saldo no fim de ${nomeMes(k)}?`}</label>
        <input class="campo" id="smB${i}" data-banco="${c.id}" data-sis="${sis[i]}" inputmode="numeric" placeholder="0,00" style="max-width:240px;font-weight:700;font-size:1.3rem" value="${masc(dig)}">
        ${dif ? `<div class="nota mal"><b>Diferença de ${R(Math.abs(dif)/100)}.</b> ${dif > 0 ? 'O banco tem mais. Pode ter um dízimo no Pix que não foi registrado.' : 'O banco tem menos. Pode ter uma tarifa ou conta que não foi registrada.'}</div>${edita ? `<button type="button" class="bt" data-a="faltou" data-k="${dif > 0 ? 'receita' : 'despesa'}" data-v="${Math.abs(dif)}" data-c="${c.id}" data-m="${k}">Registrar o que faltou</button>` : ''}` : ''}
        <button type="button" class="bt ${dif ? '' : 'pri'}" data-a="comparar" data-i="${i}">Comparar</button>`; }).join('') });
  }
  p.push({ id:'relatorio', t:'Ver o relatório', ok: fc || !!d.relatorio, c:`<p>É a prestação de contas em PDF, com as assinaturas do pastor e do tesoureiro.</p><div class="par"><button type="button" class="bt" data-a="pdf" data-k="mensal">${ic('papel')}Abrir relatório</button>${ig.caebeira ? `<button type="button" class="bt" data-a="pdf" data-k="caeb">${ic('papel')}Relatório da CAEB</button>` : ''}</div>` });
  // Toda etapa pendente pode ser pulada e retomada depois; só o fechamento em si não.
  const pulados = etapasPuladas(k), foram = [];
  p.filter(x => !x.ok).forEach(x => {
    if(!pulados.includes(x.id)){ x.c += `<button type="button" class="link" data-a="pular" data-k="${x.id}">Pular esta etapa</button>`; return; }
    foram.push(x.t); x.ok = x.pulado = true;
    x.c = `<p class="dim">Você pulou esta etapa.</p><button type="button" class="link" data-a="retomar" data-k="${x.id}">Fazer agora</button>`;
  });
  const aviso = foram.length ? `<div class="nota mal">${foram.length === 1 ? 'Etapa pulada' : 'Etapas puladas'}: <b>${foram.join(', ')}</b>.</div>` : '';
  p.push({ t:'Fechar o mês', ok: fc, c: fc ? `<div class="nota ok">${maiusc(nomeMes(k))} está fechado. Ninguém consegue mudar os registros por engano.</div>${C.isAdmin() ? '<button type="button" class="link" data-a="reabrir">Reabrir o mês</button>' : ''}`
    : C.isAdmin() ? `${aviso}<p>Depois de fechado, ninguém muda os registros por engano. O administrador pode reabrir.</p><button type="button" class="bt pri" data-a="fecha">${ic('trava')}Fechar ${nomeMes(k)}</button>`
    : `${aviso}<p>${foram.length ? '' : 'Tudo conferido. '}Agora peça a um administrador da igreja para fechar ${nomeMes(k)}.</p>` });
  return p;
}

// ---------- janelas (uma pergunta por vez) ----------
const topo = (volta, pc)=> `<div class="dt">${volta ? `<button type="button" class="redondo" data-a="volta" aria-label="Voltar">${ic('volta')}</button>` : '<span></span>'}${pc ? `<div class="barra"><i style="width:${pc}%"></i></div>` : ''}<button type="button" class="redondo" data-a="fim" aria-label="Fechar">${ic('x')}</button></div>`;
const erroCaixa = '<div class="nota mal" id="smErro" role="alert" hidden></div>';
const F = {
  novo(){
    const E = w.t === 'receita';
    if(w.p === 1){
      const uso = {}; (w.recentes||[]).forEach(x => uso[x.categoriaId] = (uso[x.categoriaId]||0) + 1);
      const l = C.ordenarPorNome(categorias(w.t)).sort((a,b)=> (uso[b.id]||0) - (uso[a.id]||0));
      return topo(0,25) + `<h1>${E ? 'O que entrou?' : 'O que foi pago?'}</h1>` + (l.length ? `<div class="op">${l.map(c=>`<button type="button" data-a="tipo" data-k="${c.id}">${ic(icone(c.nome,w.t))}<span>${e(c.nome)}</span></button>`).join('')}</div>`
        : `<div class="nota mal">${C.temAcesso('cadastros') ? 'Ainda não há tipos cadastrados. Cadastre em Mais, "Tipos de entrada e saída".' : 'Seu acesso não mostra os tipos de entrada e saída. Peça ao administrador para liberar "Categorias e Grupos".'}</div>`);
    }
    if(w.p === 2) return topo(1,50) + `<label for="smVal"><h1>Quanto?</h1><span class="dim">${e(w.cat.nome)}</span></label><input class="valor" id="smVal" inputmode="numeric" placeholder="0,00" autocomplete="off" value="${masc(w.v)}"><button type="button" class="bt pri" data-a="p3" id="smCont" ${w.v ? '' : 'disabled'}>Continuar</button>`;
    if(w.p === 3) return topo(1,75) + `<label for="smQuem"><h1>De quem é o dízimo?</h1></label><input class="campo" id="smQuem" placeholder="Comece a escrever o nome" autocomplete="off" value="${e(w.bq||'')}"><div id="smQs">${sugestoes(w.qs||[], w.bq, 'quem')}<button type="button" class="lin" data-a="quem"><span class="t"><b>Não quero informar o nome</b></span></button></div>${erroCaixa}`;
    if(w.p === 4){
      const c = conta(w.conta), fc = fechado(w.m), hoje = hojeISO(), ontem = somaDias(hoje,-1), md = chave(w.d);
      return topo(1,95) + `<h1>Está certo?</h1><p class="frase">${E ? 'Entrou' : 'Saiu'} <b class="n ${E?'in':'out'}">${R(w.v/100)}</b> ${E ? 'de' : 'para'} <b>${e(w.cat.nome)}</b>${w.q ? `, de <b>${e(w.q.nome)}</b>` : ''}, <b>${dia(w.d).toLowerCase()}</b>${c ? (c.tipo === 'caixa' ? ', em <b>dinheiro</b>' : `, ${E?'na':'pela'} <b>conta do banco</b>${contasTipo('banco').length > 1 ? ` (${e(c.nome)})` : ''}`) : ''}${w.m !== md ? `, contando em <b>${nomeMes(w.m)}</b>` : ''}.</p>
      ${chipsConta(w.conta)}<div class="g"><b>Quando?</b>${chips('quando', [[hoje,'Hoje'],[ontem,'Ontem'],['x','Outro dia']], w.outro || ![hoje,ontem].includes(w.d) ? 'x' : w.d)}${w.outro || ![hoje,ontem].includes(w.d) ? `<input type="date" class="campo" id="smData" aria-label="Escolher o dia" value="${w.d}" style="margin-top:8px">` : ''}</div>
      ${w.det || w.m !== md ? `<div class="g"><b>Conta em qual mês?</b>${chips('comp', [-1,0,1].map(n=>[outroMes(md,n), maiusc(nomeMes(outroMes(md,n)))]), w.m)}</div><div class="g"><label for="smObs">Observação</label><input class="campo" id="smObs" placeholder="Se quiser, escreva um detalhe" value="${e(w.obs||'')}"></div>` : '<button type="button" class="link" data-a="det">É de outro mês ou quero anotar algo</button>'}
      ${fc ? `<div class="nota mal">${maiusc(nomeMes(w.m))} está fechado. Escolha outro mês ou peça ao administrador para reabrir.</div>` : ''}${erroCaixa}<button type="button" class="bt pri" data-a="salvar" ${fc ? 'disabled' : ''}>Salvar</button>`;
    }
    return topo(0) + `<div class="bola ${E?'e':'s'}" style="width:64px;height:64px">${ic('check')}</div><h1>Pronto, registrado.</h1><p>${E ? 'Entrou' : 'Saiu'} <b class="n">${R(w.v/100)}</b> ${E?'de':'para'} ${e(w.cat.nome)}.</p><button type="button" class="bt pri" data-a="novo" data-k="${w.t}">Registrar outro</button><button type="button" class="bt" data-a="fim">Terminar</button><button type="button" class="link" data-a="desfaz">Desfazer</button>`;
  },
  culto(){
    const hoje = hojeISO(), ontem = somaDias(hoje,-1), dom = somaDias(hoje, -new Date().getDay());
    const dias = [[hoje,'Hoje'],[ontem,'Ontem'],...(dom < ontem ? [[dom,`Domingo, ${+dom.slice(8)}`]] : []),['x','Outro dia']], x = w.outro || !dias.some(d=>d[0]===w.d), fc = fechado(chave(w.d));
    const cx = contasTipo('caixa')[0], bc = contasTipo('banco')[0], dois = cx && bc;
    const of = (id, k, t)=> `<div class="g"><label for="${id}">${t}</label><input class="campo" id="${id}" data-of="${k}" inputmode="numeric" placeholder="0,00" value="${masc(w[k])}"></div>`;
    return topo(0) + `<div><h1>Registrar um culto</h1><p class="dim">Conte uma vez e salve tudo junto.</p></div><div class="g"><b>Qual dia?</b>${chips('quando', dias, x ? 'x' : w.d)}${x ? `<input type="date" class="campo" id="smData" aria-label="Escolher o dia" value="${w.d}" style="margin-top:8px">` : ''}</div>
    ${w.catO ? `<div class="duas" style="gap:12px;align-items:end;grid-template-columns:repeat(${dois?2:1},minmax(0,1fr))">${dois ? of('smDin','din','Ofertas em dinheiro') + of('smPix','pix','Ofertas no Pix') : of('smDin','din','Ofertas')}</div>` : ''}
    ${w.catD ? `<div class="g"><b>Dízimos</b>${w.l.map((d,i)=>`<div class="dz"><input class="campo" data-dz="q" data-i="${i}" id="smDq${i}" autocomplete="off" placeholder="Nome" aria-label="Nome do dizimista ${i+1}" value="${e(d.nome)}"><input class="campo" data-dz="v" data-i="${i}" inputmode="numeric" placeholder="0,00" aria-label="Valor do dízimo ${i+1}" value="${masc(d.v)}"><button type="button" class="tira" data-a="tira" data-i="${i}" aria-label="Tirar linha">${ic('x')}</button><div class="sug" id="smDs${i}"></div></div>`).join('')}${dois ? chips('contaD', [[contaPadrao('caixa'),'Em dinheiro'],[contaPadrao('banco'),'No Pix ou banco']], w.contaD) : ''}<button type="button" class="link" data-a="mais1">Adicionar outro dízimo</button></div>` : ''}
    ${!w.catO && !w.catD ? '<div class="nota mal">Para usar esta tela, cadastre um tipo de entrada com "Dízimo" ou "Oferta" no nome, em Mais, "Tipos de entrada e saída".</div>' : ''}
    ${fc ? `<div class="nota mal">${maiusc(nomeMes(chave(w.d)))} está fechado. Escolha outro dia ou peça ao administrador para reabrir.</div>` : ''}${erroCaixa}
    <div class="total"><span>Total do culto<br><b class="n in" id="smTot" style="font-size:1.3rem">${R(totalCulto()/100)}</b></span><button type="button" class="bt pri" id="smSalvaCulto" data-a="salvaCulto" ${totalCulto() && !fc ? '' : 'disabled'}>Salvar culto</button></div>`;
  },
  item(){
    const m = w.m, k = C.competenciaKey(m.ano,m.mes), trava = fechado(k) ? 'Este mês está fechado, por isso o registro não pode ser mudado.' : m.conciliado ? 'Este registro já foi conferido com o extrato, por isso está travado. Para mudar, desmarque em Mais, "Bancos e extrato", aba Conciliação.' : '';
    const info = `<h1>${e(m.categoriaNome)}</h1><p class="dim">${e([dia(m.dataStr), m.membroNome, m.descricao, C.state.contas.length ? nomeConta(conta(m.contaId)) || 'sem dizer onde está o dinheiro' : ''].filter(Boolean).join(', '))}</p>`;
    if(trava || !podeLancar()) return topo(0) + info + `<p style="font-size:2rem;font-weight:800" class="n">${R(m.valor)}</p>${trava ? `<div class="nota mal">${trava}</div>` : ''}`;
    return topo(0) + info + `<div class="g"><label for="smEv">Valor</label><input class="valor" id="smEv" inputmode="numeric" value="${masc(w.v)}"></div>${C.state.contas.length === 1 && !m.contaId ? `<div class="g"><b>Como foi?</b>${chips('conta', [[C.state.contas[0].id, nomeConta(C.state.contas[0])]], w.conta)}</div>` : chipsConta(w.conta)}${erroCaixa}<button type="button" class="bt pri" data-a="edita">Salvar mudança</button><button type="button" class="link" data-a="editaTudo">Mudar dia, nome ou outra coisa</button><button type="button" class="link out" data-a="apaga">Apagar este registro</button>`;
  },
  pessoa(){
    const l = w.l && recentes(w.l), ano = hojeISO().slice(0,4), doAno = l?.filter(m=>m.tipo==='receita' && m.dataStr?.startsWith(ano));
    return topo(0) + `<h1>${e(w.f.nome)}</h1>${l ? `<p>Contribuiu com <b class="n in">${R(soma(doAno))}</b> em ${ano}.</p>` : C.temAcesso('lancamentos') ? '<p class="dim">Buscando as contribuições...</p>' : ''}
    ${podeLancar() && categorias('receita').some(c=>C.ehDizimo(c.nome)) ? '<button type="button" class="bt pri" data-a="dizimoDe">Registrar dízimo</button>' : ''}${C.podeEditarAba('fieis') ? '<button type="button" class="link" data-a="editaPessoa">Ver ou corrigir o cadastro</button>' : ''}
    <div>${l ? l.slice(0,40).map(m=>`<div class="lin"><span class="t"><b>${e(m.categoriaNome)}</b><small>${dia(m.dataStr)}</small></span><span class="n ${m.tipo==='receita'?'in':'out'}">${R(m.valor)}</span></div>`).join('') || '<p class="dim">Nenhuma contribuição ainda.</p>' : ''}</div>`;
  },
  novaPessoa(){ return topo(0) + `<label for="smNome"><h1>Qual é o nome?</h1><span class="dim">Telefone, cargo e grupo podem ficar para depois.</span></label><input class="campo" id="smNome" autocomplete="off" value="${e(w.nome||'')}">${erroCaixa}<button type="button" class="bt pri" data-a="salvaPessoa">Cadastrar</button>`; },
  rel(){ return topo(0) + `<h1>Relatório do mês</h1>${seletorMes('mesRel', w.k)}<div class="filtros" role="group" aria-label="Modelo do PDF">${[['atual','Modelo atual'],['antigo','Modelo antigo']].map(([m,t])=> `<button type="button" class="chip" data-a="modeloPdf" data-k="${m}" aria-pressed="${C.modeloPdf()===m}">${t}</button>`).join('')}</div><button type="button" class="bt pri" data-a="pdf" data-k="mensal">${ic('papel')}Baixar relatório em PDF</button>${C.state.igrejaDados?.caebeira ? `<button type="button" class="bt" data-a="pdf" data-k="caeb">${ic('papel')}Baixar relatório da CAEB</button>` : ''}`; },
  modo(){
    const m = modoAtual(), q = (x,y,l,a,f)=> `<rect x="${x}" y="${y}" width="${l}" height="${a}" rx="3" fill="${f}"/>`;
    const b = (k,t,h,g)=> `<button type="button" data-a="troca" data-k="${k}" aria-pressed="${m===k}"><svg viewBox="0 0 160 90" aria-hidden="true"><rect width="160" height="90" rx="6" fill="#dfe9f4"/>${g}</svg><b>${t}</b><span class="dim">${h}</span><em>${m===k ? 'Em uso agora' : 'Usar este modo'}</em></button>`;
    return topo(0) + `<div><h1>Modo de visualização</h1><p class="dim">Os registros são os mesmos nos dois. Você pode trocar quando quiser, e só muda para você.</p></div><div class="modos">
      ${b('simples','Modo simples','Perguntas curtas, botões grandes e a lista do que falta fazer.', q(6,6,28,78,'#0f2942')+q(42,8,110,34,'#0b4fae')+q(42,48,34,18,'#8fd3b4')+q(80,48,34,18,'#efb1ab')+q(118,48,34,18,'#fff')+q(42,72,110,10,'#fff'))}
      ${b('completo','Modo completo','Todas as telas, filtros e campos.', q(6,6,28,78,'#fff')+[0,1,2,3,4,5,6].map(i=>q(10,11+i*10,20,4,'#9db3ca')).join('')+[42,80,118].map(x=>q(x,8,34,16,'#fff')).join('')+[30,39,48,57,66,75].map(y=>q(42,y,110,6,'#fff')).join(''))}</div>`;
  },
};
// Lista de nomes parecidos, com a opção de cadastrar quando não existe.
function sugestoes(l, termo, acao, i = ''){
  const q = C.normalizarTexto(termo||'');
  return l.map(f=>`<button type="button" class="lin" data-a="${acao}" data-i="${i}" data-k="${f.id}" data-n="${e(f.nome)}"><span class="bola">${iniciais(f.nome)}</span><span class="t"><b>${e(f.nome)}</b></span></button>`).join('')
    + (q && C.podeEditarAba('fieis') && !l.some(f=>C.normalizarTexto(f.nome)===q) ? `<button type="button" class="lin" data-a="${acao}" data-i="${i}" data-k="novo" data-n="${e(termo.trim())}"><span class="bola">${ic('pessoa')}</span><span class="t"><b>Cadastrar "${e(termo.trim())}"</b><small>Só com o nome. O resto pode completar depois.</small></span></button>` : '');
}
const totalCulto = ()=> w.din + w.pix + w.l.reduce((t,x)=> t + x.v, 0);

// ---------- desenho ----------
const modoAtual = ()=> C.state.perfil?.modoVisual === 'simples' ? 'simples' : 'completo';
function menu(){
  const some = { registros:!C.temAcesso('lancamentos'), fechar:!podeLancar(), pessoas:!C.temAcesso('fieis') };
  const ativo = document.body.classList.contains('fora') ? 'mais' : S.v;
  $('smNav').innerHTML = `<div class="marca">SOFT+<small>Financeiro de Igrejas</small></div>`
    + NAV.filter(([k])=>!some[k]).map(([k,n,i])=>`<button type="button" data-a="ir" data-k="${k}" ${ativo===k ? 'aria-current="page"' : ''}>${ic(i)}<span>${n}</span></button>`).join('') + `<div class="versao">${versao()}</div>`;
}
async function desenhar(){
  const eu = ++vez, el = $('view-simples');
  menu();
  if(el.dataset.v !== S.v){ el.innerHTML = '<p class="dim">Carregando...</p>'; el.dataset.v = S.v; }
  let html;
  try{ html = await V[S.v](); }
  catch(er){ console.error(er); html = `<div class="nota mal">Não deu para buscar os dados. Confira a internet.</div><button type="button" class="bt" data-a="ir" data-k="${S.v}" style="margin-top:12px">Tentar de novo</button>`; }
  if(eu === vez) el.innerHTML = html;
}
// Chamada pelo app.js (abrir a tela, trocar de igreja, salvar pelo formulário completo).
export async function renderModoSimples(){ S.meses = {}; await desenhar(); }
export function resetarModoSimples(){
  Object.assign(S, { v:'inicio', ini:null, mes:null, fechar:null, filtro:'tudo', busca:'', meses:{}, bancoDigitado:{} });
  desfazer = null; $('smToast').hidden = true; if($('smDlg').open) $('smDlg').close();
}
export function modoSimplesAoMudarTela(nome){ document.body.classList.toggle('fora', nome !== 'simples'); if(modoAtual() === 'simples') menu(); }
export const telaInicial = ()=> modoAtual() === 'simples' ? 'simples' : 'painel';
export function aplicarModo(){
  const s = modoAtual() === 'simples';
  document.body.classList.toggle('simples', s);
  document.documentElement.classList.toggle('letras-grandes', s && !!C.state.perfil.letrasMaiores);
}
export function sairDoModoSimples(){
  entrouNaSessao = false; passoT = 0; tutorial(); resetarModoSimples();
  document.body.classList.remove('simples','fora'); document.documentElement.classList.remove('letras-grandes');
}

function abrir(x){ w = x; janela(); $('smDlg').scrollTop = 0; }
function janela(){
  const d = $('smDlg');
  if(!w){ if(d.open) d.close(); return; }
  d.className = 'sm' + (w.n === 'modo' ? ' largo' : ''); d.innerHTML = `<div class="d">${F[w.n]()}</div>`;
  if(!d.open) d.showModal();
  const foco = w.n === 'novo' ? { 2:'smVal', 3:'smQuem' }[w.p] : w.n === 'novaPessoa' ? 'smNome' : null;
  if(foco) $(foco).focus();
}
const fecharJanela = ()=>{ w = null; janela(); };
function abrirRegistros(k){ S.mes = k; S.filtro = 'tudo'; S.busca = ''; ir('registros'); }
function ir(v){ if(v !== S.v || document.body.classList.contains('fora')) history.pushState({ sm:v }, ''); ir_(v); }

async function abrirNovo(t, extra = {}){
  const d = extra.d || hojeISO();
  abrir({ n:'novo', t, p:1, cat:null, v:0, q:null, d, m:chave(d), conta:contaPadrao('banco'), obs:'', ...extra });
  const eu = w;
  try{ const k = chave(hojeISO()); eu.recentes = [...await lancs(k), ...await lancs(outroMes(k,-1))]; if(w === eu && w.p === 1) janela(); } catch(er){ /* só muda a ordem da lista */ }
}
// Dia certo para registrar algo de um mês que está sendo fechado.
const diaDoMes = (k)=> k === chave(hojeISO()) ? hojeISO() : somaDias(outroMes(k,1)+'-01', -1);
// Transforma o nome digitado em uma pessoa: usa a cadastrada ou prepara o cadastro.
async function pessoaDe(nome){
  const q = C.normalizarTexto(nome), achou = (await C.buscarFieisPorNome(q, 8)).find(f => C.normalizarTexto(f.nome) === q);
  if(achou) return achou;
  if(!C.podeEditarAba('fieis')) return null;
  const ref = doc(collection(C.db,'igrejas',C.state.igrejaAtualId,'membros')), dados = C.dadosNovoFiel(nome.trim());
  return { id:ref.id, nome:dados.nome, criar:{ ref, dados } };
}

// ---------- ações ----------
const A = {
  ir(b){ if(b.dataset.k === 'inicio') S.ini = null; ir(b.dataset.k); }, verMes(b){ abrirRegistros(b.dataset.k); }, irFechar(b){ S.fechar = b.dataset.k; ir('fechar'); }, soltos(){ abrirRegistros(chave(hojeISO())); },
  voltarMais(){ ir('mais'); }, tela(b){ history.pushState({ sm:S.v }, ''); $('smToast').hidden = true; C.switchView(b.dataset.k); scrollTo(0,0); },
  mesIni(b){ S.ini = b.dataset.k === chave(hojeISO()) ? null : b.dataset.k; desenhar(); }, mes(b){ S.mes = b.dataset.k; desenhar(); }, filtro(b){ S.filtro = b.dataset.k; desenhar(); },
  mesFechar(b){ S.fechar = b.dataset.k; desenhar(); }, modeloPdf(b){ C.escolherModeloPdf(b.dataset.k); janela(); }, mesRel(b){ w.k = b.dataset.k; janela(); },
  modo(){ C.fecharMenuMobile(); abrir({ n:'modo' }); }, rel(){ abrir({ n:'rel', k:chave(hojeISO()) }); },
  instalar(){ $('btnInstalarSidebar').click(); }, sair(){ $('btnLogout').click(); },
  fim: fecharJanela,
  volta(){ w.p = w.p === 4 && !w.passouNome ? 2 : w.p - 1; janela(); },

  novo(b){ abrirNovo(b.dataset.k); },
  pagar(b){
    const cat = C.state.categoriasDespesa.find(c=>c.id===b.dataset.i), k = b.dataset.m;
    fazendo(async ()=>{ const u = recentes(await lancs(outroMes(k,-1))).find(x=>x.categoriaId===cat.id); abrirNovo('despesa', { cat, p:2, v:cts(u?.valor), conta: conta(u?.contaId)?.id || contaPadrao('banco'), d:diaDoMes(k), m:k }); });
  },
  faltou(b){ abrirNovo(b.dataset.k, { v:+b.dataset.v, conta:b.dataset.c, contaFixa:true, d:diaDoMes(b.dataset.m), m:b.dataset.m }); },
  tipo(b){ w.cat = categorias(w.t).find(c=>c.id===b.dataset.k); if(!w.contaFixa) w.conta = contaPadrao(w.t === 'receita' && /oferta/.test(C.normalizarTexto(w.cat.nome)) ? 'caixa' : 'banco'); w.p = 2; janela(); },
  p3(){
    if(!w.v) return;
    w.passouNome = w.t === 'receita' && C.ehDizimo(w.cat.nome) && C.temAcesso('fieis') && !w.pessoaFixa;
    w.p = w.passouNome ? 3 : 4; janela();
    if(w.p === 3) procurarNome(w.bq||'');
  },
  quem(b){
    const { k, n } = b.dataset;
    if(!k){ w.q = null; w.p = 4; return janela(); }
    if(k !== 'novo'){ w.q = { id:k, nome:n }; w.p = 4; return janela(); }
    fazendo(async ()=>{ w.q = await pessoaDe(n); w.p = 4; janela(); });
  },
  conta(b){ w.conta = b.dataset.k; janela(); }, contaD(b){ w.contaD = b.dataset.k; janela(); }, comp(b){ w.m = b.dataset.k; janela(); }, det(){ w.det = true; janela(); },
  quando(b){ w.outro = b.dataset.k === 'x'; if(!w.outro){ w.d = b.dataset.k; w.m = chave(w.d); } janela(); },
  salvar(){
    fazendo(async ()=>{
      const { ano, mes } = partes(w.m), criar = [];
      if(w.q?.criar) criar.push(w.q.criar);
      criar.push({ dados: C.montarLancamento({ tipo:w.t, dataStr:w.d, mes, ano, categoriaId:w.cat.id, descricao:w.obs, valor:w.v/100, membroId:w.q?.id, membroNome:w.q?.nome, contaId:w.conta }) });
      await gravar({ criar }); if(w.q?.criar) C.state.fieisPagina = [];
      w.p = 5; janela(); desenhar();
    });
  },
  desfaz(){
    const f = desfazer; if(!f) return; desfazer = null; fecharJanela(); $('smToast').hidden = true;
    fazendo(async ()=>{ await f(); C.state.fieisPagina = []; await desenhar(); avisar('Desfeito.'); });
  },

  culto(){
    const r = C.ordenarPorNome(C.state.categoriasReceita), n = (c)=> C.normalizarTexto(c.nome);
    abrir({ n:'culto', d:hojeISO(), din:0, pix:0, contaD:contaPadrao('caixa'), l:[{nome:'',v:0},{nome:'',v:0}],
      catO: r.find(c=>/oferta/.test(n(c)) && /culto/.test(n(c))) || r.find(c=>/oferta/.test(n(c))), catD: r.find(c=>C.ehDizimo(c.nome)) });
  },
  mais1(){ w.l.push({ nome:'', v:0 }); janela(); $('smDq'+(w.l.length-1)).focus(); }, tira(b){ w.l.splice(+b.dataset.i,1); janela(); },
  dzQuem(b){ const x = w.l[+b.dataset.i]; x.nome = b.dataset.n; x.id = b.dataset.k === 'novo' ? null : b.dataset.k; x.novo = !x.id; $('smDq'+b.dataset.i).value = x.nome; $('smDs'+b.dataset.i).innerHTML = ''; document.querySelector(`[data-dz=v][data-i="${b.dataset.i}"]`).focus(); },
  salvaCulto(){
    fazendo(async ()=>{
      const { ano, mes } = partes(chave(w.d)), criar = [], novas = {}, base = { tipo:'receita', dataStr:w.d, mes, ano };
      if(w.din) criar.push({ dados: C.montarLancamento({ ...base, categoriaId:w.catO.id, valor:w.din/100, contaId:contaPadrao('caixa') }) });
      if(w.pix) criar.push({ dados: C.montarLancamento({ ...base, categoriaId:w.catO.id, valor:w.pix/100, contaId:contaPadrao('banco') }) });
      for(const x of w.l){
        if(!x.v) continue;
        let p = x.id ? { id:x.id, nome:x.nome } : null;
        if(!p && x.nome.trim()){
          const q = C.normalizarTexto(x.nome);
          p = novas[q] ||= await pessoaDe(x.nome);   // mesmo nome duas vezes = uma pessoa só
          if(!p){ erro(`"${x.nome.trim()}" não está na lista de pessoas. Escolha um nome da lista ou deixe em branco.`); return; }
          if(p.criar && !x.novo && !p.posta){ erro(`"${x.nome.trim()}" ainda não está na lista de pessoas. Toque no nome certo ou em "Cadastrar".`); return; }
          if(p.criar && !p.posta){ criar.unshift(p.criar); p.posta = true; }
        }
        criar.push({ dados: C.montarLancamento({ ...base, categoriaId:w.catD.id, valor:x.v/100, membroId:p?.id, membroNome:p?.nome, contaId:w.contaD }) });
      }
      const t = totalCulto(); await gravar({ criar }); if(Object.keys(novas).length) C.state.fieisPagina = [];
      fecharJanela(); await desenhar(); avisar(`Culto registrado: ${R(t/100)}.`, true);
    });
  },

  item(b){ fazendo(async ()=>{ const m = (await lancs(b.dataset.k)).find(x=>x.id===b.dataset.i); if(m) abrir({ n:'item', m, v:cts(m.valor), conta:m.contaId||null }); }); },
  edita(){
    if(!w.v) return erro('Digite o valor.');
    fazendo(async ()=>{ await gravar({ mudar:[{ antes:w.m, dados:C.montarLancamento({ ...w.m, valor:w.v/100, contaId:w.conta }) }] }); fecharJanela(); await desenhar(); avisar('Registro corrigido.', true); });
  },
  editaTudo(){ const m = w.m; fecharJanela(); C.state.lancModalOrigemPainel = false; C.abrirModalLancamento(m); },
  apaga(){ fazendo(async ()=>{ await gravar({ apagar:[w.m] }); fecharJanela(); await desenhar(); avisar('Registro apagado.', true); }); },

  dispensa(b){ guardarMes(S.fechar, { dispensas:[...(doMes(S.fechar).dispensas||[]), b.dataset.i] }); desenhar(); },
  pular(b){ guardarMes(S.fechar, { pulados:[...etapasPuladas(S.fechar), b.dataset.k] }); desenhar(); },
  retomar(b){ guardarMes(S.fechar, { pulados:etapasPuladas(S.fechar).filter(x => x !== b.dataset.k) }); desenhar(); },
  comparar(b){
    const el = $('smB'+b.dataset.i), k = S.fechar, v = centS(el.value);
    if(!el.value.trim()) return el.focus();
    S.bancoDigitado[el.dataset.banco+k] = v;
    if(v === +el.dataset.sis){ guardarMes(k, { banco:{ ...(doMes(k).banco||{}), [el.dataset.banco]:v } }); avisar('Bateu certinho.'); }
    desenhar();
  },
  caeb(b){ fazendo(async ()=>{ const { mes, ano } = partes(S.fechar); await C.gerarCaebMes(b, mes, ano); S.meses = {}; await desenhar(); }); },
  repasse(b){ fazendo(async ()=>{ const { mes, ano } = partes(S.fechar); await C.gerarRepasseCaebMes(b, mes, ano); S.meses = {}; await desenhar(); }); },
  pdf(b){ const k = w?.n === 'rel' ? w.k : S.fechar, { mes, ano } = partes(k); fazendo(async ()=>{ await C[b.dataset.k === 'caeb' ? 'gerarPdfCaebMes' : 'gerarPdfMensal'](b, mes, ano); if(b.dataset.k === 'mensal') guardarMes(k, { relatorio:true }); if(w) fecharJanela(); await desenhar(); }); },
  fecha(){ const k = S.fechar, { mes, ano } = partes(k); fazendo(async ()=>{ await C.definirBloqueio(mes, ano, true); desfazer = ()=> C.definirBloqueio(mes, ano, false); await desenhar(); avisar(`${maiusc(nomeMes(k))} fechado.`, true); }); },
  reabrir(){ const { mes, ano } = partes(S.fechar); fazendo(async ()=>{ await C.definirBloqueio(mes, ano, false); await desenhar(); avisar('Mês reaberto.'); }); },

  pessoa(b){
    const f = C.state.fieisPagina.find(x=>x.id===b.dataset.i); abrir({ n:'pessoa', f }); const eu = w;
    if(C.temAcesso('lancamentos')) C.buscarLancamentosDoFiel(f.id).then(l => { eu.l = l; if(w === eu) janela(); }).catch(er => { console.error(er); eu.l = []; if(w === eu){ janela(); avisar('Não deu para buscar as contribuições.'); } });
  },
  dizimoDe(){ const f = w.f; abrirNovo('receita', { cat:categorias('receita').find(c=>C.ehDizimo(c.nome)), q:{ id:f.id, nome:f.nome }, pessoaFixa:true, p:2 }); },
  editaPessoa(){ const f = w.f; fecharJanela(); C.abrirModalFiel(f); },
  novaPessoa(){ abrir({ n:'novaPessoa', nome:'' }); },
  salvaPessoa(){
    if(!w.nome.trim()) return $('smNome').focus();
    fazendo(async ()=>{ const p = await pessoaDe(w.nome); if(!p.criar){ erro(`${p.nome} já está na lista.`); return; } await gravar({ criar:[p.criar] }); C.state.fieisPagina = []; fecharJanela(); await desenhar(); avisar(`${p.nome} na lista de pessoas.`, true); });
  },
  maisPessoas(){ fazendo(async ()=>{ await C.buscarFieisPagina(false); $('smPessoas').innerHTML = listaPessoas(); }); },

  troca(b){ trocarModo(b.dataset.k); avisar(b.dataset.k === 'simples' ? 'Você está no Modo simples.' : 'Você está no Modo completo.'); },
  tutOnde(){ passoT = 2; tutorial(); },
  tutMenu(){ C.abrirMenuMobile(); $('smTut').hidden = true; setTimeout(()=>{ passoT = 3; tutorial(); }, 260); },   // espera a gaveta abrir
  tutFim(){ passoT = 0; C.fecharMenuMobile(); tutorial(); },
  tutNunca(){ guardar({ tutorialModo:{ vezes:VEZES_TUTORIAL, fim:true } }); A.tutFim(); avisar('Certo. A opção continua no menu, em "Modo de visualização".'); },
  tutUsar(){ C.fecharMenuMobile(); trocarModo('simples'); passoT = 4; tutorial(); },
};
function trocarModo(m){
  fecharJanela();
  guardar({ modoVisual:m, ...(m === 'simples' ? { tutorialModo:{ vezes:VEZES_TUTORIAL, fim:true } } : {}) });
  S.v = 'inicio'; aplicarModo(); C.switchView(telaInicial()); scrollTo(0,0);
}
function procurarNome(termo, i){
  clearTimeout(tBusca); const eu = w;
  tBusca = setTimeout(async ()=>{
    let l = []; try{ l = await C.buscarFieisPorNome(C.normalizarTexto(termo), i === undefined ? 6 : 3); } catch(er){ console.warn(er.message); }
    if(w !== eu) return;
    if(i === undefined){ w.qs = l; const q = $('smQs'); if(q){ q.innerHTML = sugestoes(l, termo, 'quem') + '<button type="button" class="lin" data-a="quem"><span class="t"><b>Não quero informar o nome</b></span></button>'; } }
    else { const q = $('smDs'+i); if(q && w.l[i]?.nome === termo) q.innerHTML = termo.trim() ? sugestoes(l, termo, 'dzQuem', i) : ''; }
  }, termo ? 250 : 0);
}

// ---------- tutorial das primeiras entradas ----------
const celular = ()=> matchMedia('(max-width:760px)').matches;
const NUNCA = '<button type="button" class="link" data-a="tutNunca">Não mostrar mais</button>';
const TUT = ()=> ({
  1:{ t:'Novidade: Modo simples', x:'Um jeito mais fácil de usar o sistema, com botões grandes e uma pergunta de cada vez. Os registros são os mesmos.', b:[['tutOnde','Mostrar onde fica',1],['tutFim','Agora não']], nunca:1 },
  2: celular() ? { q:'btnMenuMobile', t:'Toque no menu', x:'A opção fica dentro do menu.', b:[['tutMenu','Abrir o menu',1]], nunca:1 }
    : { q:'btnModoVisual', t:'Fica aqui, no fim do menu', x:'Clique em "Modo de visualização" para trocar. Dá para voltar quando quiser.', b:[['tutUsar','Usar o Modo simples',1],['tutFim','Entendi']], nunca:1 },
  3:{ q:'btnModoVisual', t:'Fica aqui, no fim do menu', x:'Toque em "Modo de visualização" para trocar. Dá para voltar quando quiser.', b:[['tutUsar','Usar o Modo simples',1],['tutFim','Entendi']], nunca:1 },
  4:{ q:'mais', t:'Pronto, você está no Modo simples', x:'Para voltar ao Modo completo, toque em "Mais" e depois em "Modo de visualização".', b:[['tutFim','Entendi',1]] },
})[passoT];
function tutorial(){
  const el = $('smTut'), p = TUT(); el.hidden = !p; $('appShell').inert = !!p; if(!p) return;
  $('smToast').hidden = true;
  const alvo = p.q === 'mais' ? document.querySelector('#smNav [data-k=mais]') : p.q && $(p.q);
  alvo?.scrollIntoView({ block:'nearest' });
  el.innerHTML = (alvo ? '<div class="furo"></div>' : '<div class="fundo"></div>') + `<div class="balao"><h2 id="smTutT">${p.t}</h2><p>${p.x}</p><div class="bts">${p.b.map(([a,n,f])=>`<button type="button" class="bt ${f?'pri':''}" data-a="${a}">${n}</button>`).join('')}</div>${p.nunca ? NUNCA : ''}</div>`;
  const b = el.querySelector('.balao'), W = innerWidth, H = innerHeight, l = b.offsetWidth, h = b.offsetHeight;
  let x = (W-l)/2, y = (H-h)/2;
  if(alvo){
    const c = alvo.getBoundingClientRect(), f = el.querySelector('.furo').style;
    f.left = c.left-5+'px'; f.top = c.top-5+'px'; f.width = c.width+10+'px'; f.height = c.height+10+'px';
    if(!celular() && c.right+l+36 < W){ x = c.right+22; y = c.top+c.height/2-h/2; } else { y = c.bottom+20+h < H ? c.bottom+20 : c.top-h-20; x = c.left+c.width/2-l/2; }
    x = Math.max(16, Math.min(x, W-l-16)); y = Math.max(12, Math.min(y, H-h-12));
  }
  b.style.left = x+'px'; b.style.top = y+'px'; b.querySelector('.bt').focus({ preventScroll:true });
}
// Chamada quando a igreja termina de abrir. Conta uma vez por entrada no sistema.
export function modoSimplesAoEntrar(){
  if(entrouNaSessao) return; entrouNaSessao = true;
  const t = C.state.perfil.tutorialModo || {}, vezes = t.vezes || 0;
  if(modoAtual() === 'simples' || t.fim || vezes >= VEZES_TUTORIAL || $('modalTrocarSenha').classList.contains('active')) return;
  guardar({ tutorialModo:{ vezes:vezes+1 } }); passoT = 1; tutorial();
}

// ---------- montagem ----------
export function iniciarModoSimples(ctx){
  C = ctx;
  ir_ = (v)=>{ S.v = v; if(C.state.viewAtual === 'simples') desenhar(); else C.switchView('simples'); scrollTo(0,0); };
  const novo = (html)=>{ const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
  const main = $('main');
  main.before(novo('<nav id="smNav" class="sm" aria-label="Menu do Modo simples"></nav>'));
  main.prepend(novo(`<div id="smVolta" class="sm"><button type="button" class="bt" data-a="voltarMais">${ic('volta')}Voltar</button></div>`), novo('<section class="view sm" id="view-simples"></section>'));
  document.body.append(novo('<dialog id="smDlg" class="sm" aria-label="Janela"></dialog>'), novo('<div id="smToast" class="sm" role="status" hidden></div>'), novo('<div id="smTut" class="sm" role="dialog" aria-modal="true" aria-labelledby="smTutT" hidden></div>'));
  $('btnModoVisual').addEventListener('click', A.modo);

  document.addEventListener('click', (ev)=>{
    const b = ev.target.closest('.sm [data-a]'); if(!b || b.disabled) return;
    if(b.closest('#smToast')) $('smToast').hidden = true;
    A[b.dataset.a](b);
  });
  document.addEventListener('input', (ev)=>{
    const t = ev.target; if(!t.closest('.sm')) return;
    const din = ()=>{ const c = cent(t.value); t.value = masc(c); return c; };
    if(t.id === 'smVal'){ w.v = din(); $('smCont').disabled = !w.v; }
    else if(t.id === 'smEv') w.v = din();
    else if(t.id === 'smQuem'){ w.bq = t.value; procurarNome(t.value); }
    else if(t.id === 'smObs') w.obs = t.value;
    else if(t.id === 'smNome') w.nome = t.value;
    else if(t.dataset.of) w[t.dataset.of] = din();
    else if(t.dataset.dz === 'v') w.l[+t.dataset.i].v = din();
    else if(t.dataset.dz === 'q'){ const x = w.l[+t.dataset.i]; x.nome = t.value; x.id = null; x.novo = false; if(C.temAcesso('fieis')) procurarNome(t.value, +t.dataset.i); }
    else if(t.dataset.banco){ t.value = (/^\s*-/.test(t.value) ? '-' : '') + masc(cent(t.value)); }
    else if(t.id === 'smBusca'){ S.busca = t.value; lancs(S.mes).then(l => { if($('smLista')) $('smLista').innerHTML = listaRegistros(l); }); }
    else if(t.id === 'smBuscaP'){
      clearTimeout(tBusca); C.state.fieisBuscaAtual = $('fieisBusca').value = t.value;
      tBusca = setTimeout(async ()=>{ try{ await C.buscarFieisPagina(true); if($('smPessoas')) $('smPessoas').innerHTML = listaPessoas(); } catch(er){ avisar('Não deu para procurar. Confira a internet.'); } }, 300);
    }
    if(w?.n === 'culto' && $('smTot')){ $('smTot').textContent = R(totalCulto()/100); $('smSalvaCulto').disabled = !totalCulto() || fechado(chave(w.d)); }
  });
  document.addEventListener('change', (ev)=>{
    const t = ev.target;
    if(t.dataset.mes) A[t.dataset.mes]({ dataset:{ k:t.value } });
    else if(t.id === 'smGrande'){ guardar({ letrasMaiores:t.checked }); aplicarModo(); }
    else if(t.id === 'smIgreja'){ $('igrejaSwitch').value = t.value; $('igrejaSwitch').dispatchEvent(new Event('change')); }
    else if(t.id === 'smData' && t.value){ w.d = t.value; w.m = chave(w.d); w.outro = true; janela(); }
  });
  document.addEventListener('keydown', (ev)=>{
    if(ev.key === 'Escape' && passoT) return A.tutFim();
    if(ev.key !== 'Enter' || !ev.target.closest('.sm')) return;
    const f = { smVal:'p3', smEv:'edita', smNome:'salvaPessoa' }[ev.target.id];
    if(f){ ev.preventDefault(); A[f](); }
    else if(ev.target.dataset.banco){ ev.preventDefault(); A.comparar({ dataset:{ i:ev.target.id.slice(3) } }); }
  });
  $('smDlg').addEventListener('close', ()=>{ w = null; });
  addEventListener('resize', ()=>{ if(passoT){ if(passoT === 3 && !celular()) passoT = 2; tutorial(); } });
  // Botão "voltar" do celular anda entre as telas em vez de fechar o app.
  addEventListener('popstate', (ev)=>{ if(document.body.classList.contains('simples') && C.state.igrejaAtualId){ if($('smDlg').open) fecharJanela(); ir_(ev.state?.sm || 'inicio'); } });
}
