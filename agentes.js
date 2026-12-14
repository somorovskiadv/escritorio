'use strict';
/* =====================================================================
   Aba Agentes

   Os agentes rodam fora do app (tarefas agendadas) e gravam APENAS o
   arquivo escritorio-dados-agente.json, na mesma pasta do OneDrive.
   O app só LÊ esse arquivo; nunca grava nele. As decisões do escritório
   (confirmar ou descartar uma sugestão) ficam no escritorio-dados.json,
   na coleção decisoes_agentes, e a situação de cada agente (ativo,
   pausado, em preparo) fica em config.agentes. O agente lê essas duas
   coisas para respeitar a pausa e não repetir sugestões já decididas.

   Prazos sugeridos por agente só viram prazos (na agenda do escritório)
   depois do clique em "Confirmar", com a data ajustável.

   Para acrescentar um agente: uma entrada em AGENTES.
   Este arquivo usa funções do index.html (db, esc, processo, salvar…).
   ===================================================================== */

const AGENTES = [
  {
    id: 'prazos',
    nome: 'Prazos',
    icone: '⚖️',
    descricao: 'Lê as publicações do Recorte Digital da OAB/DF que chegam no Gmail do escritório (OABs/DF 70.254 — Dra. Flavia — e 75.783 — Dr. Pacheco), identifica os prazos e sugere a data-limite em dias úteis.',
    quando: 'Dias úteis, por volta das 7h',
    fontes: [
      { id: 'recorte', nome: 'Recorte Digital OAB/DF (Gmail somorovski.adv)' },
    ],
    preparo: [
      'Ativar a tarefa agendada (dias úteis, 7h)',
      'Primeira execução acompanhada',
    ],
    situacao_inicial: 'em_preparo',
  },
];
const SITUACOES = { ativo: ['Ativo', 'pago'], pausado: ['Pausado', 'aguardando'], em_preparo: ['Em preparo', 'pendente'] };
const STATUS_EXEC = { ok: ['Concluída', 'pago'], parcial: ['Com falha em fonte', 'aguardando'], erro: ['Falhou', 'atrasado'], pausado: ['Não rodou (pausado)', 'encerrado'] };

/* ---------- Arquivo do agente (somente leitura) ---------- */
const AG = { arquivo: null, mod: 0, erro: '' };
function arquivoAgenteValido(a) {
  return a && a.versao === 1 && Array.isArray(a.execucoes) && Array.isArray(a.sugestoes) && !('clientes' in a) && !('prazos' in a);
}
/* Lê o escritorio-dados-agente.json se mudou. Devolve true se algo mudou. */
async function lerArquivoAgente() {
  if (modo === 'demo') { if (!AG.arquivo) { AG.arquivo = exemploAgente(); return true; } return false; }
  if (modo !== 'pasta' || !pasta) return false;
  let fh;
  try { fh = await pasta.getFileHandle(ARQUIVO_AGENTE); } catch (e) {
    const mudou = !!AG.arquivo || !!AG.erro;
    AG.arquivo = null; AG.mod = 0; AG.erro = '';
    return mudou;
  }
  const f = await fh.getFile();
  if (f.lastModified === AG.mod && AG.arquivo) return false;
  try {
    const a = JSON.parse(await f.text());
    if (!arquivoAgenteValido(a)) throw new Error('formato');
    AG.arquivo = a; AG.erro = '';
    if (completarPrazosDoAgente()) salvar();
  } catch (e) {
    AG.erro = 'O arquivo dos agentes não pôde ser lido agora (o OneDrive pode estar sincronizando). O app tenta de novo sozinho.';
  }
  AG.mod = f.lastModified;
  return true;
}

/* Prazos confirmados antes de o app guardar número e partes: completa com os dados da sugestão
   (o arquivo do agente mantém as sugestões decididas por 60 dias). Só preenche campos vazios. */
function completarPrazosDoAgente() {
  const sugs = (AG.arquivo && AG.arquivo.sugestoes) || [];
  if (!sugs.length || !db || !db.prazos) return false;
  let mudou = false;
  for (const z of db.prazos) {
    const sid = z.origem && z.origem.sugestao_id;
    const s = sid && sugs.find((x) => x.id === sid);
    if (!s) continue;
    const campos = { num_processo: s.processo, partes: s.partes, orgao: s.orgao, link_publicacao: s.link };
    let tocou = false;
    for (const [k, v] of Object.entries(campos)) if (v && !z[k]) { z[k] = v; tocou = true; }
    if (tocou) { tocar(z); mudou = true; }
  }
  return mudou;
}

/* ---------- Situação e pendências ---------- */
const situacaoAgente = (ag) => ((db.config && db.config.agentes && db.config.agentes[ag.id]) || {}).situacao || ag.situacao_inicial;
const decisao = (sugId) => db.decisoes_agentes.find((d) => d.id === sugId);
const execucoesDe = (ag) => ((AG.arquivo && AG.arquivo.execucoes) || []).filter((e) => e.agente === ag.id);
function sugestoesPendentes(agId) {
  return ((AG.arquivo && AG.arquivo.sugestoes) || []).filter((s) => (!agId || s.agente === agId) && !decisao(s.id))
    .sort((a, b) => ((a.prazo && a.prazo.data_limite) || '9999').localeCompare((b.prazo && b.prazo.data_limite) || '9999'));
}
function fontesComFalha(ag) {
  const ult = execucoesDe(ag)[0];
  if (!ult || !ult.fontes) return [];
  return ag.fontes.filter((f) => ult.fontes[f.id] && ult.fontes[f.id].ok === false).map((f) => ({ ...f, mensagem: ult.fontes[f.id].mensagem || '' }));
}
/* Dias úteis (seg–sex) entre a última execução e hoje. */
function diasUteisDesde(isoData) {
  let n = 0, d = isoData.slice(0, 10);
  while (d < hoje()) { d = somaDias(d, 1); const w = dataDe(d).getDay(); if (w && w !== 6) n++; }
  return n;
}
function pendenciasDoAgente(ag) {
  const lista = [];
  const sit = situacaoAgente(ag);
  const pend = sugestoesPendentes(ag.id);
  if (pend.length) lista.push({ tipo: 'fila', txt: `${pend.length} prazo${pend.length > 1 ? 's' : ''} aguardando a sua confirmação`, acao: '<a class="btn btn-pq" href="#/agentes/fila">Ver e confirmar</a>' });
  for (const f of fontesComFalha(ag)) lista.push({ tipo: 'erro', txt: `A fonte “${f.nome}” falhou na última execução${f.mensagem ? ': ' + f.mensagem : ''}. As publicações dela não foram verificadas.` });
  const ult = execucoesDe(ag)[0];
  if (ult && ult.status === 'erro') lista.push({ tipo: 'erro', txt: `A última execução falhou${ult.mensagem ? ': ' + ult.mensagem : ''}.` });
  if (sit === 'ativo' && (!ult || diasUteisDesde(ult.fim || ult.inicio) > 1)) {
    lista.push({ tipo: 'erro', txt: ult ? `O agente não roda desde ${dataHora(ult.fim || ult.inicio)}. Confira a tarefa agendada.` : 'O agente está ativo, mas ainda não rodou nenhuma vez.' });
  }
  if (sit === 'pausado') lista.push({ tipo: 'info', txt: 'Agente pausado: não está buscando publicações. Reative quando quiser.' });
  if (sit === 'em_preparo') lista.push({ tipo: 'info', txt: 'Em preparo. Falta: ' + ag.preparo.join('; ') + '.' });
  return lista;
}
/* Usado no menu e no painel. */
function contagemAgentes() {
  if (!AG.arquivo) return 0;
  return sugestoesPendentes().length + AGENTES.reduce((n, ag) => n + fontesComFalha(ag).length, 0);
}
function avisoAgentesPainel() {
  if (!AG.arquivo) return '';
  const pend = sugestoesPendentes().length;
  const falhas = AGENTES.flatMap((ag) => fontesComFalha(ag).map((f) => f.nome));
  return (pend ? `<a class="alerta atencao" href="#/agentes/fila">⚖️ ${pend} prazo${pend > 1 ? 's' : ''} sugerido${pend > 1 ? 's' : ''} pelos agentes aguardando confirmação →</a>` : '')
    + (falhas.length ? `<a class="alerta erro" href="#/agentes">Agentes: falha na fonte ${esc(falhas.join(', '))} na última execução →</a>` : '');
}

const dataHora = (s) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
function duracao(e) {
  if (!e.inicio || !e.fim) return '';
  const s = Math.round((new Date(e.fim) - new Date(e.inicio)) / 1000);
  return s < 60 ? `${s}s` : `${Math.round(s / 60)} min`;
}
const seloSituacaoAgente = (sit) => { const [r, c] = SITUACOES[sit] || [sit, 'pendente']; return `<span class="selo selo-${c}">${esc(r)}</span>`; };
const seloExec = (st) => { const [r, c] = STATUS_EXEC[st] || [st, 'pendente']; return `<span class="selo selo-${c}">${esc(r)}</span>`; };

/* ---------- Telas ---------- */
function cartaoAgente(ag) {
  const sit = situacaoAgente(ag);
  const execs = execucoesDe(ag);
  const ult = execs[0];
  const pend = pendenciasDoAgente(ag);
  const comErro = execs.filter((e) => e.status !== 'ok' && e.status !== 'pausado').slice(0, 5);
  return `<section class="cartao agente">
    <div class="cab-cartao">
      <h2>${ag.icone} ${esc(ag.nome)} ${seloSituacaoAgente(sit)}</h2>
      <label class="sit-agente">Situação <select data-agente-situacao="${esc(ag.id)}">${Object.entries(SITUACOES).map(([k, [r]]) => `<option value="${k}" ${k === sit ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    </div>
    <p class="sub">${esc(ag.descricao)}</p>
    <dl class="ficha ficha-agente">
      <div><dt>Quando roda</dt><dd>${esc(ag.quando)}</dd></div>
      <div><dt>Última execução</dt><dd>${ult ? `${dataHora(ult.fim || ult.inicio)} ${seloExec(ult.status)}<br><small>${ult.novas_sugestoes ?? 0} sugestão(ões) nova(s)${duracao(ult) ? ' · ' + duracao(ult) : ''}</small>` : 'Ainda não rodou'}</dd></div>
      ${ag.fontes.map((f) => { const st = ult && ult.fontes && ult.fontes[f.id]; return `<div><dt>${esc(f.nome)}</dt><dd>${!st ? '—' : st.ok ? `<span class="ok-txt">✓ funcionando</span> <small>· ${st.itens ?? 0} publicação(ões)</small>` : `<span class="perigo">✗ falhou</span>${st.mensagem ? `<br><small>${esc(st.mensagem)}</small>` : ''}`}</dd></div>`; }).join('')}
    </dl>
    <h3 class="sub-h">O que depende de você</h3>
    ${pend.length ? `<ul class="pend-agente">${pend.map((p) => `<li class="${p.tipo}"><span>${esc(p.txt)}</span>${p.acao || ''}</li>`).join('')}</ul>` : '<p class="ok-txt">Nada no momento ✓</p>'}
    ${comErro.length ? `<details><summary class="dica" style="cursor:pointer">Erros recentes (${comErro.length})</summary><ul class="lista-portal">${comErro.map((e) => `<li>${dataHora(e.fim || e.inicio)} ${seloExec(e.status)}<span class="li-sub">${esc([e.mensagem, ...Object.entries(e.fontes || {}).filter(([, v]) => v && v.ok === false).map(([k, v]) => `${k}: ${v.mensagem || 'falhou'}`)].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul></details>` : ''}
    ${execs.length ? `<details><summary class="dica" style="cursor:pointer">Histórico de execuções (${execs.length})</summary><div class="tabela-rolagem"><table class="tabela compacta"><thead><tr><th>Quando</th><th>Situação</th>${ag.fontes.map((f) => `<th>${esc(f.id === 'recorte' ? 'Recorte' : f.id.toUpperCase())}</th>`).join('')}<th class="dir">Novas</th></tr></thead><tbody>${execs.slice(0, 15).map((e) => `<tr><td>${dataHora(e.fim || e.inicio)}</td><td>${seloExec(e.status)}</td>${ag.fontes.map((f) => { const st = e.fontes && e.fontes[f.id]; return `<td>${!st ? '—' : st.ok ? `✓ ${st.itens ?? 0}` : '<span class="perigo">✗</span>'}</td>`; }).join('')}<td class="dir">${e.novas_sugestoes ?? 0}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
  </section>`;
}

function processoPorNumero(numero) {
  const n = soDigitos(numero);
  return n ? db.processos.find((p) => soDigitos(p.numero) === n) : null;
}
/* Advogados da equipe cujas OABs receberam a publicação (campo oabs, ex.: ["75783/DF"]). */
function advogadosDaPublicacao(s) {
  const alvo = new Set((s.oabs || []).map((o) => String(o).replace(/\D/g, '')));
  return usuarios().filter((u) => u.oab && alvo.has(String(u.oab).replace(/\D/g, '')));
}
function cartaoSugestao(s) {
  const p = processoPorNumero(s.processo), c = p && cliente(p.cliente_id);
  const advs = advogadosDaPublicacao(s);
  const pr = s.prazo || {};
  const jaExiste = p && pr.data_limite ? db.prazos.filter((z) => z.processo_id === p.id && z.status !== 'cumprido' && Math.abs(diasAte(z.data) - diasAte(pr.data_limite)) <= 3) : [];
  const resp = (p && p.responsavel) || (advs[0] && advs[0].ativo !== false && advs[0].id) || usuarioAtual;
  const conf = { alta: ['confiança alta', 'pago'], media: ['confiança média', 'aguardando'], baixa: ['confiança baixa — leia a publicação', 'atrasado'] }[s.confianca] || null;
  return `<article class="sugestao" data-sug="${esc(s.id)}">
    <div class="sug-topo">
      <div>
        <h3>${esc(s.titulo_sugerido || s.tipo_ato || 'Prazo')}</h3>
        <p class="li-sub">${p ? `<a href="#/processos/${esc(p.id)}">${esc(s.processo)}</a>${c ? ' · ' + esc(c.nome) : ''}` : `${esc(s.processo || 'Sem número de processo')} · <span class="perigo">processo não cadastrado no app</span>`}</p>
        ${s.partes ? `<p class="li-sub">Partes: <strong>${esc(s.partes)}</strong></p>` : ''}
        <p class="li-sub">${esc([s.orgao, s.tipo_ato].filter(Boolean).join(' · '))}</p>
        ${advs.length || (s.oabs || []).length ? `<p class="li-sub">Publicação para: <strong>${esc(advs.length ? advs.map((u) => u.nome).join(' e ') : s.oabs.join(', '))}</strong></p>` : ''}
      </div>
      <div class="sug-selos">${conf ? `<span class="selo selo-${conf[1]}">${esc(conf[0])}</span>` : ''}${(s.fontes || []).map((f) => `<span class="selo selo-tipo">${esc(f === 'recorte' ? 'Recorte Digital' : f.toUpperCase())}</span>`).join('')}</div>
    </div>
    ${s.resumo ? `<p class="sug-resumo">${esc(s.resumo)}</p>` : ''}
    <p class="li-sub">Disponibilizada em ${esc(fmtData(s.data_disponibilizacao))}${pr.publicacao ? ` · publicada em ${esc(fmtData(pr.publicacao))}` : ''}${pr.dias ? ` · prazo de <strong>${pr.dias} dia${pr.dias > 1 ? 's' : ''} ${pr.contagem === 'corridos' ? 'corridos' : 'úteis'}</strong>` : ''}${pr.inicio ? `, contado a partir de ${esc(fmtData(pr.inicio))}` : ''}</p>
    ${(pr.alertas || []).length ? `<ul class="sug-alertas">${pr.alertas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${jaExiste.length ? `<p class="aviso-leve">Já existe prazo neste processo perto dessa data: ${jaExiste.map((z) => `${esc(z.titulo)} (${esc(fmtData(z.data))})`).join('; ')}. Confira se não é o mesmo.</p>` : ''}
    <details><summary class="dica" style="cursor:pointer">Ver trecho da publicação</summary><p class="sug-trecho">${esc(s.trecho || s.texto || '')}</p>${s.link ? `<p><a href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">Abrir a publicação no site do tribunal →</a></p>` : ''}</details>
    <div class="sug-form">
      <label>Data-limite <small>(ajuste se precisar)</small><input type="date" data-campo="data" value="${esc(pr.data_limite || '')}" required></label>
      <label>Título<input data-campo="titulo" value="${esc(s.titulo_sugerido || '')}" maxlength="150"></label>
      <label>Tipo<select data-campo="tipo">${TIPOS_PRAZO.map((t) => `<option ${t === (s.tipo_prazo || 'Prazo processual') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <label>Responsável<select data-campo="responsavel">${usuariosAtivos().map((u) => `<option value="${esc(u.id)}" ${u.id === resp ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></label>
      <label class="largo">Processo<select data-campo="processo_id"><option value="">Sem processo vinculado</option>${opcoesProcessos().map(([v, r]) => `<option value="${esc(v)}" ${p && p.id === v ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
    </div>
    <div class="acoes">
      <button type="button" class="btn" data-acao="sug-confirmar" data-id="${esc(s.id)}">Confirmar e lançar na agenda</button>
      <button type="button" class="btn btn-perigo-sec" data-acao="sug-descartar" data-id="${esc(s.id)}">Descartar</button>
    </div>
  </article>`;
}

function vAgentes(aba) {
  const pend = sugestoesPendentes();
  const abas = `<nav class="abas"><a href="#/agentes" class="${aba === 'fila' ? '' : 'ativo'}">Agentes</a><a href="#/agentes/fila" class="${aba === 'fila' ? 'ativo' : ''}">Aguardando confirmação${pend.length ? ` <span class="contagem">${pend.length}</span>` : ''}</a></nav>`;
  const aviso = modo === 'demo' ? '<div class="faixa-google">Demonstração: as execuções e sugestões abaixo são fictícias.</div>'
    : !AG.arquivo && !AG.erro ? `<div class="faixa-google">Nenhum agente gravou dados ainda. Quando rodar, ele cria o arquivo <code>${ARQUIVO_AGENTE}</code> na pasta do escritório, e este painel se atualiza sozinho.</div>` : '';
  const erro = AG.erro ? `<div class="aviso-erro">${esc(AG.erro)}</div>` : '';
  if (aba === 'fila') {
    const recentes = db.decisoes_agentes.filter((d) => d.agente !== 'importacao').sort((a, b) => (b.em || '').localeCompare(a.em || '')).slice(0, 15);
    return `<div class="cabecalho"><h1>Agentes</h1></div>${abas}${aviso}${erro}
      <p class="dica">Os prazos abaixo foram encontrados pelos agentes e <strong>ainda não estão na agenda</strong>. Ao confirmar, o prazo entra na agenda do escritório. Confira a data: feriados locais podem mudar a contagem.</p>
      ${pend.length ? pend.map(cartaoSugestao).join('') : '<section class="cartao"><p class="ok-txt">Nenhum prazo aguardando confirmação ✓</p></section>'}
      ${recentes.length ? `<section class="cartao"><h2>Decididos recentemente</h2><div class="lista-cartao">${recentes.map((d) => {
        const z = d.prazo_id && prazo(d.prazo_id);
        const s = ((AG.arquivo && AG.arquivo.sugestoes) || []).find((x) => x.id === d.id);
        return `<div class="lanc"><span class="lanc-corpo"><span class="li-titulo">${esc(d.titulo || (s && s.titulo_sugerido) || d.id)}</span><span class="li-sub">${d.acao === 'confirmada' ? `Confirmado por ${esc(nomeUsuario(d.por))} em ${dataHora(d.em)}${d.data_final ? ' · data-limite ' + esc(fmtData(d.data_final)) : ''}${d.data_sugerida && d.data_final && d.data_sugerida !== d.data_final ? ` (sugerida: ${esc(fmtData(d.data_sugerida))})` : ''}` : `Descartado por ${esc(nomeUsuario(d.por))} em ${dataHora(d.em)}${d.motivo ? ' · ' + esc(d.motivo) : ''}`}</span></span>
          <span class="lanc-dir">${d.acao === 'confirmada' ? '<span class="selo selo-pago">Na agenda</span>' : '<span class="selo selo-encerrado">Descartado</span>'}</span>
          <span class="lanc-acoes">${z ? `<button type="button" class="btn-link" data-acao="editar-prazo" data-id="${esc(z.id)}">ver prazo</button>` : ''}${d.acao === 'descartada' && s ? `<button type="button" class="btn-link" data-acao="sug-reabrir" data-id="${esc(d.id)}">reabrir</button>` : ''}</span></div>`;
      }).join('')}</div></section>` : ''}`;
  }
  return `<div class="cabecalho"><h1>Agentes</h1></div>${abas}${aviso}${erro}
    <p class="dica">Agentes trabalham sozinhos nos horários marcados e deixam tudo para você conferir aqui. Nada entra na agenda sem a sua confirmação ou a do Dr. Pacheco.</p>
    ${AGENTES.map(cartaoAgente).join('')}`;
}

/* ---------- Ações ---------- */
function lerCartaoSugestao(id) {
  const el = document.querySelector(`.sugestao[data-sug="${CSS.escape(id)}"]`);
  const v = {};
  if (el) el.querySelectorAll('[data-campo]').forEach((c) => { v[c.dataset.campo] = c.value.trim(); });
  return v;
}
function confirmarSugestao(id) {
  const s = ((AG.arquivo && AG.arquivo.sugestoes) || []).find((x) => x.id === id);
  if (!s || decisao(id)) return;
  const v = lerCartaoSugestao(id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data || '')) { alert('Informe a data-limite.'); return; }
  const pr = s.prazo || {};
  const z = tocar({
    id: uid(), criado_em: agoraISO(), criado_por: usuarioAtual,
    processo_id: v.processo_id || '', num_processo: s.processo || '', partes: s.partes || '', orgao: s.orgao || '', link_publicacao: s.link || '', titulo: v.titulo || s.titulo_sugerido || 'Prazo', tipo: v.tipo || 'Prazo processual',
    data: v.data, hora: '', responsavel: v.responsavel || usuarioAtual, status: 'pendente',
    observacoes: [`Sugerido pelo agente de Prazos (${(s.fontes || []).map((f) => (f === 'recorte' ? 'Recorte Digital' : f.toUpperCase())).join(' e ')}) e confirmado por ${nomeUsuario(usuarioAtual)}.`,
      `Publicação disponibilizada em ${fmtData(s.data_disponibilizacao)}${pr.dias ? `; prazo de ${pr.dias} dias ${pr.contagem === 'corridos' ? 'corridos' : 'úteis'}` : ''}${pr.data_limite && pr.data_limite !== v.data ? `; data sugerida pelo agente: ${fmtData(pr.data_limite)}` : ''}.`,
      s.resumo || ''].filter(Boolean).join('\n'),
    origem: { agente: s.agente, sugestao_id: s.id },
  });
  db.prazos.push(z);
  db.decisoes_agentes.push(tocar({ id: s.id, agente: s.agente, acao: 'confirmada', por: usuarioAtual, em: agoraISO(), prazo_id: z.id, titulo: z.titulo, data_sugerida: pr.data_limite || '', data_final: v.data }));
  salvar(); render();
  toast(agendaEscritorio() ? 'Prazo lançado na agenda e enviado ao Google Agenda.' : 'Prazo lançado na agenda.');
}
function descartarSugestao(id) {
  const s = ((AG.arquivo && AG.arquivo.sugestoes) || []).find((x) => x.id === id);
  if (!s || decisao(id)) return;
  const motivo = prompt('Descartar esta sugestão? Se quiser, escreva o motivo (ex.: “não gera prazo”, “já lançado”).', '');
  if (motivo === null) return;
  db.decisoes_agentes.push(tocar({ id: s.id, agente: s.agente, acao: 'descartada', por: usuarioAtual, em: agoraISO(), titulo: s.titulo_sugerido || '', motivo: motivo.trim() }));
  salvar(); render(); toast('Sugestão descartada.');
}
function reabrirSugestao(id) {
  const d = decisao(id);
  if (!d || d.acao !== 'descartada') return;
  db.decisoes_agentes = db.decisoes_agentes.filter((x) => x.id !== id); anotarExclusao(id);
  salvar(); render(); toast('A sugestão voltou para a fila.');
}
function mudarSituacaoAgente(agId, sit) {
  if (!SITUACOES[sit]) return;
  const atual = { ...((db.config && db.config.agentes) || {}) };
  atual[agId] = { ...(atual[agId] || {}), situacao: sit, alterado_em: agoraISO(), por: usuarioAtual };
  gravarConfig({ agentes: atual });
  salvar(); render();
  toast(sit === 'pausado' ? 'Agente pausado: na próxima execução ele não vai buscar publicações.' : sit === 'ativo' ? 'Agente ativo.' : 'Agente em preparo.');
}
function acaoAgentes(acao, b, id) {
  switch (acao) {
    case 'sug-confirmar': confirmarSugestao(id); return true;
    case 'sug-descartar': descartarSugestao(id); return true;
    case 'sug-reabrir': reabrirSugestao(id); return true;
    default: return false;
  }
}

/* ---------- Dados fictícios da demonstração ---------- */
function exemploAgente() {
  const agora = new Date(), h = hoje();
  const as = (dias, hora) => { const d = new Date(agora); d.setDate(d.getDate() + dias); d.setHours(hora, 46, 0, 0); return d.toISOString(); };
  const exec = (dias, status, recorte, djen, novas) => ({ agente: 'prazos', id: 'exec-demo' + dias, inicio: as(dias, 6), fim: as(dias, 6), status, novas_sugestoes: novas,
    fontes: { recorte: { ok: true, itens: recorte }, djen: djen === null ? { ok: false, itens: 0, mensagem: 'o DJEN não respondeu a tempo' } : { ok: true, itens: djen } } });
  const util = (d) => { while ([0, 6].includes(dataDe(d).getDay())) d = somaDias(d, 1); return d; };
  const pub = somaDias(h, -1), disp = somaDias(h, -2);
  const sug = (id, processo, titulo, tipo, dias, limite, resumo, trecho, fontes, conf, alertas, oabs = ['70254/DF']) => ({
    id, agente: 'prazos', oabs, criada_em: as(0, 6), fontes, processo, partes: { 'prz-0000000000000001': 'ANA EXEMPLO FICTICIA × BANCO EXEMPLO S.A.', 'prz-0000000000000002': 'JOÃO FICTICIO × INSS', 'prz-0000000000000003': 'EMPRESA FICTICIA LTDA (polo ativo)' }[id] || '', orgao: 'TJDFT – Vara fictícia', tipo_ato: tipo, data_disponibilizacao: disp,
    titulo_sugerido: titulo, resumo, trecho, link: 'https://exemplo.jus.br/publicacao-ficticia', confianca: conf,
    prazo: { publicacao: pub, inicio: util(somaDias(pub, 1)), data_limite: limite, dias, contagem: 'uteis', alertas },
  });
  return {
    versao: 1, atualizado_em: as(0, 6),
    execucoes: [exec(0, 'ok', 2, 2, 3), exec(-1, 'parcial', 1, null, 0), exec(-2, 'ok', 0, 0, 0)],
    sugestoes: [
      sug('prz-0000000000000001', '0712345-10.2026.8.07.0001', 'Réplica à contestação (fictício)', 'ATO ORDINATÓRIO - Intimação', 15, util(somaDias(h, 21)),
        'Intimação da parte autora para apresentar réplica à contestação no prazo de 15 dias.', 'Fica a parte autora intimada a se manifestar sobre a contestação e documentos, no prazo de 15 (quinze) dias. (texto fictício)', ['recorte', 'djen'], 'alta',
        ['Feriados locais e forenses (estaduais, municipais, Justiça Federal) não são considerados: confira no calendário do tribunal.']),
      sug('prz-0000000000000002', '1009876-22.2026.4.01.3400', 'Manifestação sobre o laudo (fictício)', 'DESPACHO - Intimação', 5, util(somaDias(h, 6)),
        'Prazo de 5 dias para as partes se manifestarem sobre o laudo pericial.', 'Vista às partes do laudo pericial pelo prazo comum de 5 (cinco) dias. (texto fictício)', ['djen'], 'media', [], ['75783/DF']),
      sug('prz-0000000000000003', '0000999-99.2026.8.26.0100', 'Recolher custas (fictício)', 'DESPACHO - Intimação', 5, util(somaDias(h, 6)),
        'Determinação para recolher custas complementares em 5 dias, sob pena de cancelamento da distribuição.', 'Recolha a parte autora as custas complementares, em 5 dias, sob pena de cancelamento. (texto fictício)', ['recorte'], 'baixa',
        ['Processo não encontrado no cadastro do app.']),
    ],
  };
}
