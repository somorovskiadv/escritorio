#!/usr/bin/env node
// Ferramentas do agente de Prazos (usadas pela tarefa agendada; sem dados de clientes aqui).
//
//   node agentes/prazos.mjs recorte <email.txt>          → publicações de um e-mail do Recorte Digital (JSON)
//   node agentes/prazos.mjs djen <resposta.json>          → publicações vindas do DJEN, no mesmo formato (JSON)
//   node agentes/prazos.mjs prazo --publicacao AAAA-MM-DD --dias N [--corridos]
//                                                          → início e data-limite do prazo (JSON)
//   node agentes/prazos.mjs mesclar --atual a.json --novas n.json --execucao e.json [--decididas d.json] [--hoje AAAA-MM-DD]
//                                                          → novo escritorio-dados-agente.json (impresso na saída)
//
// Regras de prazo (CPC): a publicação é o 1º dia útil após a disponibilização (Lei 11.419/2006, art. 4º, § 3º);
// o prazo começa no 1º dia útil seguinte à publicação (CPC, art. 224, § 3º) e conta só dias úteis (art. 219);
// suspende de 20/12 a 20/01 (art. 220). Feriados locais e forenses não entram: o app pede conferência.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';

export const VERSAO_ARQUIVO = 1;
const MAX_EXECUCOES = 30;
const DIAS_GUARDAR = 60;

/* ---------- Datas ---------- */
const z2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getUTCFullYear()}-${z2(d.getUTCMonth() + 1)}-${z2(d.getUTCDate())}`;
export const data = (s) => { const [a, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
export const somaDias = (s, n) => { const d = data(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export function brParaIso(s) { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; }

function pascoa(ano) { // algoritmo de Meeus/Jones/Butcher
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${z2(mes)}-${z2(dia)}`;
}
const cacheFeriados = new Map();
/* Feriados nacionais, Carnaval e Sexta-feira Santa (dias sem expediente forense em todo o país). */
export function feriadosDoAno(ano) {
  if (cacheFeriados.has(ano)) return cacheFeriados.get(ano);
  const p = pascoa(ano);
  const lista = new Map([
    [`${ano}-01-01`, 'Confraternização Universal'], [`${ano}-04-21`, 'Tiradentes'], [`${ano}-05-01`, 'Dia do Trabalho'],
    [`${ano}-09-07`, 'Independência'], [`${ano}-10-12`, 'Nossa Senhora Aparecida'], [`${ano}-11-02`, 'Finados'],
    [`${ano}-11-15`, 'Proclamação da República'], [`${ano}-11-20`, 'Consciência Negra'], [`${ano}-12-25`, 'Natal'],
    [somaDias(p, -48), 'Carnaval (segunda)'], [somaDias(p, -47), 'Carnaval (terça)'], [somaDias(p, -2), 'Sexta-feira Santa'],
  ]);
  cacheFeriados.set(ano, lista);
  return lista;
}
const feriado = (s) => feriadosDoAno(Number(s.slice(0, 4))).get(s) || '';
export const emRecesso = (s) => { const md = s.slice(5); return md >= '12-20' || md <= '01-20'; };
export const diaUtil = (s) => { const w = data(s).getUTCDay(); return w !== 0 && w !== 6 && !feriado(s); };
export function proximoDiaUtil(s) { let d = somaDias(s, 1); while (!diaUtil(d)) d = somaDias(d, 1); return d; }

/* Calcula o prazo. Informe a data de publicação, ou só a de disponibilização. */
export function calcularPrazo({ publicacao = '', disponibilizacao = '', dias, corridos = false }) {
  const alertas = [];
  const n = Math.round(Number(dias));
  if (!(n > 0)) throw new Error('Informe o número de dias do prazo.');
  const pub = publicacao || (disponibilizacao ? proximoDiaUtil(disponibilizacao) : '');
  if (!pub) throw new Error('Informe a data de publicação ou de disponibilização.');
  if (!publicacao) alertas.push('Data de publicação deduzida: 1º dia útil após a disponibilização.');
  let inicio = proximoDiaUtil(pub);
  const pulados = [];
  if (corridos) {
    let fim = somaDias(pub, n);
    while (!diaUtil(fim)) fim = somaDias(fim, 1);
    alertas.push('Prazo em dias corridos: confira se a contagem se aplica a este caso.');
    return { publicacao: pub, inicio, data_limite: fim, dias: n, contagem: 'corridos', alertas };
  }
  let conta = 0, dia = inicio;
  for (;;) {
    if (diaUtil(dia) && !emRecesso(dia)) { conta++; if (conta === n) break; }
    else if (diaUtil(dia) && emRecesso(dia)) pulados.push(dia);
    dia = somaDias(dia, 1);
  }
  if (emRecesso(inicio)) { let d = inicio; while (!diaUtil(d) || emRecesso(d)) d = somaDias(d, 1); inicio = d; }
  if (pulados.length) alertas.push(`Prazo suspenso no recesso forense (20/12 a 20/01, CPC art. 220): ${pulados.length} dia(s) útil(eis) não contado(s). Em processo criminal o prazo corre no recesso: confira.`);
  const fer = [];
  for (let d = pub; d <= dia; d = somaDias(d, 1)) if (feriado(d)) fer.push(`${d.slice(8)}/${d.slice(5, 7)} (${feriado(d)})`);
  if (fer.length) alertas.push(`Feriados considerados: ${fer.join(', ')}.`);
  alertas.push('Feriados locais e forenses (estaduais, municipais, Justiça Federal) não são considerados: confira no calendário do tribunal.');
  return { publicacao: pub, inicio, data_limite: dia, dias: n, contagem: 'uteis', alertas };
}

/* ---------- Leitura das fontes ---------- */
const limpa = (s) => String(s || '').replace(/[\t ]+/g, ' ').replace(/[ ]{2,}/g, ' ').trim();
export const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const normalTexto = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* E-mail do Recorte Digital (texto simples) → publicações. */
/* OABs citadas num texto: "OAB: 70254 - DF", "OAB: 070254/DF", "(OAB DF070254)". */
export function oabsNoTexto(t) {
  const achadas = new Set();
  const s = String(t || '');
  for (const m of s.matchAll(/OAB\s*:?\s*0*(\d{3,7})\s*[-/]\s*([A-Z]{2})\b/g)) achadas.add(`${m[1]}/${m[2]}`);
  for (const m of s.matchAll(/OAB\s+([A-Z]{2})\s*0*(\d{3,7})\b/g)) achadas.add(`${m[2]}/${m[1]}`);
  return [...achadas];
}
/* Partes do processo citadas na publicação: "POLO ATIVO: X", "POLO PASSIVO: Y"
   ou, na falta, "AUTOR : X", "EXEQUENTE : X", "RÉU : Y" etc. Devolve "A, B × C" (ou só um lado). */
const ROT_ATIVO = 'AUTORA?|REQUERENTE|EXEQUENTE|RECLAMANTE|APELANTE|AGRAVANTE|IMPETRANTE|EMBARGANTE|RECORRENTE|INTERESSAD[OA]';
const ROT_PASSIVO = 'R[ÉE]U|R[ÉE]|REQUERID[OA]|EXECUTAD[OA]|RECLAMAD[OA]|APELAD[OA]|AGRAVAD[OA]|IMPETRAD[OA]|EMBARGAD[OA]|RECORRID[OA]';
export function partesNoTexto(t) {
  const s = String(t || '').replace(/\r/g, '');
  const pega = (re) => [...new Set([...s.matchAll(re)].map((m) => limpa(m[1]).replace(/\s*-\s*(CPF|CNPJ).*$/i, '')).filter((x) => x && x.length < 150))];
  let ativo = pega(/^\s*POLO\s+ATIVO\s*:\s*([^\n]+)/gim);
  let passivo = pega(/^\s*POLO\s+PASSIVO\s*:\s*([^\n]+)/gim);
  if (!ativo.length) ativo = pega(new RegExp(`^\\s*(?:${ROT_ATIVO})\\s*(?:\\(A\\)|\\(S\\))?\\s*:\\s*([^\\n]+)`, 'gim'));
  if (!passivo.length) passivo = pega(new RegExp(`^\\s*(?:${ROT_PASSIVO})\\s*(?:\\(A\\)|\\(S\\))?\\s*:\\s*([^\\n]+)`, 'gim'));
  if (ativo.length && passivo.length) return `${ativo.join(', ')} × ${passivo.join(', ')}`;
  if (ativo.length) return `${ativo.join(', ')} (polo ativo)`;
  if (passivo.length) return `${passivo.join(', ')} (polo passivo)`;
  return '';
}
export function lerRecorte(texto) {
  const t = String(texto || '').replace(/\r/g, '');
  const partes = t.split(/PUBLICA[ÇC][ÃA]O\s+\d+\s*\/\s*\d+/i);
  const oabsDoEmail = oabsNoTexto(partes[0]);
  return partes.slice(1).map((bloco) => {
    const fim = bloco.search(/Total de Publica[çc][õo]es|Essa mensagem foi produzida/i);
    const b = fim > 0 ? bloco.slice(0, fim) : bloco;
    const campo = (rot) => { const m = b.match(new RegExp(rot + '\\s*:\\s*([^\\n]+)', 'i')); return m ? limpa(m[1]) : ''; };
    const fonteM = b.match(/Fonte\s*:\s*([\s\S]*?)\n(?=[A-ZÀ-Ú\/ ]{4,}\s*-|PROCESSO\s*:)/);
    const depoisFonte = fonteM ? b.slice(b.indexOf(fonteM[0]) + fonteM[0].length) : b;
    const tipo = limpa((depoisFonte.match(/^\s*([^\n]+)/) || [])[1]);
    const linkM = b.match(/Acesso ao documento:\s*\n?([\s\S]*?)(?:\nIdentificador|\n\s*\n|$)/i);
    const link = linkM ? linkM[1].replace(/\s+/g, '') : '';
    let corpo = depoisFonte.replace(/^\s*[^\n]+\n/, '').replace(/Acesso ao documento:[\s\S]*$/i, '');
    corpo = limpa(corpo.replace(/\n+/g, ' '));
    return {
      fonte: 'recorte',
      processo: campo('Processo'),
      data_disponibilizacao: brParaIso(campo('Data da Disponibiliza[çc][ãa]o')),
      data_publicacao: brParaIso(campo('Data da Publica[çc][ãa]o')),
      orgao: fonteM ? limpa(fonteM[1].replace(/\n/g, ' ')) : '',
      tipo_ato: tipo,
      texto: corpo,
      link,
      documento: campo('Identificador do documento'),
      partes: partesNoTexto(b),
      oabs: oabsDoEmail.length ? oabsDoEmail : oabsNoTexto(b),
    };
  }).filter((p) => p.processo || p.texto);
}

/* Resposta da API do DJEN (comunicaapi.pje.jus.br, via Área do Cliente) → publicações. */
export function lerDjen(resposta) {
  const itens = Array.isArray(resposta) ? resposta : (resposta.items || resposta.itens || resposta.content || []);
  const pega = (o, ...k) => { for (const c of k) if (o[c] != null && o[c] !== '') return o[c]; return ''; };
  return itens.map((x) => {
    const disp = String(pega(x, 'data_disponibilizacao', 'dataDisponibilizacao', 'datadisponibilizacao')).slice(0, 10);
    return {
      fonte: 'djen',
      processo: String(pega(x, 'numeroprocessocommascara', 'numeroProcessoComMascara', 'numero_processo', 'numeroProcesso')),
      data_disponibilizacao: /\d{4}-\d{2}-\d{2}/.test(disp) ? disp : brParaIso(disp),
      data_publicacao: '',
      orgao: limpa([pega(x, 'siglaTribunal'), pega(x, 'nomeOrgao')].filter(Boolean).join(' – ')),
      tipo_ato: limpa([pega(x, 'tipoDocumento'), pega(x, 'tipoComunicacao')].filter(Boolean).join(' - ')),
      texto: limpa(String(pega(x, 'texto')).replace(/<[^>]+>/g, ' ')),
      link: String(pega(x, 'link')),
      documento: String(pega(x, 'id', 'hash')),
      oabs: Array.isArray(x.oabs_consultadas) ? x.oabs_consultadas : [],
    };
  });
}

/* ---------- Sugestões ---------- */
/* Identificação estável: mesmo processo, mesma data e mesmo começo de texto → mesma sugestão. */
export function idSugestao(p) {
  const base = `${soDigitos(p.processo)}|${p.data_disponibilizacao}|${normalTexto(p.texto).slice(0, 300)}`;
  return 'prz-' + createHash('sha1').update(base).digest('hex').slice(0, 16);
}
function parecida(a, b) {
  if (soDigitos(a.processo) !== soDigitos(b.processo) || a.data_disponibilizacao !== b.data_disponibilizacao) return false;
  const pa = new Set(normalTexto(a.texto || a.trecho).split(' ').filter((w) => w.length > 3));
  const pb = new Set(normalTexto(b.texto || b.trecho).split(' ').filter((w) => w.length > 3));
  if (!pa.size || !pb.size) return true;
  let comum = 0; for (const w of pa) if (pb.has(w)) comum++;
  return comum / Math.min(pa.size, pb.size) >= 0.6;
}

/* Junta o arquivo atual do agente com as novas sugestões e a execução de hoje.
   Tira o que o escritório já confirmou/descartou e o que é mais antigo que 60 dias. */
export function mesclar({ atual, novas = [], execucao, decididas = [], hoje }) {
  const decid = new Set(decididas);
  const base = atual && atual.versao ? atual : { versao: VERSAO_ARQUIVO, execucoes: [], sugestoes: [] };
  const limite = somaDias(hoje, -DIAS_GUARDAR);
  // As já decididas continuam no arquivo (o app as tira da fila) para o app conferir os dados do prazo lançado.
  const lista = (base.sugestoes || []).filter((s) => (s.data_disponibilizacao || '') >= limite);
  let acrescentadas = 0;
  for (const n of novas) {
    const s = { ...n, id: n.id || idSugestao(n) };
    const igual = lista.find((x) => x.id === s.id || parecida(x, s));
    if (igual) {
      igual.fontes = [...new Set([...(igual.fontes || []), ...(s.fontes || [])])];
      continue;
    }
    lista.push(s);
    acrescentadas++;
  }
  const exec = { ...execucao, novas_sugestoes: acrescentadas };
  return {
    versao: VERSAO_ARQUIVO,
    atualizado_em: execucao.fim || new Date().toISOString(),
    execucoes: [exec, ...(base.execucoes || [])].slice(0, MAX_EXECUCOES),
    sugestoes: lista.sort((a, b) => (a.prazo?.data_limite || '9999').localeCompare(b.prazo?.data_limite || '9999')),
  };
}

/* Verifica o formato do arquivo antes de enviar ao OneDrive. */
export function validarArquivo(arq) {
  const erros = [];
  if (arq.versao !== VERSAO_ARQUIVO) erros.push('versao');
  if (!Array.isArray(arq.execucoes) || !Array.isArray(arq.sugestoes)) erros.push('listas');
  for (const s of arq.sugestoes || []) {
    if (!/^prz-[0-9a-f]{16}$/.test(s.id || '')) erros.push('id ' + s.id);
    if (!s.processo) erros.push('processo em ' + s.id);
    if (s.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(s.prazo.data_limite || '')) erros.push('data_limite em ' + s.id);
  }
  if ('clientes' in arq || 'prazos' in arq || 'lancamentos' in arq) erros.push('o arquivo do agente não pode ter dados do escritório');
  return erros;
}

/* ---------- Linha de comando ---------- */
const lerJson = (c) => JSON.parse(readFileSync(c, 'utf8'));
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...resto] = process.argv.slice(2);
  const { values: o, positionals } = parseArgs({ args: resto, allowPositionals: true, options: {
    publicacao: { type: 'string' }, disponibilizacao: { type: 'string' }, dias: { type: 'string' }, corridos: { type: 'boolean' },
    atual: { type: 'string' }, novas: { type: 'string' }, execucao: { type: 'string' }, decididas: { type: 'string' }, hoje: { type: 'string' },
  } });
  const sai = (x) => process.stdout.write(JSON.stringify(x, null, 2) + '\n');
  try {
    if (cmd === 'recorte') sai(lerRecorte(readFileSync(positionals[0], 'utf8')));
    else if (cmd === 'djen') sai(lerDjen(lerJson(positionals[0])));
    else if (cmd === 'prazo') sai(calcularPrazo({ publicacao: o.publicacao, disponibilizacao: o.disponibilizacao, dias: o.dias, corridos: o.corridos }));
    else if (cmd === 'mesclar') {
      const arq = mesclar({
        atual: o.atual ? (() => { try { return lerJson(o.atual); } catch { return null; } })() : null,
        novas: o.novas ? lerJson(o.novas) : [], execucao: lerJson(o.execucao),
        decididas: o.decididas ? lerJson(o.decididas) : [], hoje: o.hoje || iso(new Date()),
      });
      const erros = validarArquivo(arq);
      if (erros.length) { process.stderr.write('Arquivo inválido: ' + erros.join('; ') + '\n'); process.exit(2); }
      sai(arq);
    } else { process.stderr.write('Comandos: recorte, djen, prazo, mesclar\n'); process.exit(1); }
  } catch (e) { process.stderr.write(e.message + '\n'); process.exit(1); }
}
