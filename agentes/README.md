# Agentes do app do escritório

Agentes são tarefas agendadas que trabalham sozinhas e deixam o resultado para o escritório conferir
na aba **Agentes** do app. **Nada do que um agente encontra entra na agenda sem confirmação.**

Este repositório é público: aqui ficam só o código, as instruções e dados **fictícios** de teste.

## Como os dados circulam

| Arquivo (pasta do OneDrive `Advocacia/Sistema do Escritório`) | Quem grava | Quem lê |
|---|---|---|
| `escritorio-dados.json` | só o app | app e agentes |
| `escritorio-dados-agente.json` | só os agentes | app |

- Os agentes **nunca** gravam no `escritorio-dados.json`; o app **nunca** grava no arquivo dos agentes.
- As decisões do escritório (confirmar/descartar) ficam no `escritorio-dados.json`, em `decisoes_agentes`.
  O agente as lê para não repetir sugestões já decididas.
- A situação de cada agente (ativo, pausado, em preparo) fica em `config.agentes.<id>.situacao`.
  O agente só busca publicações quando está `ativo`.
- O app não trata o arquivo dos agentes como "cópia em conflito" do OneDrive (não o junta nem apaga).

## Formato de `escritorio-dados-agente.json`

```json
{
  "versao": 1,
  "atualizado_em": "2026-12-14T09:46:00Z",
  "execucoes": [
    { "agente": "prazos", "id": "exec-…", "inicio": "…", "fim": "…", "status": "ok | parcial | erro | pausado",
      "fontes": { "recorte": { "ok": true, "itens": 1 }, "djen": { "ok": false, "itens": 0, "mensagem": "…" } },
      "novas_sugestoes": 1, "mensagem": "" }
  ],
  "sugestoes": [
    { "id": "prz-<16 hex>", "agente": "prazos", "criada_em": "…", "fontes": ["recorte", "djen"],
      "processo": "0000001-11.2026.8.07.0001", "partes": "Autor × Réu", "orgao": "…", "tipo_ato": "…", "data_disponibilizacao": "2026-12-10",
      "oabs": ["70254/DF"], "titulo_sugerido": "…", "tipo_prazo": "Prazo processual", "resumo": "…", "trecho": "…", "link": "…",
      "confianca": "alta | media | baixa",
      "prazo": { "publicacao": "2026-12-11", "inicio": "2026-12-14", "data_limite": "2026-12-18", "dias": 5,
                 "contagem": "uteis | corridos", "alertas": ["…"] } }
  ]
}
```

O arquivo guarda as últimas 30 execuções e as sugestões dos últimos 60 dias. As já confirmadas ou descartadas
saem da fila do app, mas ficam no arquivo para o app completar os dados do prazo lançado (número e partes).

## Agente de Prazos

- **Fonte:** e-mails do Recorte Digital da OAB/DF no Gmail do escritório, das OABs/DF 70.254 (Dra. Flavia) e
  75.783 (Dr. Pacheco). O DJEN não é consultado: ele recusa consultas automáticas. (A rota da Área do Cliente
  descrita abaixo existe, mas fica sem uso.) O DJEN só responde a
  acessos do Brasil, por isso é consultado pela Área do Cliente (servidor em São Paulo), rota
  `/api/escritorio/djen`, protegida pela chave de integração.
- **Quando:** dias úteis, por volta das 7h (tarefa agendada do Claude).
- **Ferramentas:** `prazos.mjs` (leitura das fontes, cálculo de prazo em dias úteis com feriados nacionais e
  recesso forense, montagem e validação do arquivo). Testes: `node --test agentes/prazos.test.mjs`.
- **Instruções da execução diária:** `prazos-instrucoes.md`.

## Acrescentar um agente

1. Uma entrada na lista `AGENTES` de `agentes.js` (nome, fontes, quando roda, o que falta para ficar pronto).
2. Instruções e ferramentas dele nesta pasta, gravando no mesmo arquivo `escritorio-dados-agente.json`
   (execuções com o `agente` certo; sugestões com o `agente` certo).
3. Uma tarefa agendada que siga as instruções.
