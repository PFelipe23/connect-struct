# Estudo de implementação normativa do Connect-Struct

**Base de projeto inicial:** ABNT NBR 8800:2024, Versão Corrigida 2025. **Primeiro recorte:** ligação LCHS em perfis W laminados, com cortante vertical estático de cálculo. As ligações AISC e EN são etapas futuras, com perfis próprios. O roteiro de desenvolvimento está na [issue #115](https://github.com/PFelipe23/connect-struct/issues/115).

## Fontes e alcance do estudo

A NBR 8800:2024 trata do projeto à temperatura ambiente de estruturas de aço e mistas de edifícios pelo método dos estados-limite. A ABECE registra que a Versão Corrigida 2025 ajusta a numeração de seções e algumas fórmulas. A implementação deve adotar essa versão e registrar as correções incorporadas em cada pacote de regras. [Catálogo ABNT](https://www.abntcatalogo.com.br/pnm.aspx?Q=RGNZQ1JhRXB1cENXNElXVXREd2ZoSjRMYXV3aHNmLzFwVEdRUTE0VGdlZz0=) · [Publicação ABECE](https://site.abece.com.br/nbr-8800-tem-versao-corrigida-publicada/) · [Escopo, CBCA](https://www.cbca-acobrasil.org.br/site/noticia/lancamento-da-abnt-nbr-8800-2024)

O catálogo da ABNT e os avisos públicos confirmam a publicação. A auditoria das fórmulas, cláusulas, tabelas e exceções depende da leitura da íntegra corrigida em fonte autorizada. Neste estudo, a matriz indica o que precisa ser confirmado antes da implementação. O repositório pode registrar as referências e os cálculos de verificação produzidos pelo projeto. [Auditoria da norma #116](https://github.com/PFelipe23/connect-struct/issues/116)

O manual Gerdau, 7ª edição de 2018, documenta casos em NBR 8800:2008 e remete ao Manual AISC da 13ª edição em verificações específicas. A p. 9 exclui as verificações de resistência dos elementos-suportes. Nas pp. 95–102, a configuração, o cortante e a excentricidade são uma referência verificável para a LCHS. As resistências históricas de 60 e 120 kN permanecem associadas aos casos das tabelas. [Manual Gerdau](https://gsn.gerdau.com/sites/gsn_gerdau/files/downloadable_files/Manual%20Liga%C3%A7%C3%B5es%20para%20Estruturas%20de%20A%C3%A7o.pdf) · [Caso histórico no Connect-Struct](LCHS.md)

## Situação do código e mudanças necessárias

| Local na base `d71e38d` | Comportamento atual | Mudança proposta |
| --- | --- | --- |
| `src/model.ts` e JSON v1 | `Project.norm` só aceita a NBR 8800:2008. `template.norm` usa a mesma referência que o manual. | Persistir o perfil de projeto e a versão das regras. Reconhecer legados e manter os metadados históricos. Selecionar a edição de 2024 corrigida para projetos novos após a qualificação. |
| `geometry` e `beamLayout` | Medidas, compatibilidade do arranjo e limites preliminares são verificados juntos. O passo e a menor borda são tratados com regras fixas do modelo. | Usar medidas por furo e por peça, distinguir restrição geométrica, aplicabilidade do template e limite normativo. Direcionar bordas e passos ao perfil selecionado. |
| `src/checks.ts` | Materiais e coeficientes são fixos. A presença de um arranjo histórico pode selecionar o fator do grupo de parafusos. | Separar avaliação histórica, método de análise e resistência. Fazer cada regra resolver suas propriedades e fatores na edição e hipótese adotadas. |
| `validateLoad`, `transport` e interface | Seis componentes são armazenadas. O recorte atual aceita apenas cortante descendente majorado. A busca usa `evaluate`. | Preservar simultaneidade, unidade, referência e majoração. Ligar cada alternativa e cada resultado ao perfil selecionado e ao método usado. |
| `check-summary.ts`, memorial e MEF | A cobertura parcial aparece no resumo. O MEF calcula a resposta didática de uma chapa com borda fixa e cargas nodais. | Rastrear revisão normativa nos resultados e na publicação. Conservar os estados de cada verificação e identificar o domínio físico do solver ao interpretar as evidências. |

[Base de código inspecionada](https://github.com/PFelipe23/connect-struct/tree/d71e38d11a65549d597907d623ea9be782465525)

## Fluxo proposto

```mermaid
flowchart LR
  P[Projeto e edição adotada] --> G[Geometria e medições]
  P --> C[Contexto normativo versionado]
  P --> L[Combinações e referência dos esforços]
  C --> M[Modelo de transferência qualificado]
  G --> M
  L --> M
  M --> V[Verificações por componente]
  G --> V
  C --> V
  V --> S[Resumo, busca e memorial]
  H[Caso histórico com fonte própria] --> S
```

### Contratos e ordem de execução

1. **Contexto normativo.** O projeto persiste a entidade publicadora, documento, edição, correção, versão do conjunto de regras e o método de segurança quando houver opção. Para EN, preserva país, adoção nacional e Anexo Nacional. A resolução por identificador é exata. Uma variante técnica, edição ou versão indisponível recebe diagnóstico.
2. **Geometria e materiais.** O template declara topologia, compatibilidade, modelo de apoio, arranjos e capacidades. A geometria fornece dimensões em mm, superfícies, furo, borda, passo, contorno e medidas locais identificados. Catálogos versionados fornecem materiais, fixadores e consumíveis com fonte e intervalo aplicável. A edição selecionada decide quais propriedades são exigidas.
3. **Esforços e modelo de transferência.** Preservar seis esforços por combinação com eixos, ponto e seção de referência. O modelo mecânico declara distribuição das forças no grupo, premissas de contato, braços de alavanca e transporte. O perfil normativo controla quais métodos estão qualificados para a combinação e edição. A primeira etapa recebe forças de cálculo já majoradas e documenta a origem de qualquer majoração. A geração futura de combinações requer fonte complementar verificada, como a edição aplicável da NBR 8681.
4. **Regra e evidência.** Cada verificação tem ID semântico, componente, estado-limite, entradas, unidade, condições de uso, fonte, valores intermediários, solicitação, resistência e utilização quando válida. Declare o formato de segurança e a comparação aplicada. Os estados mínimos são atende, excede, pendente, fora do domínio, entrada inválida, não executada e não aplicável. Cada regra liga sua revisão a um caso positivo, um limite e um caso incompatível quando pertinente.
5. **Publicação e revisão.** Tela, busca e memorial consomem o mesmo resultado. Alteração de edição, versão das regras ou geometria altera a revisão do cálculo. Valores de projeto e comparação Gerdau aparecem com origens próprias. A migração preserva a edição do projeto original e oferece atualização explícita, com recálculo e resultados separados para a nova revisão.

### Matriz de implementação da LCHS 2024

A topologia inicial é viga W horizontal à mesa de pilar W, chapa retangular, linha vertical de furos redondos padrão, parafusos ao corte e dois filetes. O carregamento é cortante de cálculo descendente, com o momento devido ao afastamento entre entrada dos esforços e linha de solda. A ordem abaixo permite qualificar cada mecanismo sem interromper a evolução do editor e do memorial.

| Etapa | O que auditar na edição corrigida | Evidência de validação |
| --- | --- | --- |
| Detalhamento de bordas e furos | Dimensão do furo, tipo de borda, forma de medir a cota, condições para mínimos e máximos de borda e espaçamento, peça ou espessura que governa e exceções. | Cotas por furo e chapa/alma. Casos abaixo, no limite e acima. Regra condicional sem dados recebe estado explícito. |
| Corte do parafuso | Resistência aplicável, propriedades do produto, área no plano de cisalhamento, posição da rosca e quantidade de planos. Identificar método permitido para cortante excêntrico. | Caso concêntrico e excêntrico conferidos à mão, com equilíbrio e esforço por fixador. O caso histórico conserva seu próprio fator do grupo. |
| Pressão de contato e rasgamento | Limites da resistência na chapa e alma, sentido da força por furo, abertura, espessura e obstáculos no caminho de rasgamento. | Um caso governado pelo furo vizinho, outro pela borda livre e um com orientação de força distinta. |
| Chapa e alma | Escoamento e ruptura, seção líquida e deduções, trajetórias de bloco, flexão e critérios de esbeltez/estabilidade aplicáveis. | Conferência de áreas, módulos e resistências. Alteração de geometria muda os intermediários dependentes. Propriedade inválida tem diagnóstico. |
| Filetes e metal-base | Resistência do grupo de soldas, distribuição de solicitações, comprimento efetivo, garganta, eletrodo, metal-base e requisitos construtivos. | Memória independente de filetes duplos excêntricos. Comparação de dois comprimentos efetivos e tratamento de caso fora do domínio. |
| Mesa e alma do suporte | Caminhos de força reais, mecanismos locais, papel de enrijecedores e campo de aplicação por disposição. | Cálculo independente por mecanismo liberado. Até a qualificação, cada verificação do suporte permanece no resumo como pendência. |
| Resultados e otimização | Coerência de versão, unidade, revisão e propriedades em resultados, pesquisa de chapa e memorial. | Ensaio ponta a ponta com troca de perfil normativo, edição da geometria, mudança na combinação governante e emissão de memorial. |

As verificações futuras de tração, interação tração–cisalhamento, deslizamento e alavanca precisam de modelos qualificados para a aplicação. Os requisitos de instalação dos fixadores e de execução das soldas fazem parte da decisão de aplicabilidade. Para perfis formados a frio, identificar o domínio da NBR 14762 na edição aplicável. Em ancoragens de base, identificar separadamente a resistência no aço e os mecanismos de falha no concreto, já previstos no backlog da biblioteca. [Pilar #12](https://github.com/PFelipe23/connect-struct/issues/12) · [Limites geométricos #109](https://github.com/PFelipe23/connect-struct/issues/109) · [Chumbadores #84](https://github.com/PFelipe23/connect-struct/issues/84)

## Verificação e liberação

- **Regressão histórica.** Reabrir os projetos Gerdau de dois e três parafusos, com as geometrias efetivamente publicadas, e conservar a comparação com 60 e 120 kN. A relação entre resistências históricas e resultados 2024 pode ser investigada com as mesmas entradas quando os produtos e modelos forem compatíveis. Cada valor deve ser comparado primeiro à sua própria referência.
- **Transporte e unidades.** Na convenção do modelo atual, `Vz = −102 kN` e `r = (75, 0, 0) mm` do eixo da solda até a linha de ação resultam em `My = +7,65 kN·m`. Esse teste valida a estática e a conversão de unidade. Casos em que o gabarito muda precisam declarar o ponto físico mantido na comparação.
- **Referência independente para 2024.** Usar memória ou planilha escrita independentemente com a versão corrigida e os mesmos materiais, geometria, carregamento e procedimento. Por estado-limite, guardar entradas, intermediários, solicitação, resistência, decisão, tolerância justificada e referência à revisão da regra. Casos próximos de limiares devem testar a decisão antes do arredondamento de apresentação.
- **Aplicabilidade.** Exercitar combinações simultâneas fora do recorte, falta de dados, edição incompatível, montagem inválida, regra inaplicável e falha de solver. A conclusão parcial identifica o que foi verificado e quais modos permanecem pendentes.
- **Liberação.** `NBR 8800:2024, VC 2025` torna-se o padrão de novos projetos após a revisão das primeiras regras e a validação do fluxo integrado. Cobertura por família, distribuição de forças e restrições de cálculo acompanham o pacote liberado.

## Perfis futuros AISC e EN

| Tema | AISC | EN |
| --- | --- | --- |
| Referência candidata | ANSI/AISC 360-22, capítulos de ligações e critérios relacionados. Conferir erratas aplicáveis e a edição vigente ao iniciar. | EN 1993-1-8:2024, com adoção nacional, Anexo Nacional e transição definidos. Confirmar as partes complementares aplicáveis. |
| Segurança e combinações | LRFD e ASD têm contextos distintos de solicitação e resistência. Qualificar um método no primeiro incremento. | Situação de projeto, parâmetros nacionais e fatores parciais pertencem ao perfil de jurisdição selecionado. |
| Detalhes e produtos | Conferir as referências aplicáveis a parafusos, instalação e deslizamento, incluindo RCSC quando exigido, e os materiais e unidades suportados. | Identificar categorias de ligação, classes dos fixadores, critérios de solda e, quando qualificado, resistências, rigidez e rotação pelo modelo de componentes aplicável. |
| Validação inicial | Ensaiar uma topologia existente com casos independentes AISC e conferir a consistência de unidades quando houver sistemas distintos. | Ensaiar uma topologia com um Anexo Nacional escolhido e registrar a origem de todos os valores nacionais utilizados. |

As duas extensões reutilizam geometria, transporte, identificadores e formatos de saída. Cada perfil traz seus próprios critérios, fatores, catálogos aplicáveis, situação de projeto e testes. Um comparativo entre normas publica avaliações separadas, com os esforços compatíveis com o método de cada avaliação. [AISC 360](https://www.aisc.org/aisc/publications/current-standards/aisc-360/) · [Erratas AISC](https://www.aisc.org/aisc/publications/revisions-and-errata/) · [Catálogo SIS, EN 1993-1-8:2024](https://www.sis.se/en/produkter/construction-materials-and-building/construction-industry/technical-aspects/ss-en-1993-1-82024/) · [Parâmetros nacionais, Comissão Europeia](https://eurocodes.jrc.ec.europa.eu/en-eurocodes-implementation/nationally-determined-parameters)

## Ordem de desenvolvimento

| Etapa | Entregas |
| --- | --- |
| Fundação | [#116](https://github.com/PFelipe23/connect-struct/issues/116) auditoria normativa, [#49](https://github.com/PFelipe23/connect-struct/issues/49) registro de perfis, [#117](https://github.com/PFelipe23/connect-struct/issues/117) persistência e migração, [#118](https://github.com/PFelipe23/connect-struct/issues/118) dados de produtos, [#119](https://github.com/PFelipe23/connect-struct/issues/119) esforços. |
| Primeira LCHS 2024 | [#109](https://github.com/PFelipe23/connect-struct/issues/109) bordas e passos, [#120](https://github.com/PFelipe23/connect-struct/issues/120) parafusos e furos, [#121](https://github.com/PFelipe23/connect-struct/issues/121) chapa e alma, [#122](https://github.com/PFelipe23/connect-struct/issues/122) soldas, [#123](https://github.com/PFelipe23/connect-struct/issues/123) validação integrada e liberação. |
| Ampliação brasileira | [#124](https://github.com/PFelipe23/connect-struct/issues/124) tração, interação e deslizamento, [#125](https://github.com/PFelipe23/connect-struct/issues/125) fronteiras de perfis formados a frio e ancoragens. |
| Perfis futuros | [#126](https://github.com/PFelipe23/connect-struct/issues/126) AISC, [#127](https://github.com/PFelipe23/connect-struct/issues/127) EN e Anexo Nacional. |
