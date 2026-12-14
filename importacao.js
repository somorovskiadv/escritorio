/* =====================================================================
   Importação de clientes e processos a partir das pastas do OneDrive.
   O Claude lê os documentos (procuração, contrato, petições) e grava um
   arquivo SEPARADO, escritorio-importacao.json, na pasta do escritório.
   O app só lê esse arquivo: nada entra no cadastro sem o clique de
   alguém aqui, e cada item pode ser corrigido antes de importar.
   As decisões (importado / ignorado) ficam em decisoes_agentes, com
   agente "importacao", no arquivo principal.
   ===================================================================== */
const ARQUIVO_IMPORTACAO = 'escritorio-importacao.json';
const IMP = { arquivo: null, mod: 0, erro: '', filtro: 'pendentes' };

const CAMPOS_IMP_CLIENTE = [
  ['nome', 'Nome'], ['doc', 'CPF / CNPJ'], ['rg', 'RG'], ['genero', 'Gênero'], ['nacionalidade', 'Nacionalidade'],
  ['estado_civil', 'Estado civil'], ['profissao', 'Profissão'], ['nascimento', 'Nascimento'],
  ['telefone', 'Telefone'], ['email', 'E-mail'], ['cep', 'CEP'], ['endereco', 'Endereço'], ['numero', 'Número'],
  ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'],
];
const CAMPOS_IMP_PROCESSO = ['numero', 'area', 'acao', 'tribunal', 'orgao', 'comarca', 'parte_contraria', 'polo'];

function arquivoImportacaoValido(a) {
  return a && a.versao === 1 && Array.isArray(a.itens)
    && !['clientes', 'processos', 'prazos', 'lancamentos'].some((k) => k in a)
    && a.itens.every((it) => it && typeof it.id === 'string' && it.cliente && typeof it.cliente === 'object');
}

/* Lê o arquivo de importação (somente leitura). Devolve true se algo mudou. */
async function lerArquivoImportacao() {
  if (modo === 'demo') { if (!IMP.arquivo) { IMP.arquivo = exemploImportacao(); return true; } return false; }
  if (modo !== 'pasta' || !pasta) return false;
  let fh;
  try { fh = await pasta.getFileHandle(ARQUIVO_IMPORTACAO); } catch (e) {
    const mudou = !!IMP.arquivo || !!IMP.erro;
    IMP.arquivo = null; IMP.mod = 0; IMP.erro = '';
    return mudou;
  }
  const f = await fh.getFile();
  if (f.lastModified === IMP.mod && IMP.arquivo) return false;
  try {
    const a = JSON.parse(await f.text());
    if (!arquivoImportacaoValido(a)) throw new Error('formato');
    IMP.arquivo = a; IMP.erro = '';
  } catch (e) {
    IMP.erro = 'O arquivo de importação não pôde ser lido agora (o OneDrive pode estar sincronizando). O app tenta de novo sozinho.';
  }
  IMP.mod = f.lastModified;
  return true;
}

const itensImportacao = () => (IMP.arquivo && IMP.arquivo.itens) || [];
const decisaoImp = (id) => db.decisoes_agentes.find((d) => d.id === id && d.agente === 'importacao');
const clientePorDoc = (doc) => { const n = soDigitos(doc); return n ? db.clientes.find((c) => soDigitos(c.doc) === n) : null; };
function clienteDoItem(it) {
  const d = decisaoImp(it.id);
  return (d && d.cliente_id && cliente(d.cliente_id)) || clientePorDoc(it.cliente.doc)
    || db.clientes.find((c) => c.origem_importacao === it.id) || null;
}
const pendentesImportacao = () => itensImportacao().filter((it) => !decisaoImp(it.id));

/* ---------- Tela ---------- */
function vImportar() {
  const itens = itensImportacao();
  const pend = itens.filter((it) => !decisaoImp(it.id));
  const feitos = itens.filter((it) => decisaoImp(it.id));
  const lista = IMP.filtro === 'pendentes' ? pend : feitos;
  const semAlerta = pend.filter((it) => !(it.alertas || []).length && !clientePorDoc(it.cliente.doc));
  const chip = (v, r) => `<button type="button" class="chip ${IMP.filtro === v ? 'ativo' : ''}" data-acao="imp-filtro" data-valor="${v}">${r}</button>`;
  const aviso = modo === 'demo' ? '<div class="faixa-google">Demonstração: os clientes abaixo são fictícios.</div>'
    : !IMP.arquivo && !IMP.erro ? `<div class="faixa-google">Nenhuma importação preparada. Quando o Claude ler as pastas dos clientes, ele grava o arquivo <code>${ARQUIVO_IMPORTACAO}</code> na pasta do escritório e os clientes aparecem aqui para você conferir.</div>` : '';
  return `
  <div class="cabecalho"><h1>Importar clientes</h1><a class="btn btn-sec" href="#/clientes">← Clientes</a></div>
  ${aviso}${IMP.erro ? `<div class="aviso-erro">${esc(IMP.erro)}</div>` : ''}
  ${itens.length ? `<p class="dica">Dados lidos das pastas dos clientes no OneDrive. <strong>Nada entra no cadastro sem o seu clique.</strong> Confira e corrija os campos antes de importar; o documento de onde veio cada dado aparece ao lado. Se o CPF já estiver cadastrado, o app só preenche o que estiver vazio na ficha.</p>
  <div class="chips">${chip('pendentes', `A conferir (${pend.length})`)}${chip('feitos', `Já decididos (${feitos.length})`)}
    ${IMP.filtro === 'pendentes' && semAlerta.length ? `<button type="button" class="btn btn-sec btn-pq" style="margin-left:auto" data-acao="imp-todos">Importar os ${semAlerta.length} novos sem alertas</button>` : ''}</div>` : ''}
  ${lista.length ? lista.map((it) => (decisaoImp(it.id) ? linhaImpDecidida(it) : cartaoImportacao(it))).join('')
    : itens.length ? `<p class="vazio">${IMP.filtro === 'pendentes' ? 'Nada a conferir. 🎉' : 'Nenhum item decidido ainda.'}</p>` : ''}`;
}

function campoImp(it, k, v, fonte) {
  const id = `imp-${it.id}-${k}`;
  let ctrl;
  if (k === 'genero') ctrl = `<select id="${id}" data-imp="${esc(it.id)}" data-campo="${k}">${opcoesHTML([['F', 'Feminino'], ['M', 'Masculino']], v, '—')}</select>`;
  else if (k === 'estado_civil') ctrl = `<select id="${id}" data-imp="${esc(it.id)}" data-campo="${k}">${opcoesHTML(ESTADOS_CIVIS, v, '—')}</select>`;
  else if (k === 'uf') ctrl = `<select id="${id}" data-imp="${esc(it.id)}" data-campo="${k}">${opcoesHTML(UFS, v, '—')}</select>`;
  else if (k === 'nascimento') ctrl = `<input type="date" id="${id}" data-imp="${esc(it.id)}" data-campo="${k}" value="${esc(v || '')}">`;
  else ctrl = `<input id="${id}" data-imp="${esc(it.id)}" data-campo="${k}" value="${esc(v || '')}" maxlength="150">`;
  const rot = (CAMPOS_IMP_CLIENTE.find(([c]) => c === k) || [k, k])[1];
  return `<label class="${k === 'nome' || k === 'endereco' ? 'largo' : ''}">${esc(rot)}${fonte ? ` <small class="imp-fonte" title="${esc(fonte)}">· ${esc(fonte)}</small>` : ''}${ctrl}</label>`;
}

function cartaoImportacao(it) {
  const c = it.cliente || {}, fontes = it.fontes || {};
  const existe = clientePorDoc(c.doc);
  const campos = CAMPOS_IMP_CLIENTE.filter(([k]) => !existe || !existe[k]);
  const diferentes = existe ? CAMPOS_IMP_CLIENTE.filter(([k]) => existe[k] && c[k] && normal(String(existe[k])) !== normal(String(c[k]))) : [];
  const procs = it.processos || [];
  return `<article class="sugestao imp" data-imp-item="${esc(it.id)}">
    <div class="sug-topo">
      <div>
        <h3>${esc(c.nome || 'Sem nome')}</h3>
        <p class="li-sub">Pasta: ${esc(it.pasta || '—')}</p>
        ${existe ? `<p class="li-sub">Já cadastrado: <a href="#/clientes/${esc(existe.id)}"><strong>${esc(existe.nome)}</strong></a> — só os campos vazios da ficha serão preenchidos.</p>` : ''}
      </div>
      <div class="sug-selos">${existe ? '<span class="selo selo-aguardando">completar cadastro</span>' : '<span class="selo selo-pago">cliente novo</span>'}</div>
    </div>
    ${(it.alertas || []).length ? `<ul class="sug-alertas">${it.alertas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${diferentes.length ? `<p class="aviso-leve">Diferente da ficha (não será alterado): ${diferentes.map(([k, r]) => `${esc(r)}: “${esc(c[k])}” × “${esc(existe[k])}”`).join('; ')}.</p>` : ''}
    ${campos.length ? `<div class="sug-form imp-form">${campos.map(([k]) => campoImp(it, k, c[k], fontes[k])).join('')}</div>`
      : '<p class="dica">A ficha já tem todos esses dados.</p>'}
    ${procs.length ? `<h4 class="imp-sub">Processos</h4>${procs.map((p, i) => linhaImpProcesso(it, p, i)).join('')}` : '<p class="dica">Nenhum número de processo encontrado na pasta.</p>'}
    <div class="sug-form imp-form"><label>Responsável<select data-imp="${esc(it.id)}" data-campo="__responsavel">${usuariosAtivos().map((u) => `<option value="${esc(u.id)}" ${u.id === (it.responsavel || usuarioAtual) ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></label></div>
    <div class="acoes">
      <button type="button" class="btn" data-acao="imp-importar" data-id="${esc(it.id)}">${existe ? 'Completar cadastro' : 'Importar cliente'}</button>
      <button type="button" class="btn btn-perigo-sec" data-acao="imp-ignorar" data-id="${esc(it.id)}">Ignorar</button>
    </div>
  </article>`;
}

function linhaImpProcesso(it, p, i) {
  const existe = processoPorNumero(p.numero);
  const pre = `imp-${it.id}-p${i}`;
  const inp = (k, r, extra = '') => `<label${k === 'parte_contraria' || k === 'acao' ? ' class="largo"' : k === 'numero' ? ' class="imp-num"' : ''}>${r}<input data-imp="${esc(it.id)}" data-proc="${i}" data-campo="${k}" value="${esc(p[k] || '')}" ${extra}></label>`;
  if (existe) return `<p class="li-sub imp-proc">Processo <strong>${esc(p.numero)}</strong> — já cadastrado (<a href="#/processos/${esc(existe.id)}">abrir</a>), não será duplicado.</p>`;
  return `<fieldset class="imp-proc">
    <label class="caixa"><input type="checkbox" id="${pre}" data-imp="${esc(it.id)}" data-proc="${i}" data-campo="__incluir" checked> <span>Incluir este processo${p.fonte ? ` <small class="imp-fonte">· ${esc(p.fonte)}</small>` : ''}</span></label>
    <div class="sug-form imp-form">
      ${inp('numero', 'Número', 'maxlength="40"')}
      <label>Área<select data-imp="${esc(it.id)}" data-proc="${i}" data-campo="area">${opcoesHTML(AREAS, p.area, '—')}</select></label>
      ${inp('tribunal', 'Tribunal', 'maxlength="40"')}
      ${inp('orgao', 'Vara / órgão', 'maxlength="120"')}
      ${inp('comarca', 'Comarca', 'maxlength="80"')}
      <label>Polo do cliente<select data-imp="${esc(it.id)}" data-proc="${i}" data-campo="polo">${opcoesHTML(POLOS, p.polo, '—')}</select></label>
      ${inp('parte_contraria', 'Parte contrária', 'maxlength="150"')}
      ${inp('acao', 'Tipo de ação', 'maxlength="150"')}
    </div>
  </fieldset>`;
}

function linhaImpDecidida(it) {
  const d = decisaoImp(it.id), c = clienteDoItem(it);
  return `<div class="linha-item imp-feito">
    <span><span class="li-titulo">${esc(it.cliente.nome || 'Sem nome')}</span>
    <span class="li-sub">${d.acao === 'importada' ? `Importado por ${esc(nomeUsuario(d.por))} em ${esc(fmtData((d.em || '').slice(0, 10)))}${d.processos ? ` · ${d.processos} processo(s)` : ''}` : `Ignorado por ${esc(nomeUsuario(d.por))}`} · ${esc(it.pasta || '')}</span></span>
    <span class="acoes">${c && d.acao === 'importada' ? `<a class="btn-link" href="#/clientes/${esc(c.id)}">Abrir ficha</a>` : ''}${d.acao === 'ignorada' ? `<button type="button" class="btn-link" data-acao="imp-reabrir" data-id="${esc(it.id)}">Voltar para conferir</button>` : ''}</span>
  </div>`;
}

/* ---------- Ações ---------- */
function lerCartaoImp(id) {
  const cli = {}, procs = {};
  let resp = '';
  document.querySelectorAll(`[data-imp="${CSS.escape(id)}"]`).forEach((el) => {
    const k = el.dataset.campo, v = el.type === 'checkbox' ? el.checked : el.value.trim();
    if (k === '__responsavel') resp = v;
    else if (el.dataset.proc != null) (procs[el.dataset.proc] = procs[el.dataset.proc] || {})[k] = v;
    else cli[k] = v;
  });
  return { cli, procs, resp };
}

function importarItem(id, { silencioso = false } = {}) {
  const it = itensImportacao().find((x) => x.id === id);
  if (!it || decisaoImp(id)) return false;
  const tela = document.querySelector(`[data-imp-item="${CSS.escape(id)}"]`);
  const v = tela ? lerCartaoImp(id) : { cli: { ...it.cliente }, procs: {}, resp: it.responsavel || usuarioAtual };
  let c = clientePorDoc(v.cli.doc || it.cliente.doc);
  const jaExistia = !!c;
  if (!c && !(v.cli.nome || '').trim()) { if (!silencioso) alert('Informe o nome do cliente.'); return false; }
  if (c) {
    let mudou = false;
    for (const [k] of CAMPOS_IMP_CLIENTE) if (v.cli[k] && !c[k]) { c[k] = v.cli[k]; mudou = true; }
    if (mudou) tocar(c);
  } else {
    const dados = {};
    for (const [k] of CAMPOS_IMP_CLIENTE) if (v.cli[k]) dados[k] = v.cli[k];
    dados.tipo = soDigitos(dados.doc || '').length === 14 ? 'PJ' : 'PF';
    c = tocar({ id: uid(), criado_em: agoraISO(), criado_por: usuarioAtual, ...dados, origem_importacao: it.id });
    db.clientes.push(c);
  }
  let nProc = 0;
  (it.processos || []).forEach((p, i) => {
    const lido = v.procs[i];
    if (lido && lido.__incluir === false) return;
    const dados = {};
    for (const k of CAMPOS_IMP_PROCESSO) { const val = lido ? lido[k] : p[k]; if (val) dados[k] = val; }
    if (dados.numero && processoPorNumero(dados.numero)) return;
    if (!dados.numero && !dados.parte_contraria && !dados.acao) return;
    db.processos.push(tocar({ id: uid(), criado_em: agoraISO(), criado_por: usuarioAtual, cliente_id: c.id, status: 'ativo', responsavel: v.resp || usuarioAtual, ...dados, origem_importacao: it.id }));
    nProc++;
  });
  db.decisoes_agentes.push(tocar({ id: it.id, agente: 'importacao', acao: 'importada', por: usuarioAtual, em: agoraISO(), cliente_id: c.id, processos: nProc, titulo: c.nome }));
  if (!silencioso) { salvar(); render(); toast(`${c.nome}: cadastro ${jaExistia ? 'completado' : 'criado'}${nProc ? `, ${nProc} processo(s) incluído(s)` : ''}.`); }
  return true;
}

function acaoImportacao(acao, b, id) {
  switch (acao) {
    case 'imp-filtro': IMP.filtro = b.dataset.valor; render(); return true;
    case 'imp-importar': importarItem(id); return true;
    case 'imp-todos': {
      const alvo = pendentesImportacao().filter((it) => !(it.alertas || []).length && !clientePorDoc(it.cliente.doc));
      if (!alvo.length || !confirm(`Importar ${alvo.length} cliente(s) novo(s) sem alertas, com os dados como estão na tela?`)) return true;
      let n = 0;
      for (const it of alvo) if (importarItem(it.id, { silencioso: true })) n++;
      salvar(); render(); toast(`${n} cliente(s) importado(s).`);
      return true;
    }
    case 'imp-ignorar': {
      const it = itensImportacao().find((x) => x.id === id);
      if (!it || decisaoImp(id)) return true;
      db.decisoes_agentes.push(tocar({ id: it.id, agente: 'importacao', acao: 'ignorada', por: usuarioAtual, em: agoraISO(), titulo: it.cliente.nome || '' }));
      salvar(); render(); toast('Ignorado. Você pode voltar a ele em “Já decididos”.');
      return true;
    }
    case 'imp-reabrir': {
      const d = decisaoImp(id);
      if (!d || d.acao !== 'ignorada') return true;
      db.decisoes_agentes = db.decisoes_agentes.filter((x) => x !== d); anotarExclusao(d.id);
      salvar(); render(); return true;
    }
    default: return false;
  }
}

/* Dados fictícios para a demonstração. */
function exemploImportacao() {
  return {
    versao: 1, gerado_em: agoraISO(),
    itens: [
      { id: 'imp-demo-1', pasta: 'Cível - DF/Fulana', responsavel: 'flavia',
        cliente: { nome: 'Fulana de Tal Exemplo', doc: '529.982.247-25', rg: '1.234.567 SSP/DF', genero: 'F', nacionalidade: 'brasileira', estado_civil: 'Casado(a)', profissao: 'professora', cep: '70000-000', endereco: 'Quadra Fictícia 1, Conjunto A', numero: '10', bairro: 'Asa Sul', cidade: 'Brasília', uf: 'DF', email: 'fulana@exemplo.com' },
        fontes: { nome: 'Procuração - FULANA.pdf', doc: 'Procuração - FULANA.pdf', endereco: 'Procuração - FULANA.pdf', email: 'Contrato de Honorários - FULANA.pdf' },
        processos: [{ numero: '0700001-11.2026.8.07.0001', area: 'Consumidor', acao: 'Indenização por danos morais', tribunal: 'TJDFT', orgao: '2ª Vara Cível de Brasília', comarca: 'Brasília/DF', parte_contraria: 'Empresa Exemplo Ltda', polo: 'Autor', fonte: 'Petição Inicial - FULANA.pdf' }],
        alertas: [] },
      { id: 'imp-demo-2', pasta: 'Clientes Trabalhistas/Ciclano', responsavel: 'pacheco',
        cliente: { nome: 'Ciclano Exemplo', doc: '', genero: 'M', nacionalidade: 'brasileiro', estado_civil: 'Solteiro(a)', profissao: 'motorista', cidade: 'Taguatinga', uf: 'DF' },
        fontes: { nome: 'Procuração - CICLANO.docx' },
        processos: [{ numero: '', area: 'Trabalhista', acao: 'Reclamação trabalhista', tribunal: 'TRT-10', parte_contraria: 'Transportes Fictícios Ltda', polo: 'Reclamante', fonte: 'Petição Inicial - CICLANO.docx' }],
        alertas: ['CPF não encontrado nos documentos.', 'Processo sem número: a inicial pode não ter sido protocolada.'] },
    ],
  };
}
