# Connect-Struct · Renders antes e depois

Capturas da aplicação executada nos commits anterior e posterior à integração de cada melhoria. Cada pasta contém o cenário, as duas imagens e um `captura.json` com os SHAs, a janela e a versão do navegador. As imagens da galeria foram capturadas com janela de 1360 × 900 px em pt-BR. Páginas longas são mostradas por inteiro.

| Melhoria adotada | Antes | Depois |
| --- | --- | --- |
| [#1 · Validação dos esforços](https://github.com/PFelipe23/connect-struct/issues/1). Cortante fora do intervalo e momento em branco. | [![Esforços antes](issue-01/esforcos-invalidos/antes.png)](issue-01/esforcos-invalidos/antes.png) | [![Esforços depois](issue-01/esforcos-invalidos/depois.png)](issue-01/esforcos-invalidos/depois.png) |
| [#2 · Posição vertical da chapa](https://github.com/PFelipe23/connect-struct/issues/2). Deslocamento de 500 mm em relação ao trecho do pilar. | [![Posição vertical antes](issue-02/deslocamento-vertical/antes.png)](issue-02/deslocamento-vertical/antes.png) | [![Posição vertical depois](issue-02/deslocamento-vertical/depois.png)](issue-02/deslocamento-vertical/depois.png) |
| [#3 · Raio da raiz](https://github.com/PFelipe23/connect-struct/issues/3). Raio de 48 mm no perfil do exemplo. | [![Raio da raiz antes](issue-03/raio-raiz/antes.png)](issue-03/raio-raiz/antes.png) | [![Raio da raiz depois](issue-03/raio-raiz/depois.png)](issue-03/raio-raiz/depois.png) |
| [#4 · Salvar e reabrir projetos](https://github.com/PFelipe23/connect-struct/issues/4). Tentativa de salvar uma combinação sem identificação. | [![Salvamento antes](issue-04/salvamento-sem-identificacao/antes.png)](issue-04/salvamento-sem-identificacao/antes.png) | [![Salvamento depois](issue-04/salvamento-sem-identificacao/depois.png)](issue-04/salvamento-sem-identificacao/depois.png) |
| [#5 · Domínio do MEF](https://github.com/PFelipe23/connect-struct/issues/5). A chapa de 410 mm ultrapassa a largura aceita pelo solver. | [![Domínio do MEF antes](issue-05/dominio-mef/antes.png)](issue-05/dominio-mef/antes.png) | [![Domínio do MEF depois](issue-05/dominio-mef/depois.png)](issue-05/dominio-mef/depois.png) |
| [#6 · Estado da ligação](https://github.com/PFelipe23/connect-struct/issues/6). Caso de dois parafusos com verificações excedidas e uma combinação axial fora do domínio. | [![Resumo antes](issue-06/resumo-ligacao/antes.png)](issue-06/resumo-ligacao/antes.png) | [![Resumo depois](issue-06/resumo-ligacao/depois.png)](issue-06/resumo-ligacao/depois.png) |
| [#6 · Memorial](https://github.com/PFelipe23/connect-struct/issues/6). Caso de três parafusos em estilo de impressão. | [![Memorial antes](issue-06/memorial/antes.png)](issue-06/memorial/antes.png) | [![Memorial depois](issue-06/memorial/depois.png)](issue-06/memorial/depois.png) |

## Atualizar a galeria

O workflow **Renders antes e depois** captura a montagem, a aba de verificações, o estilo de impressão do memorial e a aba MEF sem solver. Mudanças na aplicação geram o artefato `connect-struct-antes-e-depois` no PR e na integração à `main`. A galeria versionada é atualizada no PR da melhoria com os pares que mostram a mudança e seu `captura.json`. Assim, cada par permanece ligado às revisões em que a mudança ocorreu. Para um fluxo específico, adicione um cenário com o mesmo caso e as mesmas ações nas duas versões.

O script requer Linux, Node 24 e Playwright. Com Chromium do Playwright, instale uma vez e passe os SHAs desejados.

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python scripts/capturar-renders.py \
  --antes c72a47f --depois d71e38d \
  --cenario resumo-ligacao --cenario memorial \
  --saida /tmp/connect-struct-comparacao
```

Use `--chromium /caminho/para/chromium` para o binário do sistema. O script cria worktrees temporários para comparar revisões, instala as dependências do lockfile de cada uma e limpa os worktrees após a captura. Para registrar uma melhoria nova, use a base e o commit que contém a alteração funcional e inclua as imagens e os metadados em `docs/renders/issue-NN/`. Atualize a linha correspondente neste índice.
