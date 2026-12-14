// Testes do agente de Prazos com dados FICTÍCIOS (nomes e números inventados).
// Rodar: node --test agentes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPrazo, lerRecorte, lerDjen, mesclar, idSugestao, validarArquivo, proximoDiaUtil, feriadosDoAno } from './prazos.mjs';

const EMAIL_FICTICIO = `Recorte Digital - 2 publicações - ADVOGADA FICTICIA
Resultado da Busca
Advogado(a): ADVOGADA FICTICIA · OAB: 70254 - DF
Sumário · 2 publicações
PUBLICAÇÃO 1 / 2\t
Processo: 0000001-11.2026.8.07.0001\t
Data da Disponibilização: 10/12/2026\t
Data da Publicação: 11/12/2026\t
Fonte: Tribunal de Justiça do Distrito Federal - DJEN - 1ª Vara Cível
de Brasília\t
DESPACHO/DECISÃO - Intimação

PROCESSO: 0000001-11.2026.8.07.0001 - PROCEDIMENTO COMUM
AUTOR : FULANA DE TAL EXEMPLO
Vistos. Intime-se a parte autora para, no prazo de cinco dias, juntar o
comprovante de residência atualizado. Int.
Acesso ao documento:
https://exemplo.jus.br/doc?processo=00000011120268070001&id=1
23&hash=abc
Identificador do documento: 999001
PUBLICAÇÃO 2 / 2\t
Processo: 0000002-22.2026.5.10.0004\t
Data da Disponibilização: 10/12/2026\t
Data da Publicação: 11/12/2026\t
Fonte: Tribunal Regional do Trabalho da 10ª Região - DJEN - 4ª Vara do
Trabalho\t
SENTENÇA - Intimação

PROCESSO: 0000002-22.2026.5.10.0004
Julgo procedentes em parte os pedidos. Intimem-se as partes.
Identificador do documento: 999002
Total de Publicações ( Assinatura DJ Distrito Federal ): 2
Essa mensagem foi produzida pelo serviço RECORTE DIGITAL da OAB/DF.`;

test('feriados móveis de 2027 (Páscoa em 28/03)', () => {
  const f = feriadosDoAno(2027);
  assert.equal(f.get('2027-02-08'), 'Carnaval (segunda)');
  assert.equal(f.get('2027-02-09'), 'Carnaval (terça)');
  assert.equal(f.get('2027-03-26'), 'Sexta-feira Santa');
});

test('prazo de 5 dias úteis antes do recesso', () => {
  const p = calcularPrazo({ publicacao: '2026-12-11', dias: 5 });
  assert.equal(p.inicio, '2026-12-14');
  assert.equal(p.data_limite, '2026-12-18');
});

test('prazo de 15 dias úteis atravessa o recesso forense (20/12 a 20/01)', () => {
  const p = calcularPrazo({ publicacao: '2026-12-11', dias: 15 });
  assert.equal(p.data_limite, '2027-02-03');
  assert.ok(p.alertas.some((a) => a.includes('recesso')));
});

test('disponibilização antes do Carnaval: publicação e início pulam o feriado', () => {
  assert.equal(proximoDiaUtil('2027-02-05'), '2027-02-10');
  const p = calcularPrazo({ disponibilizacao: '2027-02-05', dias: 5 });
  assert.equal(p.publicacao, '2027-02-10');
  assert.equal(p.inicio, '2027-02-11');
  assert.equal(p.data_limite, '2027-02-17');
  assert.ok(p.alertas.some((a) => a.includes('deduzida')));
});

test('prazo em dias corridos termina no próximo dia útil', () => {
  const p = calcularPrazo({ publicacao: '2027-03-01', dias: 5, corridos: true });
  assert.equal(p.data_limite, '2027-03-08'); // 06/03 é sábado → segunda 08/03
});

test('lê as publicações de um e-mail do Recorte Digital', () => {
  const pubs = lerRecorte(EMAIL_FICTICIO);
  assert.equal(pubs.length, 2);
  assert.equal(pubs[0].processo, '0000001-11.2026.8.07.0001');
  assert.equal(pubs[0].data_disponibilizacao, '2026-12-10');
  assert.equal(pubs[0].data_publicacao, '2026-12-11');
  assert.match(pubs[0].orgao, /1ª Vara Cível de Brasília/);
  assert.equal(pubs[0].tipo_ato, 'DESPACHO/DECISÃO - Intimação');
  assert.match(pubs[0].texto, /prazo de cinco dias/);
  assert.equal(pubs[0].link, 'https://exemplo.jus.br/doc?processo=00000011120268070001&id=123&hash=abc');
  assert.equal(pubs[1].tipo_ato, 'SENTENÇA - Intimação');
  assert.deepEqual(pubs[0].oabs, ['70254/DF'], 'OAB do advogado tirada do cabeçalho do e-mail');
});

test('OAB do advogado também é achada dentro da publicação', () => {
  const [p] = lerRecorte('Resultado da Busca\nPUBLICAÇÃO 1 / 1\nProcesso: 0000003-33.2026.8.07.0001\nData da Disponibilização: 10/12/2026\nFonte: TJDFT\nDESPACHO - Intimação\n\nADVOGADO: FICTICIO PACHECO - OAB: 075783/DF\nVistos. (texto fictício)');
  assert.deepEqual(p.oabs, ['75783/DF']);
});

test('e-mail sem publicações devolve lista vazia', () => {
  assert.deepEqual(lerRecorte('Recorte Digital - 0 publicações\nNão foi localizada qualquer publicação'), []);
});

test('lê a resposta do DJEN', () => {
  const pubs = lerDjen({ items: [{ id: 77, data_disponibilizacao: '2026-12-10', siglaTribunal: 'TJDFT', nomeOrgao: '1ª Vara Cível de Brasília', tipoComunicacao: 'Intimação', tipoDocumento: 'Despacho', oabs_consultadas: ['70254/DF', '75783/DF'], numeroprocessocommascara: '0000001-11.2026.8.07.0001', texto: '<p>Vistos. Intime-se a parte autora para, no prazo de cinco dias, juntar o comprovante de residência atualizado.</p>', link: 'https://exemplo.jus.br/x' }] });
  assert.equal(pubs[0].processo, '0000001-11.2026.8.07.0001');
  assert.equal(pubs[0].orgao, 'TJDFT – 1ª Vara Cível de Brasília');
  assert.doesNotMatch(pubs[0].texto, /<p>/);
  assert.deepEqual(pubs[0].oabs, ['70254/DF', '75783/DF']);
});

const sugestao = (pub, fonte, dias) => ({
  ...pub, id: idSugestao(pub), agente: 'prazos', fontes: [fonte], criada_em: '2026-12-12T09:45:00Z',
  trecho: pub.texto.slice(0, 200), titulo_sugerido: 'Prazo fictício', confianca: 'alta',
  prazo: calcularPrazo({ publicacao: pub.data_publicacao, disponibilizacao: pub.data_disponibilizacao, dias }),
});
const execucao = (fim) => ({ agente: 'prazos', id: 'exec-' + fim, inicio: fim, fim, status: 'ok', fontes: { recorte: { ok: true, itens: 1 }, djen: { ok: true, itens: 1 } } });

test('mesclar junta as fontes, não duplica e mantém o que já foi decidido (fora da fila do app)', () => {
  const [p1, p2] = lerRecorte(EMAIL_FICTICIO);
  const [d1] = lerDjen({ items: [{ data_disponibilizacao: '2026-12-10', numeroprocessocommascara: p1.processo, texto: 'Vistos. Intime-se a parte autora para, no prazo de cinco dias, juntar o comprovante de residencia atualizado. Int.' }] });
  const a = mesclar({ atual: null, novas: [sugestao(p1, 'recorte', 5), sugestao(p2, 'recorte', 15), sugestao(d1, 'djen', 5)], execucao: execucao('2026-12-12T09:46:00Z'), hoje: '2026-12-12' });
  assert.equal(a.sugestoes.length, 2, 'a mesma publicação vinda do DJEN não vira outra sugestão');
  assert.deepEqual(a.sugestoes.find((s) => s.processo === p1.processo).fontes.sort(), ['djen', 'recorte']);
  assert.equal(a.execucoes[0].novas_sugestoes, 2);
  assert.deepEqual(validarArquivo(a), []);
  // dia seguinte: a 1ª foi confirmada no app; a mesma publicação chega de novo
  const b = mesclar({ atual: a, novas: [sugestao(p1, 'recorte', 5)], execucao: execucao('2026-12-14T09:46:00Z'), decididas: [idSugestao(p1)], hoje: '2026-12-14' });
  assert.equal(b.sugestoes.length, 2, 'a decidida continua no arquivo para o app completar o prazo');
  assert.equal(b.sugestoes.filter((x) => x.id === idSugestao(p1)).length, 1, 'e não é duplicada');
  assert.equal(b.execucoes.length, 2);
  assert.equal(b.execucoes[0].novas_sugestoes, 0);
  // 70 dias depois, sugestões antigas saem
  const c = mesclar({ atual: b, novas: [], execucao: execucao('2027-02-20T09:46:00Z'), hoje: '2027-02-20' });
  assert.equal(c.sugestoes.length, 0);
});

test('partes do processo: POLO ATIVO / POLO PASSIVO e rótulos como AUTOR / RÉU', () => {
  const base = 'Resultado da Busca\nPUBLICAÇÃO 1 / 1\nProcesso: 0000004-44.2026.8.07.0001\nData da Disponibilização: 10/12/2026\nFonte: TJDFT\nDESPACHO - Intimação\n\n';
  const [a] = lerRecorte(base + 'Vistos. (fictício)\nPOLO ATIVO: EMPRESA FICTICIA LTDA\nPOLO PASSIVO: FULANO DE TAL EXEMPLO\nPOLO PASSIVO: BELTRANA EXEMPLO\nADVOGADO: X - OAB: 070254/DF');
  assert.equal(a.partes, 'EMPRESA FICTICIA LTDA × FULANO DE TAL EXEMPLO, BELTRANA EXEMPLO');
  const [b] = lerRecorte(base + 'AUTOR : FULANA EXEMPLO\nADVOGADO (A) : X (OAB DF070254)\nRÉU : BANCO FICTICIO S.A.\nVistos.');
  assert.equal(b.partes, 'FULANA EXEMPLO × BANCO FICTICIO S.A.');
  const [c] = lerRecorte(base + 'Vistos.\nPOLO ATIVO: SÓ O AUTOR FICTICIO');
  assert.equal(c.partes, 'SÓ O AUTOR FICTICIO (polo ativo)');
});

test('o arquivo do agente não pode carregar dados do escritório', () => {
  assert.ok(validarArquivo({ versao: 1, execucoes: [], sugestoes: [], clientes: [] }).length);
});
