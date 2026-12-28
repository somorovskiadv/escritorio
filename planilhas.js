/* ================= Planilhas de clientes =================
   Gera, no próprio navegador, uma planilha do Excel (.xlsx) com as colunas escolhidas.
   Os dados saem só do arquivo do OneDrive aberto no app: nada é enviado para fora. */

const COLUNAS_PLANILHA = [
  { grupo: 'Identificação', itens: [
    ['tipo', 'Tipo (PF/PJ)', (c) => (c.tipo === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física')],
    ['doc', 'CPF / CNPJ', (c) => (c.doc ? fmtDoc(c.doc) : '')],
    ['rg', 'RG', (c) => c.rg || ''],
    ['nascimento', 'Data de nascimento', (c) => (c.nascimento ? fmtData(c.nascimento) : '')],
    ['idade', 'Idade', (c) => idadePlanilha(c.nascimento)],
    ['estado_civil', 'Estado civil', (c) => c.estado_civil || ''],
    ['profissao', 'Profissão', (c) => c.profissao || ''],
    ['nacionalidade', 'Nacionalidade', (c) => c.nacionalidade || ''],
  ] },
  { grupo: 'Contato', itens: [
    ['telefone', 'Telefone', (c) => (c.telefone ? fmtTel(c.telefone) : '')],
    ['email', 'E-mail', (c) => (c.email || '').trim()],
  ] },
  { grupo: 'Endereço', itens: [
    ['endereco', 'Endereço (rua, número e complemento)', (c) => [c.endereco, c.numero, c.complemento].filter(Boolean).join(', ')],
    ['bairro', 'Bairro', (c) => c.bairro || ''],
    ['cidade', 'Cidade', (c) => c.cidade || ''],
    ['uf', 'Estado (UF)', (c) => c.uf || ''],
    ['cep', 'CEP', (c) => c.cep || ''],
  ] },
  { grupo: 'Processos e financeiro', itens: [
    ['qtd_processos', 'Processos em andamento (quantidade)', (c) => processosDe(c.id).filter(procAndamento).length, 'numero'],
    ['processos', 'Processos (número, ação, parte contrária e situação)', (c) => processosDe(c.id).map((p) =>
      [p.numero || 'sem número', p.acao || p.area, p.parte_contraria ? '× ' + p.parte_contraria : '', STATUS_PROC[p.status] || p.status].filter(Boolean).join(' · ')).join('\n')],
    ['atraso', 'Honorários em atraso (R$)', (c) => somaSaldo(db.lancamentos.filter((l) => l.cliente_id === c.id && l.tipo === 'receita' && situacao(l) === 'atrasado')), 'moeda'],
  ] },
  { grupo: 'Outras informações', itens: [
    ['origem', 'Como chegou ao escritório', (c) => c.origem || ''],
    ['cadastro', 'Cadastrado no app em', (c) => (c.criado_em ? fmtData(c.criado_em.slice(0, 10)) : '')],
    ['observacoes', 'Observações do cadastro', (c) => c.observacoes || ''],
  ] },
];
const PADRAO_PLANILHA = ['telefone', 'email'];
const FILTROS_PLANILHA = [['todos', 'Todos os clientes'], ['andamento', 'Só quem tem processo em andamento'], ['PF', 'Só pessoas físicas'], ['PJ', 'Só pessoas jurídicas'], ['atraso', 'Só quem tem honorários em atraso']];

const procAndamento = (p) => p.status === 'ativo' || p.status === 'aguardando' || p.status === 'suspenso';
function idadePlanilha(iso) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso || '')) return '';
  const h = new Date(), n = new Date(iso + 'T12:00:00');
  let a = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a--;
  return a >= 0 && a < 130 ? a : '';
}

function formPlanilha() {
  if (!db.clientes.length) { toast('Nenhum cliente cadastrado.'); return; }
  let escolhidas;
  try { escolhidas = JSON.parse(lerLocal('somorovski-planilha') || 'null'); } catch (e) { escolhidas = null; }
  if (!Array.isArray(escolhidas)) escolhidas = PADRAO_PLANILHA;
  const valores = { filtro: 'todos' };
  COLUNAS_PLANILHA.forEach((g) => g.itens.forEach(([k]) => { valores['col_' + k] = escolhidas.includes(k); }));
  abrirForm({
    titulo: 'Gerar planilha de clientes',
    botao: 'Gerar planilha',
    semGravar: true,
    valores,
    secoes: [
      { campos: [
        { n: 'x', t: 'nota', r: 'A planilha sempre traz o nome do cliente. Marque o que mais quer extrair. Ela é gerada aqui no computador, com os dados do app.' },
        { n: 'filtro', r: 'Quais clientes', t: 'select', op: FILTROS_PLANILHA, vazio: false, largo: true },
      ] },
      ...COLUNAS_PLANILHA.map((g) => ({ legenda: g.grupo, campos: g.itens.map(([k, r]) => ({ n: 'col_' + k, r, t: 'checkbox' })) })),
    ],
    aoSalvar: (d) => {
      const cols = COLUNAS_PLANILHA.flatMap((g) => g.itens).filter(([k]) => d['col_' + k] === '1' || d['col_' + k] === true);
      gravarLocal('somorovski-planilha', JSON.stringify(cols.map(([k]) => k)));
      let lista = db.clientes.slice().sort(ordNome);
      if (d.filtro === 'andamento') lista = lista.filter((c) => processosDe(c.id).some(procAndamento));
      else if (d.filtro === 'PF') lista = lista.filter((c) => c.tipo !== 'PJ');
      else if (d.filtro === 'PJ') lista = lista.filter((c) => c.tipo === 'PJ');
      else if (d.filtro === 'atraso') lista = lista.filter((c) => db.lancamentos.some((l) => l.cliente_id === c.id && l.tipo === 'receita' && situacao(l) === 'atrasado'));
      if (!lista.length) { alert('Nenhum cliente nesse filtro.'); return false; }
      const filtroRot = (FILTROS_PLANILHA.find(([v]) => v === d.filtro) || [, ''])[1];
      baixarPlanilhaClientes(lista, cols, filtroRot).catch((e) => alert('Não foi possível gerar a planilha: ' + e.message));
    },
  });
}

async function baixarPlanilhaClientes(lista, cols, filtroRot) {
  const cab = ['Nome', ...cols.map(([, r]) => r)];
  const tipos = ['texto', ...cols.map(([, , , t]) => t || 'texto')];
  const linhas = lista.map((c) => [c.nome || '', ...cols.map(([, , f]) => f(c))]);
  const hojeBr = fmtData(hoje());
  const blob = await gerarXlsx({
    aba: 'Clientes',
    titulo: 'Clientes do escritório',
    subtitulo: `Gerada pelo app do escritório em ${hojeBr} · ${filtroRot} · ${lista.length} cliente${lista.length > 1 ? 's' : ''}`,
    cab, tipos, linhas,
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Clientes ${hoje()}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(`Planilha gerada: ${lista.length} cliente${lista.length > 1 ? 's' : ''}.`);
}

/* Escreve um .xlsx simples (uma aba, título, cabeçalho com filtro, painel congelado). */
async function gerarXlsx({ aba, titulo, subtitulo, cab, tipos, linhas }) {
  if (!window.JSZip) await carregarScript('vendor/jszip.min.js');
  const x = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const ultima = col(cab.length - 1), L0 = 4;
  // estilos: 0 normal, 1 título, 2 subtítulo, 3 cabeçalho, 4 texto com quebra, 5 moeda, 6 número
  const celula = (ref, v, tipo, est) => {
    if (tipo === 'moeda' || tipo === 'numero') return v === '' || v == null ? `<c r="${ref}" s="${est}"/>` : `<c r="${ref}" s="${est}"><v>${Number(v) || 0}</v></c>`;
    return v === '' || v == null ? `<c r="${ref}" s="${est}"/>` : `<c r="${ref}" s="${est}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const rows = [
    `<row r="1" ht="24" customHeight="1">${celula('A1', titulo, 'texto', 1)}</row>`,
    `<row r="2">${celula('A2', subtitulo, 'texto', 2)}</row>`,
    `<row r="${L0}">${cab.map((h, i) => celula(col(i) + L0, h, 'texto', 3)).join('')}</row>`,
    ...linhas.map((ln, j) => `<row r="${L0 + 1 + j}">${ln.map((v, i) => celula(col(i) + (L0 + 1 + j), v, tipos[i], tipos[i] === 'moeda' ? 5 : tipos[i] === 'numero' ? 6 : 4)).join('')}</row>`),
  ];
  const larg = cab.map((h, i) => {
    const maior = Math.max(String(h).length, ...linhas.map((ln) => Math.max(...String(ln[i] ?? '').split('\n').map((t) => t.length))));
    return Math.min(60, Math.max(12, maior + 2));
  });
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="${L0}" topLeftCell="A${L0 + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rows.join('')}</sheetData>
<autoFilter ref="A${L0}:${ultima}${L0 + linhas.length}"/>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="${cab.length > 5 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;-&quot;R$&quot; #,##0.00;&quot;-&quot;"/></numFmts>
<fonts count="4">
<font><sz val="10"/><name val="Arial"/></font>
<font><b/><sz val="14"/><color rgb="FF6E5664"/><name val="Arial"/></font>
<font><i/><sz val="9"/><color rgb="FF777777"/><name val="Arial"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF6E5664"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFDDD4D9"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${x(aba)}" sheetId="1" r:id="rId1"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${x(aba)}'!$A$${L0}:$${ultima}$${L0 + linhas.length}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${x(aba)}'!$${L0}:$${L0}</definedName></definedNames>
</workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);
  zip.file('xl/worksheets/sheet1.xml', sheet);
  zip.file('xl/styles.xml', estilos);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE' });
}
