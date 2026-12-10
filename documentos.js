'use strict';
/* =====================================================================
   Gerador de documentos: procuração, declaração de hipossuficiência e
   contrato de honorários.

   - Os textos padrão, as cláusulas e o rodapé ficam na configuração do
     arquivo de dados (valem para todos os computadores) e podem ser
     editados na aba Documentos → Modelos.
   - O documento é preenchido com o cadastro do cliente, dos advogados
     escolhidos e do escritório.
   - Saídas: PDF (pela impressão do navegador, com o timbrado em todas
     as páginas) e Word (montado sobre o arquivo modelos/timbrado.docx).
   - O contrato pode lançar as parcelas no Financeiro.
   Este arquivo usa funções do index.html (db, cliente, esc, abrirForm…).
   ===================================================================== */

const DOC_TIPOS = { procuracao: 'Procuração', hipossuficiencia: 'Declaração de hipossuficiência', contrato: 'Contrato de honorários' };
const FALTA = '________';
const COR = { barra: '9B8591', claro: 'F5F0F3', cinza: 'EFEFEF', total: 'D4C2CB', texto: '1A1A1A', suave: '5C5058', avisoFundo: 'FFF8E6', avisoBorda: 'B8860B', avisoTexto: '6B4C00' };

/* ---------- Textos padrão (copiados dos modelos do escritório) ----------
   Linhas: "# " título centralizado · ">> " à direita · "^^ " centralizado
   [[assinatura_cliente]] bloco de assinatura · **texto** negrito · {{campo}} dado preenchido */
const DOC_PADRAO = {
  rodape: ['Distrito Federal | São Paulo | Rio Grande do Sul | Goiás', '+55 11 9 7661-1272 – Somorovski.adv@gmail.com'],
  procuracao: [
    '# PROCURAÇÃO “AD JUDICIA ET EXTRA”',
    'Pelo presente instrumento particular de procuração, {{o_infra_signatario}} {{denominado}} OUTORGANTE nomeia e constitui {{advogados_indicados}}, {{o_qual_se_denomina}} simplesmente {{OUTORGADO}}.',
    'OUTORGANTE:',
    '{{qualificacao_cliente}}',
    '{{OUTORGADO}}:',
    '{{qualificacao_advogados}}, {{outorgando_lhe}} amplos poderes para o exercício do foro em geral e órgãos de repartição pública, com a cláusula “ad judicia et extra”, {{nomeando_o}} para atuar em qualquer instância, juízo ou tribunal, concedendo-{{lhe}} amplos poderes inerentes ao bom e fiel cumprimento deste mandato, especialmente para transigir, fazer acordo, firmar compromisso, substabelecer, renunciar, desistir, reconhecer a procedência do pedido, receber intimações, receber e dar quitação, praticar todos atos perante repartições públicas Federais, Estaduais, Distritais e Municipais, e órgãos da administração pública, direta e indireta, praticar quaisquer atos perante particulares ou empresas privadas, recorrer a quaisquer instâncias e tribunais, podendo atuar em conjunto ou separadamente, e ainda substabelecer esta para outrem, com ou sem reservas de iguais poderes, dando tudo por bom, certo e valioso, para que alcance seus jurídicos e legais efeitos.',
    '>> {{local_data}}',
    '[[assinatura_cliente]]',
  ].join('\n'),
  hipossuficiencia: [
    '# DECLARAÇÃO DE HIPOSSUFICIÊNCIA FINANCEIRA',
    '{{qualificacao_cliente_resumida}}',
    'Com fulcro nos termos da Lei nº 1.060 de 05 de fevereiro de 1950, atualizada pela nova redação dada pela Lei nº 7.510, de 4 de julho de 1986, sob o preceito constitucional preconizado pelo art. 5º, inciso LXXIV da CF, desejando obter os benefícios da “Justiça Gratuita”, declara que se encontra em estado de vulnerabilidade econômica e não possui recursos suficientes para custear demandas judiciais, sem prejuízo da manutenção da sua família e suas atividades, e que assim o faz para que a mesma alcance seus jurídicos e legais efeitos.',
    '>> {{local_data}}',
    '[[assinatura_cliente]]',
  ].join('\n'),
  tamanho: { procuracao: 10.5, hipossuficiencia: 12 },
  aviso_titulo: 'Atenção — Desistência antes do início dos serviços:',
  aviso_texto: 'Caso haja desistência ANTES do início dos trabalhos, serão devidos à CONTRATADA 30% (trinta por cento) do valor total contratado, a título de consultoria jurídica prestada.',
  encerramento: 'E, por estarem, assim, justos e contratados, firmam o presente instrumento em 2 (duas) vias, de igual teor e forma, na presença das testemunhas abaixo assinadas.',
  clausulas: [
    { id: 'objeto', titulo: 'Objeto', padrao: true, texto: 'A CONTRATADA obriga-se, nos termos do mandato outorgado — parte integrante deste contrato —, a {{objeto}}' },
    { id: 'honorarios', titulo: 'Honorários Advocatícios', padrao: true, texto: 'Pelos serviços prestados, a CONTRATADA receberá {{descricao_honorarios}}.' },
    { id: 'irrenunciabilidade', titulo: 'Irrenunciabilidade dos Honorários', padrao: true, texto: 'A desistência da ação e/ou a renúncia da procuração não eximem {{a}} CONTRATANTE da obrigação de quitar integralmente os honorários previstos na Cláusula {{clausula:honorarios}}.' },
    { id: 'sucumbencia', titulo: 'Honorários de Sucumbência', padrao: true, texto: 'Os honorários de sucumbência pertencem única e exclusivamente à CONTRATADA, nos termos do art. 23 do EOAB — Lei n.º 8.906/1994.' },
    { id: 'prazo', titulo: 'Prazo de Execução', padrao: true, texto: 'Os serviços serão iniciados em até 30 (trinta) dias úteis a contar da assinatura deste contrato e do pagamento da 1ª parcela, podendo ser prorrogados por igual período, conforme a complexidade do caso.' },
    { id: 'desistencia', titulo: 'Honorários em Caso de Desistência após o Início', padrao: true, texto: 'Iniciados os serviços, os honorários são devidos integralmente nas seguintes hipóteses:\n— desistência por parte {{da}} CONTRATANTE;\n— término do mandato da CONTRATADA sem culpa sua;\n— acordo entre {{a}} CONTRATANTE e a parte contrária sem a aquiescência da CONTRATADA.\nNesses casos, a CONTRATADA poderá exigir os honorários de imediato.\nParágrafo Único: Em caso de desistência ANTES do início, serão devidos 30% (trinta por cento) do valor total, a título de consultoria jurídica.' },
    { id: 'despesas', titulo: 'Despesas Processuais', padrao: true, texto: 'Todas as despesas processuais (custas judiciais, emolumentos, taxas, perícias etc.) correm exclusivamente por conta {{da}} CONTRATANTE.' },
    { id: 'viagem', titulo: 'Despesas de Viagem', padrao: true, texto: 'Caso haja necessidade de deslocamento superior a 100 km (cem quilômetros) da sede do escritório, {{a}} CONTRATANTE pagará antecipadamente todas as despesas inerentes (diárias, transporte, estadia e alimentação).' },
    { id: 'foro', titulo: 'Foro', padrao: true, texto: 'Fica eleito o foro da Comarca de {{foro}} para dirimir quaisquer controvérsias oriundas deste contrato, com expressa renúncia a qualquer outro, por mais privilegiado que seja.' },
  ],
};

function cfgDocs() {
  const c = (db.config && db.config.documentos) || {};
  return { ...DOC_PADRAO, ...c, tamanho: { ...DOC_PADRAO.tamanho, ...(c.tamanho || {}) }, clausulas: Array.isArray(c.clausulas) ? c.clausulas : DOC_PADRAO.clausulas };
}
function gravarCfgDocs(parcial) { gravarConfig({ documentos: { ...((db.config && db.config.documentos) || {}), ...parcial } }); }
const documento = (id) => db.documentos.find((d) => d.id === id);

/* ---------- Português: gênero, números e datas ---------- */
const gf = (g, f, m, n) => (g === 'F' ? f : g === 'M' ? m : n);
const minusculaInicial = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const maiusculaInicial = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const caixaAlta = (s) => String(s || '').toLocaleUpperCase('pt-BR');
function estadoCivilTexto(ec, g) {
  const base = { 'Solteiro(a)': ['solteira', 'solteiro'], 'Casado(a)': ['casada', 'casado'], 'Divorciado(a)': ['divorciada', 'divorciado'], 'Separado(a)': ['separada', 'separado'], 'Viúvo(a)': ['viúva', 'viúvo'] }[ec];
  if (ec === 'União estável') return 'em união estável';
  if (!base) return minusculaInicial(ec || '');
  return gf(g, base[0], base[1], ec.toLowerCase());
}
/* Número inteiro por extenso; fem=true para "duas parcelas", "duzentas" etc. */
function numeroExtenso(n, fem = false) {
  n = Math.round(Number(n) || 0);
  let s = extenso(n).replace(/ (de )?reais?$/, '');
  if (n === 0) s = 'zero';
  if (fem) s = s.replace(/\bum\b/g, 'uma').replace(/\bdois\b/g, 'duas').replace(/entos\b/g, 'entas');
  return s;
}
function percentualTexto(p) {
  const n = Number(p) || 0;
  const [int, dec] = String(n).split('.');
  const ext = numeroExtenso(Number(int)) + (dec ? ' vírgula ' + numeroExtenso(Number(dec)) : '');
  return `${String(n).replace('.', ',')}% (${ext} por cento)`;
}
const moedaExtenso = (v) => `${fmtMoeda(v)} (${extenso(round2(v))})`;
const dataLonga = (iso) => (iso ? dataPorExtenso(iso) : FALTA);

const SECCIONAL = { AC: 'do Acre', AL: 'de Alagoas', AP: 'do Amapá', AM: 'do Amazonas', BA: 'da Bahia', CE: 'do Ceará', DF: 'do Distrito Federal', ES: 'do Espírito Santo', GO: 'de Goiás', MA: 'do Maranhão', MT: 'de Mato Grosso', MS: 'de Mato Grosso do Sul', MG: 'de Minas Gerais', PA: 'do Pará', PB: 'da Paraíba', PR: 'do Paraná', PE: 'de Pernambuco', PI: 'do Piauí', RJ: 'do Rio de Janeiro', RN: 'do Rio Grande do Norte', RS: 'do Rio Grande do Sul', RO: 'de Rondônia', RR: 'de Roraima', SC: 'de Santa Catarina', SP: 'de São Paulo', SE: 'de Sergipe', TO: 'do Tocantins' };
function lerOAB(oab) {
  const m = String(oab || '').toUpperCase().match(/([A-Z]{2})\s*[-/:]?\s*(?:N[º°O]?\s*)?([\d.\-]+[A-Z]?)/);
  if (m && SECCIONAL[m[1]]) return { uf: m[1], numero: m[2] };
  const so = String(oab || '').match(/[\d.\-]+/);
  return { uf: '', numero: so ? so[0] : '' };
}

/* ---------- Qualificações ---------- */
function enderecoCliente(c) {
  const rua = [c.endereco, c.numero].filter(Boolean).join(', ') || FALTA;
  return `${rua}${c.complemento ? ', ' + c.complemento : ''}${c.bairro ? ' – ' + c.bairro : ''} – ${c.cidade || FALTA}/${c.uf || FALTA}, CEP: ${c.cep || FALTA}`;
}
function contatoCliente(c) {
  return [c.email && `endereço eletrônico: ${c.email}`, c.telefone && `celular ${fmtTel(c.telefone)}`].filter(Boolean).join(' e ');
}
function qualificacaoCliente(c, completa) {
  const g = c.genero;
  if (c.tipo === 'PJ') {
    return `**${caixaAlta(c.nome)}**, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${fmtDoc(c.doc) || FALTA}, com sede na ${enderecoCliente(c)}${contatoCliente(c) ? ', ' + contatoCliente(c) : ''}.`;
  }
  const partes = [`**${caixaAlta(c.nome || FALTA)}**`, minusculaInicial(c.nacionalidade || '') || FALTA];
  if (completa) partes.push(estadoCivilTexto(c.estado_civil, g) || FALTA);
  partes.push(minusculaInicial(c.profissao || '') || FALTA);
  const cpf = fmtDoc(c.doc) || FALTA;
  partes.push(completa && c.rg
    ? `${gf(g, 'portadora', 'portador', 'portador(a)')} do RG nº ${c.rg} e CPF ${cpf}`
    : `${gf(g, 'inscrita', 'inscrito', 'inscrito(a)')} no CPF sob o nº ${cpf}`);
  partes.push(`${gf(g, 'residente e domiciliada', 'residente e domiciliado', 'residente e domiciliado(a)')} na ${enderecoCliente(c)}`);
  const contato = contatoCliente(c);
  if (contato) partes.push(contato);
  return partes.join(', ') + '.';
}
function enderecoEscritorio(e) {
  return `${e.endereco || FALTA}, CEP: ${e.cep || FALTA}, ${e.cidade || FALTA}/${e.uf || FALTA}`;
}
function qualificacaoAdvogado(u, e) {
  const g = u.genero, oab = lerOAB(u.oab);
  return `**${caixaAlta(u.nome_completo || u.nome)}**, ${minusculaInicial(u.nacionalidade || '') || FALTA}, ${gf(g, 'advogada inscrita', 'advogado inscrito', 'advogado(a) inscrito(a)')} na Ordem dos Advogados do Brasil, seccional ${SECCIONAL[oab.uf] || FALTA}, sob o nº **${oab.numero || FALTA}**, ${gf(g, 'portadora', 'portador', 'portador(a)')} do CPF ${fmtDoc(u.cpf) || FALTA}, ${gf(g, 'estabelecida', 'estabelecido', 'estabelecido(a)')} na ${enderecoEscritorio(e)}`;
}
const juntarComE = (lista) => (lista.length <= 1 ? lista.join('') : lista.slice(0, -1).join('; ') + '; e ' + lista[lista.length - 1]);

/* ---------- Plano de honorários do contrato ---------- */
function parcelasDoPlano(p) {
  if (p.forma === 'avista') return [{ rotulo: 'Parcela única', venc: p.venc_avista, valor: round2(num(p.valor_avista)) }];
  if (p.forma !== 'parcelado') return [];
  const total = num(p.valor_total), entrada = num(p.entrada), n = Math.max(1, Math.round(num(p.parcelas)));
  const vp = round2((total - entrada) / n), lista = [];
  if (entrada) lista.push({ rotulo: 'Entrada', venc: p.venc_entrada || hoje(), valor: round2(entrada) });
  for (let k = 0; k < n; k++) lista.push({ rotulo: `${k + 1}ª parcela`, venc: mesmaDataMesesDepois(p.venc_parcela1, k), valor: k === n - 1 ? round2(total - entrada - vp * (n - 1)) : vp });
  return lista;
}
function textosPlano(p, g) {
  const parcelas = parcelasDoPlano(p);
  const r = { linhaValor: '', linhaPlano: '', descricao: '', mensalidade: '', parcelas };
  const pela = gf(g, 'pela', 'pelo', 'pelo(a)');
  if (p.forma === 'avista') {
    r.linhaValor = `Valor total dos honorários: ${moedaExtenso(num(p.valor_avista))}`;
    r.linhaPlano = `Pagamento em parcela única, com vencimento em ${dataLonga(p.venc_avista)}:`;
    r.descricao = `${moedaExtenso(num(p.valor_avista))}, em parcela única, com vencimento em ${dataLonga(p.venc_avista)}, conforme tabela acima`;
  } else if (p.forma === 'parcelado') {
    const total = num(p.valor_total), entrada = num(p.entrada), n = Math.max(1, Math.round(num(p.parcelas)));
    const so = parcelas.filter((x) => x.rotulo !== 'Entrada');
    const iguais = so.every((x) => x.valor === so[0].valor);
    const dia = diaDe(p.venc_parcela1);
    const primeira = dataPorExtenso(so[0].venc).replace(/^\d+ de /, ''), ultima = dataPorExtenso(so[so.length - 1].venc).replace(/^\d+ de /, '');
    const periodo = n > 1 ? `de ${primeira.replace(/ de \d{4}$/, primeira.slice(-4) === ultima.slice(-4) ? '' : primeira.slice(-8))} a ${ultima}` : `em ${primeira}`;
    r.linhaValor = `Valor total dos honorários: ${moedaExtenso(total)}`;
    r.linhaPlano = (entrada ? `Entrada de ${fmtMoeda(entrada)} e saldo parcelado` : 'Parcelado') + ` em ${n} (${numeroExtenso(n, true)}) ${n > 1 ? 'vezes' : 'vez'}${iguais ? ' iguais' : ''}, com vencimento todo dia ${dia} de cada mês:`;
    const parc = iguais
      ? `${n} (${numeroExtenso(n, true)}) ${n > 1 ? 'parcelas' : 'parcela'} de ${moedaExtenso(so[0].valor)}${n > 1 ? ' cada' : ''}`
      : `${n} (${numeroExtenso(n, true)}) parcelas`;
    r.descricao = entrada
      ? `${moedaExtenso(total)}, sendo ${moedaExtenso(entrada)} de entrada, com vencimento em ${dataLonga(p.venc_entrada || hoje())}, e o saldo em ${parc}, vencendo todo dia ${dia}, ${periodo}, conforme tabela acima`
      : `${moedaExtenso(total)}, em ${parc}, vencendo todo dia ${dia}, ${periodo}, conforme tabela acima`;
  } else if (p.forma === 'exito') {
    r.linhaValor = `Honorários de êxito: ${percentualTexto(p.percentual)} do proveito econômico`;
    r.descricao = `honorários de êxito correspondentes a ${percentualTexto(p.percentual)} do proveito econômico obtido ${pela} CONTRATANTE, devidos quando do recebimento`;
  }
  if (p.tem_mensalidade) {
    const ate = p.fim_mensal ? ` até ${fmtMes(p.fim_mensal)}` : '';
    r.mensalidade = `Mensalidade de ${moedaExtenso(num(p.valor_mensal))}, com vencimento todo dia ${Math.round(num(p.dia_mensal)) || 10}, a partir de ${fmtMes(p.inicio_mensal)}${ate}.`;
    const textoMens = `mensalidade de ${moedaExtenso(num(p.valor_mensal))}, com vencimento todo dia ${Math.round(num(p.dia_mensal)) || 10}, a partir de ${fmtMes(p.inicio_mensal)}${ate}`;
    r.descricao = r.descricao ? `${r.descricao}; e, ainda, ${textoMens}` : textoMens;
    if (!r.linhaValor) r.linhaValor = `Mensalidade: ${moedaExtenso(num(p.valor_mensal))}`;
  }
  if (!r.descricao) r.descricao = 'os honorários de sucumbência, nos termos da cláusula própria';
  return r;
}

/* ---------- Dados de um documento ---------- */
function dadosDocumento(doc) {
  const c = cliente(doc.cliente_id) || {};
  const advs = (doc.advogados || []).map((id) => usuarios().find((u) => u.id === id)).filter(Boolean);
  const e = escritorio(), g = c.genero, proc = doc.processo_id && processo(doc.processo_id);
  const plural = advs.length > 1, todasF = advs.length && advs.every((u) => u.genero === 'F');
  const gAdv = plural ? (todasF ? 'FP' : 'MP') : (advs[0] || {}).genero;
  const pick = (f, m, fp, mp, n) => ({ F: f, M: m, FP: fp, MP: mp }[gAdv] ?? n);
  const local = doc.local || (c.cidade ? `${c.cidade}/${c.uf || FALTA}` : FALTA);
  const v = {
    cliente: c.nome || FALTA, cpf_cliente: fmtDoc(c.doc) || FALTA,
    qualificacao_cliente: qualificacaoCliente(c, true),
    qualificacao_cliente_resumida: qualificacaoCliente(c, false),
    qualificacao_advogados: juntarComE(advs.map((u) => qualificacaoAdvogado(u, e))) || FALTA,
    local_data: `${local}, ${dataLonga(doc.data)}.`,
    local, data: dataLonga(doc.data),
    o_infra_signatario: gf(g, 'a infra-signatária', 'o infra-signatário', 'o(a) infra-signatário(a)'),
    denominado: gf(g, 'denominada', 'denominado', 'denominado(a)'),
    advogados_indicados: pick('a advogada indicada', 'o advogado indicado', 'as advogadas indicadas', 'os advogados indicados', 'o(a) advogado(a) indicado(a)'),
    o_qual_se_denomina: pick('a qual denomina-se', 'o qual denomina-se', 'as quais denominam-se', 'os quais denominam-se', 'o(a) qual denomina-se'),
    OUTORGADO: pick('OUTORGADA', 'OUTORGADO', 'OUTORGADAS', 'OUTORGADOS', 'OUTORGADO(A)'),
    outorgando_lhe: plural ? 'outorgando-lhes' : 'outorgando-lhe',
    lhe: plural ? 'lhes' : 'lhe',
    nomeando_o: pick('nomeando-a como sua bastante procuradora', 'nomeando-o como seu bastante procurador', 'nomeando-as como suas bastantes procuradoras', 'nomeando-os como seus bastantes procuradores', 'nomeando-o(a) como seu(sua) bastante procurador(a)'),
    a: gf(g, 'a', 'o', 'o(a)'), da: gf(g, 'da', 'do', 'do(a)'), 'à': gf(g, 'à', 'ao', 'ao(à)'), pela: gf(g, 'pela', 'pelo', 'pelo(a)'), na: gf(g, 'na', 'no', 'no(a)'),
    foro: c.cidade ? `${c.cidade}/${c.uf || FALTA}` : FALTA,
    processo: proc ? proc.numero || '' : '',
    escritorio: e.nome, cnpj: fmtDoc(e.documento) || FALTA,
  };
  if (doc.contrato) {
    const t = textosPlano(doc.contrato.plano || {}, g);
    const obj = String(doc.contrato.objeto || '').trim();
    v.objeto = obj ? minusculaInicial(obj).replace(/[.;]?$/, '.') : FALTA + '.';
    v.descricao_honorarios = t.descricao;
    v.area = doc.contrato.area || '';
  }
  // O que falta no cadastro para o documento sair completo
  const faltas = [];
  const exigeCli = doc.tipo === 'procuracao' ? ['nome', 'genero', 'nacionalidade', 'estado_civil', 'profissao', 'rg', 'doc', 'endereco', 'cidade', 'uf', 'cep']
    : doc.tipo === 'hipossuficiencia' ? ['nome', 'genero', 'nacionalidade', 'profissao', 'doc', 'endereco', 'cidade', 'uf', 'cep']
      : ['nome', 'genero', 'nacionalidade', 'profissao', 'rg', 'doc', 'endereco', 'cidade', 'uf', 'cep'];
  const ROT = { nome: 'nome', genero: 'gênero', nacionalidade: 'nacionalidade', estado_civil: 'estado civil', profissao: 'profissão', rg: 'RG', doc: 'CPF', endereco: 'endereço', cidade: 'cidade', uf: 'estado', cep: 'CEP' };
  const faltaCli = exigeCli.filter((k) => !c[k] && !(c.tipo === 'PJ' && ['genero', 'nacionalidade', 'estado_civil', 'profissao', 'rg'].includes(k)));
  if (faltaCli.length) faltas.push({ quem: `Cliente (${c.nome || '?'})`, campos: faltaCli.map((k) => ROT[k]), acao: 'editar-cliente', id: c.id });
  if (doc.tipo === 'procuracao') {
    if (!advs.length) faltas.push({ quem: 'Advogados', campos: ['escolha pelo menos um advogado'] });
    for (const u of advs) {
      const f = [!u.nome_completo && 'nome completo', !lerOAB(u.oab).uf && 'OAB com estado (ex.: DF 70.254)', !u.cpf && 'CPF', !u.nacionalidade && 'nacionalidade', !u.genero && 'gênero'].filter(Boolean);
      if (f.length) faltas.push({ quem: `Equipe (${u.nome})`, campos: f, acao: 'editar-usuario', id: u.id });
    }
  }
  const fe = [doc.tipo !== 'hipossuficiencia' && !e.endereco && 'endereço', doc.tipo !== 'hipossuficiencia' && !e.cep && 'CEP', doc.tipo !== 'hipossuficiencia' && !e.cidade && 'cidade', doc.tipo === 'contrato' && !e.documento && 'CNPJ', doc.tipo === 'contrato' && !e.email && 'e-mail', doc.tipo === 'contrato' && !e.telefone && 'telefone'].filter(Boolean);
  if (fe.length) faltas.push({ quem: 'Dados do escritório', campos: fe, acao: 'editar-escritorio' });
  return { v, c, advs, e, faltas };
}

function substituir(texto, v) {
  return String(texto).replace(/\{\{\s*([^{}\s]+)\s*\}\}/g, (m, k) => (k in v ? v[k] : `[?${k}]`));
}
/* "**negrito**" → [{t, b}] */
function trechos(txt) {
  return String(txt).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((p) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? { t: p.slice(2, -2), b: true } : { t: p.replace(/\*\*/g, ''), b: false }));
}

/* ---------- Blocos (estrutura comum ao PDF e ao Word) ---------- */
function blocosAssinaturaCliente(doc, d) {
  const linhas = [doc.assinatura === 'linha' ? { t: '_________________________________________', b: false } : { t: '(assinado digitalmente)', b: false, i: true }];
  linhas.push({ t: caixaAlta(d.c.nome || 'CLIENTE'), b: true });
  linhas.push({ t: `${d.c.tipo === 'PJ' ? 'CNPJ' : 'CPF'} ${fmtDoc(d.c.doc) || FALTA}`, b: false });
  return { t: 'assinaturas', blocos: [linhas] };
}
function blocosTexto(doc, d) {
  const cfg = cfgDocs();
  const texto = doc.texto_final != null ? doc.texto_final : substituir(cfg[doc.tipo] || '', d.v);
  return texto.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()).map((l) => {
    if (l.trim() === '[[assinatura_cliente]]') return blocosAssinaturaCliente(doc, d);
    if (l.startsWith('# ')) return { t: 'titulo', txt: l.slice(2) };
    if (l.startsWith('>> ')) return { t: 'direita', txt: l.slice(3) };
    if (l.startsWith('^^ ')) return { t: 'centro', txt: l.slice(3) };
    return { t: 'paragrafo', txt: l };
  });
}
function blocosContrato(doc, d) {
  const cfg = cfgDocs(), c = d.c, e = d.e, k = doc.contrato || {}, p = k.plano || {};
  const t = textosPlano(p, c.genero);
  const escolhidas = (k.clausulas || []).map((id) => cfg.clausulas.find((x) => x.id === id)).filter(Boolean);
  const numero = {};
  escolhidas.forEach((cl, i) => { numero[cl.id] = i + 1; });
  const v = { ...d.v };
  for (const cl of cfg.clausulas) v['clausula:' + cl.id] = numero[cl.id] ? String(numero[cl.id]) : FALTA;
  const b = [];
  b.push({ t: 'titulo_contrato', linhas: ['CONTRATO DE HONORÁRIOS ADVOCATÍCIOS', 'E PRESTAÇÃO DE SERVIÇOS'] });
  b.push({ t: 'secao', txt: 'AS PARTES' });
  const cidadeCep = (cid, uf, cep) => [cid && `${cid}/${uf || FALTA}`, cep && `CEP ${cep}`].filter(Boolean).join(' — ');
  b.push({ t: 'partes', colunas: [
    { titulo: 'CONTRATANTE', linhas: [['Nome', c.nome], ['Nacionalidade', maiusculaInicial(c.nacionalidade || '')], ['Profissão', c.profissao], ['RG', c.rg], [c.tipo === 'PJ' ? 'CNPJ' : 'CPF', fmtDoc(c.doc)], ['Endereço', [c.endereco, c.numero].filter(Boolean).join(', ') + (c.complemento ? ', ' + c.complemento : '') + (c.bairro ? ' – ' + c.bairro : '')], ['Cidade/CEP', cidadeCep(c.cidade, c.uf, c.cep)], ['E-mail', c.email], ['Celular', c.telefone ? fmtTel(c.telefone) : '']] },
    { titulo: 'CONTRATADA', linhas: [['Nome', e.nome], ['CNPJ', fmtDoc(e.documento)], ['Endereço', e.endereco], ['Cidade/CEP', cidadeCep(e.cidade, e.uf, e.cep)], ['E-mail', e.email], ['Celular', e.telefone ? fmtTel(e.telefone) : '']] },
  ] });
  b.push({ t: 'secao', txt: 'OBJETO DO CONTRATO' });
  b.push({ t: 'caixa', rotulo: 'Serviço contratado:', txt: [k.area, maiusculaInicial(String(k.objeto || '').trim())].filter(Boolean).join(' — ') });
  b.push({ t: 'secao', txt: 'HONORÁRIOS E PLANO DE PAGAMENTO' });
  if (t.linhaValor) b.push({ t: 'valor', txt: t.linhaValor });
  if (t.linhaPlano) b.push({ t: 'paragrafo_simples', txt: t.linhaPlano });
  if (t.parcelas.length) b.push({ t: 'parcelas', linhas: t.parcelas.map((x) => [x.rotulo, dataLonga(x.venc), fmtMoeda(x.valor)]), total: fmtMoeda(t.parcelas.reduce((s, x) => s + x.valor, 0)) });
  if (t.mensalidade) b.push({ t: 'paragrafo_simples', txt: t.mensalidade });
  if (cfg.aviso_texto && cfg.aviso_texto.trim()) b.push({ t: 'aviso', titulo: substituir(cfg.aviso_titulo || '', v), txt: substituir(cfg.aviso_texto, v) });
  b.push({ t: 'secao', txt: 'DISPOSIÇÕES CONTRATUAIS' });
  escolhidas.forEach((cl, i) => b.push({ t: 'clausula', n: i + 1, titulo: cl.titulo, paragrafos: substituir(cl.texto, v).split('\n').filter((x) => x.trim()) }));
  if (cfg.encerramento) b.push({ t: 'paragrafo', txt: substituir(cfg.encerramento, v) });
  b.push({ t: 'secao', txt: 'ASSINATURAS' });
  b.push({ t: 'direita', txt: d.v.local_data });
  const ass = doc.assinatura === 'linha' ? { t: '_________________________________________', b: false } : { t: '(assinatura digital)', b: false, i: true };
  b.push({ t: 'assinaturas', blocos: [
    [ass, { t: caixaAlta(c.nome || 'CLIENTE'), b: true }, { t: 'CONTRATANTE', b: true }, { t: `${c.tipo === 'PJ' ? 'CNPJ' : 'CPF'} ${fmtDoc(c.doc) || FALTA}`, b: true }],
    [ass, { t: caixaAlta(e.nome), b: true }, { t: 'CONTRATADA', b: true }, { t: `CNPJ ${fmtDoc(e.documento) || FALTA}`, b: true }],
  ] });
  return b;
}
const blocosDoc = (doc, d) => (doc.tipo === 'contrato' ? blocosContrato(doc, d) : blocosTexto(doc, d));

/* ---------- HTML (prévia na tela e impressão em PDF) ---------- */
const htmlTrechos = (txt) => trechos(txt).map((r) => (r.b ? `<strong>${esc(r.t)}</strong>` : esc(r.t))).join('');
function htmlBloco(b) {
  switch (b.t) {
    case 'titulo': return `<p class="dc-titulo">${htmlTrechos(b.txt)}</p>`;
    case 'direita': return `<p class="dc-direita">${htmlTrechos(b.txt)}</p>`;
    case 'centro': return `<p class="dc-centro">${htmlTrechos(b.txt)}</p>`;
    case 'paragrafo': return `<p class="dc-par">${htmlTrechos(b.txt)}</p>`;
    case 'paragrafo_simples': return `<p class="dc-simples">${htmlTrechos(b.txt)}</p>`;
    case 'assinaturas': return `<div class="dc-assinaturas">${b.blocos.map((l) => `<div class="dc-ass">${l.map((x) => `<span class="${x.b ? 'b' : ''} ${x.i ? 'i' : ''}">${esc(x.t)}</span>`).join('')}</div>`).join('')}</div>`;
    case 'titulo_contrato': return `<div class="dc-tcontrato">${b.linhas.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;
    case 'secao': return `<div class="dc-secao">${esc(b.txt)}</div>`;
    case 'partes': return `<div class="dc-partes">${b.colunas.map((col) => `<div class="dc-parte"><div class="dc-parte-t">${esc(col.titulo)}</div>${col.linhas.map(([r, v]) => `<div><strong>${esc(r)}:</strong> ${esc(v || '')}</div>`).join('')}</div>`).join('')}</div>`;
    case 'caixa': return `<div class="dc-caixa"><strong>${esc(b.rotulo)}</strong> ${esc(b.txt)}</div>`;
    case 'valor': return `<p class="dc-valor">${esc(b.txt).replace(/^([^:]+:)/, '<strong>$1</strong>')}</p>`;
    case 'parcelas': return `<table class="dc-tparcelas"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="dir">Valor</th></tr></thead><tbody>${b.linhas.map((l) => `<tr><td class="ctr">${esc(l[0])}</td><td>${esc(l[1])}</td><td class="dir"><strong>${esc(l[2])}</strong></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2" class="dir"><strong>TOTAL</strong></td><td class="dir tot"><strong>${esc(b.total)}</strong></td></tr></tfoot></table>`;
    case 'aviso': return `<div class="dc-aviso"><strong>${esc(b.titulo)}</strong><br>${esc(b.txt)}</div>`;
    case 'clausula': return `<div class="dc-cl"><div class="dc-cl-n">Cl. ${b.n}</div><div class="dc-cl-c"><div class="dc-cl-t">${esc(b.titulo)}</div>${b.paragrafos.map((x) => `<p>${htmlTrechos(x)}</p>`).join('')}</div></div>`;
    default: return '';
  }
}
function htmlDocumento(doc, d) {
  const cfg = cfgDocs();
  const tam = doc.tipo === 'contrato' ? 10 : cfg.tamanho[doc.tipo] || 11;
  return `<div class="doc-folha tipo-${esc(doc.tipo)}" style="--tam:${tam}pt">
    <table class="doc-pagina">
      <thead><tr><td><div class="doc-cab"><img src="modelos/cabecalho.jpg" alt=""></div></td></tr></thead>
      <tfoot><tr><td><div class="doc-rod">${cfg.rodape.map((l, i) => `<div class="${i === 1 ? 'i' : ''}">${esc(l)}</div>`).join('')}</div></td></tr></tfoot>
      <tbody><tr><td><div class="doc-corpo">${blocosDoc(doc, d).map(htmlBloco).join('')}</div></td></tr></tbody>
    </table>
  </div>`;
}

/* ---------- Word (.docx) ---------- */
const X = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONTE = 'Century Gothic';
function wRun(t, o = {}) {
  const sz = Math.round((o.sz || 10) * 2);
  return `<w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}"/>${o.b ? '<w:b/><w:bCs/>' : ''}${o.i ? '<w:i/><w:iCs/>' : ''}${o.cor ? `<w:color w:val="${o.cor}"/>` : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
}
const wRuns = (txt, o = {}) => trechos(txt).map((r) => wRun(r.t, { ...o, b: o.b || r.b })).join('');
function wPar(conteudo, o = {}) {
  const jc = o.jc || 'both', linha = o.linha || 240;
  return `<w:p><w:pPr>${o.estilo || ''}${o.junto ? '<w:keepNext/>' : ''}<w:spacing w:before="${o.antes || 0}" w:after="${o.depois ?? 120}" w:line="${linha}" w:lineRule="auto"/>${o.ind || ''}<w:jc w:val="${jc}"/></w:pPr>${conteudo}</w:p>`;
}
const LARGURA = 9072; // A4 menos as margens do timbrado
function wCelula(paras, o = {}) {
  const bordas = o.bordas || '';
  return `<w:tc><w:tcPr><w:tcW w:w="${o.w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${bordas}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}<w:tcMar><w:top w:w="${o.mt ?? 80}" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="${o.mb ?? 80}" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar><w:vAlign w:val="${o.va || 'center'}"/></w:tcPr>${paras || wPar('', { depois: 0 })}</w:tc>`;
}
function wTabela(larguras, linhas, o = {}) {
  const borda = o.borda ? `<w:tblBorders><w:top w:val="single" w:sz="4" w:color="${o.borda}"/><w:left w:val="single" w:sz="4" w:color="${o.borda}"/><w:bottom w:val="single" w:sz="4" w:color="${o.borda}"/><w:right w:val="single" w:sz="4" w:color="${o.borda}"/><w:insideH w:val="single" w:sz="4" w:color="${o.borda}"/><w:insideV w:val="single" w:sz="4" w:color="${o.borda}"/></w:tblBorders>`
    : '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
  return `<w:tbl><w:tblPr><w:tblW w:w="${larguras.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${borda}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${larguras.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${linhas.map((l) => `<w:tr>${o.semQuebra ? '<w:trPr><w:cantSplit/></w:trPr>' : ''}${l}</w:tr>`).join('')}</w:tbl>${wPar('', { depois: o.depois ?? 160, junto: o.junto })}`;
}
function wBloco(b, tam) {
  const T = { sz: tam, cor: '333333' };
  switch (b.t) {
    case 'titulo': return wPar(wRuns(b.txt, { ...T, b: true }), { jc: 'center', depois: 240, linha: 360 });
    case 'direita': return wPar(wRuns(b.txt, T), { jc: 'right', antes: 120, depois: 240, linha: 360 });
    case 'centro': return wPar(wRuns(b.txt, T), { jc: 'center', linha: 360 });
    case 'paragrafo': return wPar(wRuns(b.txt, T), { jc: 'both', depois: 160, linha: 360 });
    case 'paragrafo_simples': return wPar(wRuns(b.txt, { sz: 10, cor: COR.texto }), { jc: 'left', depois: 100 });
    case 'assinaturas': return b.blocos.map((l) => wPar('', { depois: 360 }) + l.map((x) => wPar(wRun(x.t, { sz: tam, b: x.b, i: x.i, cor: '333333' }), { jc: 'center', depois: 0 })).join('')).join('');
    case 'titulo_contrato': return b.linhas.map((l, i) => wPar(wRun(l, { sz: 15, b: true, cor: COR.barra }), { jc: 'center', depois: i === b.linhas.length - 1 ? 360 : 0 })).join('');
    case 'secao': return wTabela([LARGURA], [wCelula(wPar(wRun(b.txt, { sz: 10, b: true, cor: 'FFFFFF' }), { jc: 'left', depois: 0, junto: true }), { w: LARGURA, fill: COR.barra, mt: 120, mb: 120 })], { depois: 120, junto: true });
    case 'partes': {
      const metade = (LARGURA - 240) / 2;
      const col = (c) => wPar(wRun(c.titulo, { sz: 9, b: true, cor: COR.barra }), { jc: 'left', depois: 80 }) + c.linhas.map(([r, v]) => wPar(wRun(r + ': ', { sz: 9, b: true, cor: COR.suave }) + wRun(v || '', { sz: 9, cor: COR.suave }), { jc: 'left', depois: 40 })).join('');
      const bordaCel = `<w:tcBorders><w:top w:val="single" w:sz="4" w:color="D9CED4"/><w:left w:val="single" w:sz="4" w:color="D9CED4"/><w:bottom w:val="single" w:sz="4" w:color="D9CED4"/><w:right w:val="single" w:sz="4" w:color="D9CED4"/></w:tcBorders>`;
      return wTabela([metade, 240, metade], [wCelula(col(b.colunas[0]), { w: metade, fill: COR.claro, va: 'top', bordas: bordaCel }) + wCelula('', { w: 240 }) + wCelula(col(b.colunas[1]), { w: metade, fill: COR.claro, va: 'top', bordas: bordaCel })]);
    }
    case 'caixa': return wTabela([LARGURA], [wCelula(wPar(wRun(b.rotulo + ' ', { sz: 9, b: true, cor: COR.barra }) + wRun(b.txt, { sz: 10, cor: COR.texto }), { jc: 'left', depois: 0 }), { w: LARGURA, fill: COR.claro, mt: 140, mb: 140, bordas: '<w:tcBorders><w:top w:val="single" w:sz="4" w:color="D9CED4"/><w:left w:val="single" w:sz="12" w:color="9B8591"/><w:bottom w:val="single" w:sz="4" w:color="D9CED4"/><w:right w:val="single" w:sz="4" w:color="D9CED4"/></w:tcBorders>' })]);
    case 'valor': { const [r, ...resto] = b.txt.split(':'); return wPar(wRun(r + ':', { sz: 10, b: true, cor: COR.texto }) + wRun(resto.join(':'), { sz: 10, b: true, cor: COR.barra }), { jc: 'left', depois: 80 }); }
    case 'parcelas': {
      const L = [1800, 4572, 2700];
      const cab = wCelula(wPar(wRun('Parcela', { sz: 9, b: true, cor: 'FFFFFF' }), { jc: 'center', depois: 0 }), { w: L[0], fill: COR.barra }) + wCelula(wPar(wRun('Vencimento', { sz: 9, b: true, cor: 'FFFFFF' }), { jc: 'left', depois: 0 }), { w: L[1], fill: COR.barra }) + wCelula(wPar(wRun('Valor', { sz: 9, b: true, cor: 'FFFFFF' }), { jc: 'right', depois: 0 }), { w: L[2], fill: COR.barra });
      const linhas = b.linhas.map((l, i) => { const f = i % 2 ? 'FFFFFF' : COR.claro; return wCelula(wPar(wRun(l[0], { sz: 9.5, cor: COR.texto }), { jc: 'center', depois: 0 }), { w: L[0], fill: f }) + wCelula(wPar(wRun(l[1], { sz: 9.5, cor: COR.texto }), { jc: 'left', depois: 0 }), { w: L[1], fill: f }) + wCelula(wPar(wRun(l[2], { sz: 9.5, b: true, cor: COR.texto }), { jc: 'right', depois: 0 }), { w: L[2], fill: f }); });
      const tot = wCelula(wPar(wRun('TOTAL', { sz: 9.5, b: true, cor: COR.texto }), { jc: 'right', depois: 0 }), { w: L[0] + L[1], span: 2, fill: COR.cinza }) + wCelula(wPar(wRun(b.total, { sz: 9.5, b: true, cor: COR.barra }), { jc: 'right', depois: 0 }), { w: L[2], fill: COR.total });
      return wTabela(L, [cab, ...linhas, tot], { borda: 'D9CED4', semQuebra: true });
    }
    case 'aviso': return wTabela([LARGURA], [wCelula(wPar(wRun(b.titulo, { sz: 9, b: true, cor: COR.avisoBorda }), { jc: 'left', depois: 40 }) + wPar(wRun(b.txt, { sz: 9, cor: COR.avisoTexto }), { jc: 'left', depois: 0 }), { w: LARGURA, fill: COR.avisoFundo, mt: 120, mb: 120, bordas: `<w:tcBorders><w:top w:val="single" w:sz="8" w:color="${COR.avisoBorda}"/><w:left w:val="single" w:sz="8" w:color="${COR.avisoBorda}"/><w:bottom w:val="single" w:sz="8" w:color="${COR.avisoBorda}"/><w:right w:val="single" w:sz="8" w:color="${COR.avisoBorda}"/></w:tcBorders>` })]);
    case 'clausula': {
      const L = [900, LARGURA - 900];
      const tit = wCelula(wPar(wRun(`Cl. ${b.n}`, { sz: 9, b: true, cor: 'FFFFFF' }), { jc: 'center', depois: 0, junto: true }), { w: L[0], fill: COR.barra }) + wCelula(wPar(wRun(b.titulo, { sz: 9.5, b: true, cor: COR.texto }), { jc: 'left', depois: 0, junto: true }), { w: L[1], fill: COR.cinza });
      const corpo = wCelula('', { w: L[0] }) + wCelula(b.paragrafos.map((x) => wPar(wRuns(x, { sz: 10, cor: COR.texto }), { jc: 'both', depois: 80, linha: 276 })).join(''), { w: L[1], va: 'top', mt: 120, mb: 120 });
      return wTabela(L, [tit, corpo], { depois: 120 });
    }
    default: return '';
  }
}
function carregarScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) { res(); return; }
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Não foi possível carregar ' + src));
    document.head.appendChild(s);
  });
}
async function gerarWord(doc) {
  const d = dadosDocumento(doc);
  if (!window.JSZip) await carregarScript('vendor/jszip.min.js');
  const resp = await fetch('modelos/timbrado.docx', { cache: 'no-cache' });
  if (!resp.ok) throw new Error('timbrado não encontrado');
  const zip = await JSZip.loadAsync(await resp.arrayBuffer());
  const cfg = cfgDocs();
  const tam = doc.tipo === 'contrato' ? 10 : cfg.tamanho[doc.tipo] || 11;
  const corpo = blocosDoc(doc, d).map((b) => wBloco(b, tam)).join('');
  const docXml = await zip.file('word/document.xml').async('string');
  const ini = docXml.indexOf('<w:body>') + '<w:body>'.length, fimSect = docXml.lastIndexOf('<w:sectPr');
  zip.file('word/document.xml', docXml.slice(0, ini) + corpo + docXml.slice(fimSect));
  // Rodapé: as duas primeiras linhas de texto recebem o rodapé configurado.
  for (const nome of Object.keys(zip.files).filter((n) => /^word\/footer\d*\.xml$/.test(n))) {
    let k = 0;
    const xml = (await zip.file(nome).async('string')).replace(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g, (m, txt) => (k < 2 && txt.trim() && !/Página/.test(txt) ? `<w:t xml:space="preserve">${X(cfg.rodape[k++] || '')}</w:t>` : m));
    zip.file(nome, xml);
  }
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nomeArquivoSemAcento(doc, d)}.docx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const nomeArquivoDoc = (doc, d) => `${DOC_TIPOS[doc.tipo]} - ${d.c.nome || 'cliente'}`.replace(/[\\/:*?"<>|]/g, '');
/* Nome do arquivo baixado sem acentos (alguns navegadores descartam nomes acentuados). */
const nomeArquivoSemAcento = (doc, d) => nomeArquivoDoc(doc, d).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function imprimirDocumento(doc) {
  const d = dadosDocumento(doc);
  const tituloAntigo = document.title;
  document.title = nomeArquivoDoc(doc, d); // vira o nome sugerido do PDF
  const img = document.querySelector('.doc-folha img');
  const imprimir = () => { window.print(); setTimeout(() => { document.title = tituloAntigo; }, 1000); };
  if (img && !img.complete) img.onload = imprimir; else imprimir();
}

/* ---------- Telas ---------- */
const filtroDocs = { cliente: '' };
function listaDocsHTML(lista, mostrarCliente = true) {
  if (!lista.length) return '<p class="vazio">Nenhum documento gerado.</p>';
  return `<div class="lista-cartao">${lista.map((doc) => {
    const c = cliente(doc.cliente_id);
    return `<a class="linha-item" href="#/documento/${esc(doc.id)}">
      <span><span class="li-titulo">${esc(DOC_TIPOS[doc.tipo] || doc.tipo)}${mostrarCliente && c ? ' · ' + esc(c.nome) : ''}</span>
      <span class="li-sub">${esc(fmtData(doc.data))} · por ${esc(nomeUsuario(doc.por) || '')}${doc.contrato && doc.contrato.area ? ' · ' + esc(doc.contrato.area) : ''}${doc.financeiro_lancado ? ' · parcelas lançadas no Financeiro' : ''}</span></span>
      <span class="li-dir">Abrir →</span></a>`;
  }).join('')}</div>`;
}
const botoesNovoDoc = (clienteId = '') => Object.entries(DOC_TIPOS).map(([t, n]) => `<button type="button" class="btn ${t === 'contrato' ? '' : 'btn-sec'} btn-pq" data-acao="doc-novo" data-tipo="${t}" data-cliente="${esc(clienteId)}">+ ${esc(n)}</button>`).join('');

function vDocumentos(aba) {
  const abas = `<nav class="abas"><a href="#/documentos" class="${aba ? '' : 'ativo'}">Documentos gerados</a><a href="#/documentos/modelos" class="${aba === 'modelos' ? 'ativo' : ''}">Modelos e cláusulas</a></nav>`;
  if (aba === 'modelos') return `<div class="cabecalho"><h1>Documentos</h1></div>${abas}${vModelos()}`;
  let lista = db.documentos.slice().sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''));
  if (filtroDocs.cliente) lista = lista.filter((d) => d.cliente_id === filtroDocs.cliente);
  return `
  <div class="cabecalho"><h1>Documentos</h1><div class="acoes">${botoesNovoDoc()}</div></div>
  ${abas}
  <div class="chips"><select data-acao-docs="cliente" aria-label="Cliente"><option value="">Todos os clientes</option>${opcoesClientes().map(([v, n]) => `<option value="${esc(v)}" ${filtroDocs.cliente === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  ${listaDocsHTML(lista)}`;
}

function vDocumento(id) {
  const doc = documento(id);
  if (!doc) return naoEncontrado('Documento');
  const d = dadosDocumento(doc);
  const c = d.c;
  return `
  <div class="nao-imprimir">
    <p class="migalha"><a href="#/documentos">Documentos</a> /${c.id ? ` <a href="#/clientes/${esc(c.id)}">${esc(c.nome)}</a> /` : ''}</p>
    <div class="cabecalho"><h1>${esc(DOC_TIPOS[doc.tipo])}</h1>
      <div class="acoes">
        <button type="button" class="btn" data-acao="doc-pdf" data-id="${esc(doc.id)}">Salvar em PDF</button>
        <button type="button" class="btn btn-sec" data-acao="doc-word" data-id="${esc(doc.id)}">Baixar Word</button>
        <button type="button" class="btn btn-sec" data-acao="doc-editar" data-id="${esc(doc.id)}">Editar dados</button>
        ${doc.tipo !== 'contrato' ? `<button type="button" class="btn btn-sec" data-acao="doc-ajustar" data-id="${esc(doc.id)}">Ajustar texto</button>` : ''}
      </div></div>
    ${d.faltas.length ? `<div class="faixa-google"><span><strong>Faltam dados no cadastro</strong> (aparecem como “${FALTA}” no documento):<br>${d.faltas.map((f) => `${esc(f.quem)}: ${esc(f.campos.join(', '))}${f.acao ? ` · <button type="button" class="btn-link" data-acao="${f.acao}" ${f.id ? `data-id="${esc(f.id)}"` : ''}>completar</button>` : ''}`).join('<br>')}</span></div>` : ''}
    ${doc.texto_final != null ? '<p class="dica">Este documento tem texto ajustado à mão; mudanças no cadastro não alteram mais o texto. <button type="button" class="btn-link" data-acao="doc-restaurar-texto" data-id="' + esc(doc.id) + '">Voltar ao texto do modelo</button></p>' : ''}
    ${doc.financeiro_lancado ? `<p class="dica">As parcelas deste contrato foram lançadas no Financeiro em ${esc(fmtData(doc.financeiro_lancado.slice(0, 10)))}.</p>` : ''}
    <p class="dica">“Salvar em PDF” abre a janela de impressão: escolha <strong>Salvar como PDF</strong> como destino. O timbrado sai em todas as páginas.</p>
  </div>
  ${htmlDocumento(doc, d)}
  <div class="nao-imprimir" style="margin-top:20px"><button type="button" class="btn-link perigo" data-acao="doc-excluir" data-id="${esc(doc.id)}">Excluir este documento</button></div>`;
}

function secaoDocsCliente(c) {
  const lista = db.documentos.filter((d) => d.cliente_id === c.id).sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''));
  return `<section class="cartao">
    <div class="cab-cartao"><h2>Documentos</h2><span class="acoes">${botoesNovoDoc(c.id)}</span></div>
    ${listaDocsHTML(lista.slice(0, 6), false)}
  </section>`;
}

/* ---------- Modelos e cláusulas ---------- */
const AJUDA_CAMPOS = `
  <details class="ajuda-campos"><summary>Como escrever os modelos (campos disponíveis)</summary>
  <p><strong>Formato das linhas:</strong> cada linha é um parágrafo. <code># texto</code> título centralizado · <code>&gt;&gt; texto</code> alinhado à direita · <code>^^ texto</code> centralizado · <code>**texto**</code> negrito · <code>[[assinatura_cliente]]</code> bloco de assinatura do cliente.</p>
  <p><strong>Dados do cliente:</strong> <code>{{qualificacao_cliente}}</code> (completa: nacionalidade, estado civil, profissão, RG, CPF, endereço e contato) · <code>{{qualificacao_cliente_resumida}}</code> (sem estado civil e RG) · <code>{{cliente}}</code> · <code>{{cpf_cliente}}</code></p>
  <p><strong>Advogados escolhidos:</strong> <code>{{qualificacao_advogados}}</code> · <code>{{OUTORGADO}}</code> (OUTORGADA/OUTORGADO/OUTORGADAS/OUTORGADOS) · <code>{{advogados_indicados}}</code> · <code>{{o_qual_se_denomina}}</code> · <code>{{outorgando_lhe}}</code> · <code>{{nomeando_o}}</code> · <code>{{lhe}}</code></p>
  <p><strong>Gênero do cliente:</strong> <code>{{a}}</code> (a/o) · <code>{{da}}</code> (da/do) · <code>{{à}}</code> (à/ao) · <code>{{pela}}</code> · <code>{{na}}</code> · <code>{{o_infra_signatario}}</code> · <code>{{denominado}}</code></p>
  <p><strong>Outros:</strong> <code>{{local_data}}</code> (cidade/UF do cliente e data por extenso) · <code>{{foro}}</code> (cidade/UF do cliente) · <code>{{processo}}</code> · <code>{{escritorio}}</code> · <code>{{cnpj}}</code></p>
  <p><strong>Só no contrato:</strong> <code>{{objeto}}</code> · <code>{{descricao_honorarios}}</code> (valor, parcelas e datas por extenso) · <code>{{area}}</code> · <code>{{clausula:honorarios}}</code> (número que a cláusula recebeu no contrato; troque “honorarios” pelo código de outra cláusula)</p>
  </details>`;
function vModelos() {
  const cfg = cfgDocs();
  const prev = (txt) => esc(String(txt).split('\n').slice(0, 3).join(' ⏎ ')).slice(0, 260) + '…';
  return `
  ${AJUDA_CAMPOS}
  <section class="cartao">
    <h2>Textos dos documentos</h2>
    <div class="lista-cartao">
      ${[['procuracao', 'Procuração'], ['hipossuficiencia', 'Declaração de hipossuficiência']].map(([k, n]) => `<div class="lanc"><button type="button" class="lanc-corpo" data-acao="mod-editar" data-chave="${k}"><span class="li-titulo">${n}</span><span class="li-sub">${prev(cfg[k])}</span></button><span class="li-sub">fonte ${String(cfg.tamanho[k]).replace('.', ',')} pt</span><button type="button" class="btn btn-sec btn-pq" data-acao="mod-editar" data-chave="${k}">Editar</button></div>`).join('')}
      <div class="lanc"><button type="button" class="lanc-corpo" data-acao="mod-contrato"><span class="li-titulo">Contrato: aviso e encerramento</span><span class="li-sub">${esc(cfg.aviso_titulo)} · ${esc(cfg.encerramento.slice(0, 80))}…</span></button><span></span><button type="button" class="btn btn-sec btn-pq" data-acao="mod-contrato">Editar</button></div>
      <div class="lanc"><button type="button" class="lanc-corpo" data-acao="mod-rodape"><span class="li-titulo">Rodapé do timbrado</span><span class="li-sub">${esc(cfg.rodape.join(' · '))}</span></button><span></span><button type="button" class="btn btn-sec btn-pq" data-acao="mod-rodape">Editar</button></div>
    </div>
  </section>
  <section class="cartao">
    <div class="cab-cartao"><h2>Cláusulas do contrato</h2><button type="button" class="btn btn-pq" data-acao="cl-nova">+ Nova cláusula</button></div>
    <p class="dica">As marcadas como “padrão” já vêm selecionadas em cada contrato novo; as outras podem ser incluídas na hora. A ordem abaixo é a ordem no contrato.</p>
    <div class="lista-cartao">${cfg.clausulas.map((cl, i) => `<div class="lanc">
      <button type="button" class="lanc-corpo" data-acao="cl-editar" data-id="${esc(cl.id)}"><span class="li-titulo">${i + 1}. ${esc(cl.titulo)} ${cl.padrao ? '<span class="selo selo-pago">padrão</span>' : '<span class="selo selo-encerrado">opcional</span>'}</span><span class="li-sub">${esc(cl.texto.slice(0, 160))}${cl.texto.length > 160 ? '…' : ''} · código: ${esc(cl.id)}</span></button>
      <span class="acoes"><button type="button" class="btn-link" data-acao="cl-subir" data-id="${esc(cl.id)}" ${i ? '' : 'disabled'} title="Subir">↑</button><button type="button" class="btn-link" data-acao="cl-descer" data-id="${esc(cl.id)}" ${i < cfg.clausulas.length - 1 ? '' : 'disabled'} title="Descer">↓</button></span>
      <button type="button" class="btn btn-sec btn-pq" data-acao="cl-editar" data-id="${esc(cl.id)}">Editar</button></div>`).join('')}</div>
    <p class="dica"><button type="button" class="btn-link" data-acao="mod-restaurar-tudo">Restaurar todos os modelos e cláusulas originais</button></p>
  </section>`;
}
function formModeloTexto(chave) {
  const cfg = cfgDocs();
  abrirForm({
    titulo: 'Modelo: ' + DOC_TIPOS[chave],
    valores: { texto: cfg[chave], tamanho: cfg.tamanho[chave] },
    secoes: [{ campos: [
      { n: 'x', t: 'html', html: AJUDA_CAMPOS },
      { n: 'texto', r: 'Texto do modelo', t: 'textarea', req: true, largo: true, rows: 16, max: 20000 },
      { n: 'tamanho', r: 'Tamanho da letra (pt)', t: 'number', attrs: 'min="8" max="16" step="0.5"' },
    ] }],
    aoSalvar: (d) => { gravarCfgDocs({ [chave]: d.texto, tamanho: { ...cfg.tamanho, [chave]: num(d.tamanho) || DOC_PADRAO.tamanho[chave] } }); },
    excluir: () => { if (!confirm('Voltar ao texto original deste modelo?')) return false; const c = { ...((db.config && db.config.documentos) || {}) }; delete c[chave]; gravarConfig({ documentos: c }); },
  });
  const bt = document.querySelector('[data-acao="excluir-modal"]'); if (bt) bt.textContent = 'Restaurar original';
}
function formModeloContrato() {
  const cfg = cfgDocs();
  abrirForm({
    titulo: 'Contrato: aviso e encerramento', valores: cfg,
    secoes: [{ campos: [
      { n: 'aviso_titulo', r: 'Título do quadro de aviso', largo: true },
      { n: 'aviso_texto', r: 'Texto do quadro de aviso', dica: '(deixe vazio para não mostrar o quadro)', t: 'textarea', largo: true, rows: 3, max: 2000 },
      { n: 'encerramento', r: 'Parágrafo de encerramento', t: 'textarea', largo: true, rows: 3, max: 2000 },
    ] }],
    aoSalvar: (d) => { gravarCfgDocs({ aviso_titulo: d.aviso_titulo, aviso_texto: d.aviso_texto || '', encerramento: d.encerramento }); },
  });
}
function formRodape() {
  const cfg = cfgDocs();
  abrirForm({
    titulo: 'Rodapé do timbrado', valores: { l1: cfg.rodape[0], l2: cfg.rodape[1] },
    secoes: [{ campos: [{ n: 'l1', r: '1ª linha', largo: true }, { n: 'l2', r: '2ª linha', largo: true }, { n: 'x', t: 'nota', r: 'O número da página entra sozinho. O cabeçalho com o logo vem do arquivo de timbrado do escritório.' }] }],
    aoSalvar: (d) => { gravarCfgDocs({ rodape: [d.l1 || '', d.l2 || ''] }); },
  });
}
function formClausula(id) {
  const cfg = cfgDocs();
  const lista = cfg.clausulas.map((c) => ({ ...c }));
  const cl = id ? lista.find((x) => x.id === id) : null;
  abrirForm({
    titulo: cl ? 'Editar cláusula' : 'Nova cláusula',
    valores: cl || { padrao: false },
    secoes: [{ campos: [
      { n: 'titulo', r: 'Título', req: true, largo: true, attrs: 'maxlength="120"' },
      { n: 'texto', r: 'Texto', dica: '(cada linha vira um parágrafo; use {{a}} CONTRATANTE, {{da}} CONTRATANTE, {{foro}}, {{objeto}}… veja a ajuda na tela de modelos)', t: 'textarea', req: true, largo: true, rows: 8, max: 10000 },
      { n: 'padrao', r: 'Padrão (já vem marcada em todo contrato novo)', t: 'checkbox' },
    ] }],
    aoSalvar: (d) => {
      const dados = { titulo: d.titulo, texto: d.texto, padrao: d.padrao === '1' };
      if (cl) Object.assign(cl, dados);
      else lista.push({ id: normal(d.titulo).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) + '_' + uid().slice(-4), ...dados });
      gravarCfgDocs({ clausulas: lista });
    },
    excluir: cl ? () => { if (!confirm(`Excluir a cláusula “${cl.titulo}”? Contratos já gerados com ela deixam de mostrá-la.`)) return false; gravarCfgDocs({ clausulas: lista.filter((x) => x.id !== cl.id) }); } : null,
  });
}
function moverClausula(id, delta) {
  const lista = cfgDocs().clausulas.map((c) => ({ ...c }));
  const i = lista.findIndex((x) => x.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  gravarCfgDocs({ clausulas: lista }); salvar(); render();
}

/* ---------- Gerar / editar documento ---------- */
function formDocumento(tipo, clienteId, docId) {
  if (!db.clientes.length) { toast('Cadastre um cliente primeiro.'); return; }
  const doc = docId ? documento(docId) : null;
  tipo = doc ? doc.tipo : tipo;
  const cfg = cfgDocs();
  const advs = usuarios().filter((u) => u.ativo !== false || (doc && (doc.advogados || []).includes(u.id)));
  const k = (doc && doc.contrato) || {};
  const valores = doc
    ? { cliente_id: doc.cliente_id, processo_id: doc.processo_id, data: doc.data, local: doc.local, assinatura: doc.assinatura, area: k.area, objeto: k.objeto, lancar: !doc.financeiro_lancado && !!k.lancar, ...(k.plano || {}),
      ...Object.fromEntries(advs.map((u) => ['adv_' + u.id, (doc.advogados || []).includes(u.id)])),
      ...Object.fromEntries(cfg.clausulas.map((cl) => ['cl_' + cl.id, (k.clausulas || []).includes(cl.id)])) }
    : { cliente_id: clienteId || '', data: hoje(), assinatura: 'digital', lancar: true, ...valoresPlanoPadrao(),
      ...Object.fromEntries(advs.map((u) => ['adv_' + u.id, u.id === usuarioAtual])),
      ...Object.fromEntries(cfg.clausulas.map((cl) => ['cl_' + cl.id, !!cl.padrao])) };
  const secoes = [
    { campos: [
      { n: 'cliente_id', r: 'Cliente', t: 'select', req: true, op: opcoesClientes() },
      { n: 'processo_id', r: 'Processo', dica: '(opcional)', t: 'select', vazio: 'Sem processo específico', op: opcoesProcessos() },
      { n: 'data', r: 'Data do documento', t: 'date', req: true },
      { n: 'local', r: 'Cidade/UF da assinatura', dica: '(vazio = cidade do cliente)', attrs: 'maxlength="80" placeholder="Cidade e estado do cadastro do cliente"' },
      { n: 'assinatura', r: 'Assinatura', t: 'select', vazio: false, op: [['digital', '(assinado digitalmente)'], ['linha', 'Linha para assinar à mão']] },
    ] },
  ];
  if (tipo !== 'hipossuficiencia') {
    secoes.push({ legenda: tipo === 'procuracao' ? 'Advogados outorgados' : 'Advogados responsáveis', campos: advs.length
      ? advs.map((u) => ({ n: 'adv_' + u.id, r: `${u.nome_completo || u.nome}${u.oab ? ' · OAB ' + u.oab : ''}`, t: 'checkbox' }))
      : [{ n: 'x', t: 'nota', r: 'Cadastre os advogados em Dados → Equipe.' }] });
  }
  if (tipo === 'contrato') {
    secoes.push({ legenda: 'Objeto do contrato', campos: [
      { n: 'area', r: 'Área', t: 'select', op: AREAS },
      { n: 'objeto', r: 'Objetivo do contrato (o que o escritório vai fazer)', dica: '(comece com um verbo; entra na cláusula: “A CONTRATADA obriga-se… a …”)', t: 'textarea', req: true, largo: true, rows: 3, max: 2000 },
    ] });
    secoes.push(...secoesPlanoHonorarios().map((s) => ({ ...s, campos: s.campos.filter((c) => c.n !== 'ja_pago' && c.n !== 'nota_exito') })));
    secoes.push({ legenda: 'Cláusulas', campos: cfg.clausulas.map((cl) => ({ n: 'cl_' + cl.id, r: cl.titulo + (cl.padrao ? '' : ' (opcional)'), t: 'checkbox' })) });
    secoes.push({ legenda: 'Financeiro', campos: doc && doc.financeiro_lancado
      ? [{ n: 'x', t: 'nota', r: `As parcelas já foram lançadas no Financeiro em ${fmtData(doc.financeiro_lancado.slice(0, 10))}. Mudanças no plano aqui alteram só o contrato; ajuste o Financeiro, se precisar, na aba Financeiro.` }]
      : [{ n: 'lancar', r: 'Lançar os honorários no Financeiro ao gerar o contrato', t: 'checkbox' }] });
  }
  abrirForm({
    titulo: (doc ? 'Editar ' : 'Gerar ') + DOC_TIPOS[tipo].toLowerCase(),
    valores, secoes,
    aoSalvar: (d) => {
      const advSel = advs.filter((u) => d['adv_' + u.id] === '1').map((u) => u.id);
      if (tipo === 'procuracao' && !advSel.length) { alert('Escolha pelo menos um advogado.'); return false; }
      const novo = doc || { id: uid(), tipo, criado_em: agoraISO(), por: usuarioAtual };
      Object.assign(novo, { cliente_id: d.cliente_id, processo_id: d.processo_id || '', data: d.data, local: (d.local || '').trim(), assinatura: d.assinatura, advogados: advSel });
      if (tipo === 'contrato') {
        const plano = {};
        for (const s of secoesPlanoHonorarios()) for (const c of s.campos) if (c.n in d) plano[c.n] = d[c.n];
        const clausulas = cfg.clausulas.filter((cl) => d['cl_' + cl.id] === '1').map((cl) => cl.id);
        novo.contrato = { area: d.area || '', objeto: d.objeto, plano, clausulas, lancar: d.lancar === '1' };
        if (!novo.financeiro_lancado && d.lancar === '1') {
          const erro = lancarHonorarios({ ...plano, cliente_id: d.cliente_id, processo_id: d.processo_id || '', observacoes: 'Contrato de honorários de ' + fmtData(d.data) }, { documento_id: novo.id });
          if (erro) { alert(erro); return false; }
          novo.financeiro_lancado = agoraISO();
        }
      }
      tocar(novo);
      if (!doc) { db.documentos.push(novo); setTimeout(() => { location.hash = '#/documento/' + novo.id; }); }
    },
  });
}
function formAjustarTexto(id) {
  const doc = documento(id); if (!doc) return;
  const d = dadosDocumento(doc);
  abrirForm({
    titulo: 'Ajustar texto deste documento',
    valores: { texto: doc.texto_final != null ? doc.texto_final : substituir(cfgDocs()[doc.tipo], d.v) },
    secoes: [{ campos: [
      { n: 'x', t: 'nota', r: 'Mude só o que for preciso neste documento. O modelo continua igual para os próximos. Mantenha a linha [[assinatura_cliente]] para o bloco de assinatura.' },
      { n: 'texto', r: 'Texto', t: 'textarea', req: true, largo: true, rows: 18, max: 30000 },
    ] }],
    aoSalvar: (dd) => { doc.texto_final = dd.texto; tocar(doc); },
  });
}

/* ---------- Ações (chamadas pelo index.html) ---------- */
function acaoDocumentos(acao, b, id) {
  switch (acao) {
    case 'doc-novo': formDocumento(b.dataset.tipo, b.dataset.cliente); return true;
    case 'doc-editar': formDocumento(null, null, id); return true;
    case 'doc-ajustar': formAjustarTexto(id); return true;
    case 'doc-restaurar-texto': { const doc = documento(id); if (doc && confirm('Descartar o texto ajustado e voltar ao texto do modelo, preenchido com o cadastro?')) { delete doc.texto_final; tocar(doc); salvar(); render(); } return true; }
    case 'doc-pdf': { const doc = documento(id); if (doc) imprimirDocumento(doc); return true; }
    case 'doc-word': { const doc = documento(id); if (doc) { toast('Gerando o Word…'); gerarWord(doc).catch((e) => { console.error(e); alert('Não foi possível gerar o Word: ' + e.message); }); } return true; }
    case 'doc-excluir': {
      const doc = documento(id); if (!doc) return true;
      if (!confirm(`Excluir este documento?${doc.financeiro_lancado ? ' As parcelas lançadas no Financeiro continuam lá.' : ''}`)) return true;
      db.documentos = db.documentos.filter((x) => x.id !== id); anotarExclusao(id); salvar(); location.hash = '#/documentos'; toast('Documento excluído.');
      return true;
    }
    case 'mod-editar': formModeloTexto(b.dataset.chave); return true;
    case 'mod-contrato': formModeloContrato(); return true;
    case 'mod-rodape': formRodape(); return true;
    case 'mod-restaurar-tudo': if (confirm('Restaurar todos os textos, cláusulas e o rodapé originais? As mudanças feitas nos modelos serão perdidas.')) { gravarConfig({ documentos: {} }); salvar(); render(); toast('Modelos restaurados.'); } return true;
    case 'cl-nova': formClausula(); return true;
    case 'cl-editar': formClausula(id); return true;
    case 'cl-subir': moverClausula(id, -1); return true;
    case 'cl-descer': moverClausula(id, 1); return true;
    default: return false;
  }
}
