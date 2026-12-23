# mission-band

> **Arquivado.** Desde 2026-12-23 a faixa da missão faz parte do [my-merge-radar](https://github.com/rogeraleite/my-merge-radar) (versão 0.14.0 em diante). Instale o my-merge-radar e desinstale este: `claude plugin uninstall mission-band@roger-mods`.

Faixa acima do prompt do Claude Code que mostra a missão de cada chat numa linha só: os quadradinhos, um por story (□ a fazer, ◧ em andamento, ■ feito, ▨ bloqueado), depois emoji, título e resumo cortados em …, e os botões ✏️ e 📡 Radar. Clicar (ou passar o mouse) num quadradinho mostra a story que ele representa; clicar no texto abre a faixa com o título técnico, a sprint, o arquivo de origem, o resumo inteiro e o que está sendo feito agora. A cada pedido, ferramenta, pedido de permissão, pergunta e parada, o chat grava o que está fazendo e desde quando em `~/.claude/mission-band/activity/<sessionId>.json`, que o my-merge-radar mostra para todos os chats abertos. O Claude atualiza a faixa com a ferramenta `mission_update` quando um trabalho tem várias etapas ou quando uma story muda.

## Título

A faixa abre com um título em português simples do que o chat está fazendo (ex.: "Editando configurações via XML"), sugerido pelo Claude. Para trocar, clique em ✏️ na faixa, ou digite `/titulo <seu título>`. Com o campo vazio, ou `/titulo` sem texto, volta o sugerido. O título também vira o nome do chat.

## Emoji de identificação

O nome de cada chat é sempre emoji + título (ex.: "🦊 Corrigindo o login"), e o emoji não se repete entre os chats abertos, em qualquer projeto. O emblema que o Claude manda na primeira `mission_update` vira o emoji do chat se estiver livre; se outro chat aberto já o usa, o chat ganha um emoji livre. Depois disso o emoji não muda enquanto o chat estiver aberto. Um chat sem missão também ganha um emoji na frente do nome que já tem. A escolha fica em `~/.claude/mission-band/emoji/<sessionId>.json`, que o [my-merge-radar](https://github.com/rogeraleite/my-merge-radar) lê para mostrar os chats pelo mesmo emoji.

## Instalação

Num terminal com Claude Code:

Pelo catálogo [roger-mods](https://github.com/rogeraleite/roger-mods), que também traz o [my-merge-radar](https://github.com/rogeraleite/my-merge-radar):

```
claude plugin marketplace add rogeraleite/roger-mods
claude plugin install mission-band@roger-mods
```

Ou só este mod: `claude plugin marketplace add rogeraleite/mission-band` e `claude plugin install mission-band@mission-band`.

Depois, reabra os chats (no VS Code, "Reload Window"). Para usar uma cópia local editável: `claude plugin marketplace add <pasta>`.

## Ligar a faixa ao plano do projeto

Crie `.claude/mission-band.json` na raiz do projeto:

```json
{ "sources": ["docs/delivery/v6-plan.md", "DECISIONS.md", "docs/superpowers/plans/"] }
```

Um item terminado em `/` vale pelos `.md` daquela pasta. Com fontes declaradas, a missão precisa de `ref` (um ID que exista em alguma fonte, ou `—`) e pode citar `source` (um arquivo das fontes, com âncora). O plugin recusa ID que não aparece nas fontes e arquivo fora delas. A faixa e o título do chat mostram o ID e o arquivo.

O botão **📡 Radar** na faixa abre o painel do [my-merge-radar](https://github.com/rogeraleite/my-merge-radar), quando ele está instalado.
