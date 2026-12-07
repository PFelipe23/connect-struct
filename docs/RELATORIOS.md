# Arquitetura proposta para relatórios técnicos

O memorial atual da LCHS já mostra verificações, pendências e dados do MEF. O [roteiro do motor de relatórios](https://github.com/PFelipe23/connect-struct/issues/90) define a evolução para emitir e verificar um documento vinculado a uma revisão. A primeira emissão usa o caso LCHS e suas verificações qualificadas. As famílias seguintes registram seus capítulos de acordo com o modelo e o domínio de cálculo disponíveis.

O CYPE Connect oferece listas detalhadas de verificações, prévia de relatórios, seleção de capítulos de quantitativos e arquivos em formatos como HTML e PDF. O Connect-Struct adota esses recursos como referência funcional e acrescenta a rastreabilidade de dados, hipóteses e resultados a um contrato público. [CYPE Connect](https://info.cype.com/en/product/cype-connect/) · [Relatórios de quantitativos](https://info.cype.com/en/subject/cype-connect-quantities-reports/)

## Fluxo de dados

```mermaid
flowchart LR
  P[Projeto e revisão] --> S[Snapshot versionado]
  C[Resultados e domínio de cálculo] --> S
  M[MEF, campos e proveniência] --> S
  G[Geometria comum e quantitativos] --> S
  S --> D[Documento técnico]
  F[Escopo e perfil de publicação] --> D
  D --> H[HTML e prévia]
  H --> PDF[PDF]
  D --> Z[Pacote de auditoria]
  H --> Z
  PDF --> Z
```

- **Snapshot.** Identifica projeto, ligação, combinações, geometria, materiais, convenções, norma, versões do catálogo e dos motores, unidades e revisão. Resultados vinculados têm identidade própria e apontam para as entradas usadas. Estados de validade e metadados de emissão ficam registrados. Emissões com capítulos desatualizados identificam a lacuna e a revisão esperada.
- **Documento.** Estrutura versionada com seções, âncoras, tabelas, equações, avisos, figuras, referências cruzadas e anexos. Módulos declaram dados e capacidades de que dependem. A seleção usa IDs de ligação e combinação. As condições essenciais de validade e as pendências ficam presentes nos perfis resumidos.
- **Apresentação.** Prévia e HTML portátil usam o mesmo documento. O PDF usa regras de paginação para papel A4, tabelas longas, cabeçalhos, legendas, fontes e numeração. A publicação inclui identidade, revisão, referência normativa, data e responsáveis informados pelo projeto.
- **Auditoria.** O pacote registra integridade e versões dos dados, figuras, relatórios e anexos. As diferenças entre revisões usam os mesmos identificadores e mantêm a origem de cada valor. Quando o usuário inclui artefatos do solver, o manifesto aponta a combinação e a malha.

## Conteúdo do memorial

| Capítulo | Conteúdo esperado |
| --- | --- |
| Identificação e conclusão | Projeto, vínculo, revisão, versão, edição normativa, estado da ligação e combinações críticas. |
| Geometria e materiais | Seções reais, peças, chapas, furos, fixadores, soldas, vistas, cotas, unidades e procedência. |
| Esforços | Seis componentes simultâneas, seção de referência, eixos e sentidos, excentricidades, transferência, combinação e condição de majoração. |
| Estados-limites | Solicitação, resistência, utilização, estado, fórmula e valores intermediários disponíveis, fonte, hipótese e limite de aplicação. Valores históricos e cálculos paramétricos têm proveniências próprias. |
| MEF e pós-processamento | Idealização, malha, vínculos e cargas, equilíbrio e convergência. Campos registram unidade, malha, localização, método de processamento, amplificação e limites do modelo. |
| Quantitativos e vistas | Lista por montagem e peça, unidades, critérios para massa, áreas e comprimentos, cortes e identificação das vistas. |
| Rigidez da ligação | Curva, eixos, unidade, faixa, tipo e origem quando a propriedade estiver qualificada. |
| Referências e anexos | Edição, página, cláusula, domínio e dados de reprodução selecionados pelo usuário. |

## Ordem de entrega

| Etapa | Issues |
| --- | --- |
| Fundação | [#91](https://github.com/PFelipe23/connect-struct/issues/91) snapshot, [#92](https://github.com/PFelipe23/connect-struct/issues/92) documento. |
| Primeira emissão LCHS | [#94](https://github.com/PFelipe23/connect-struct/issues/94) memória por verificação, [#95](https://github.com/PFelipe23/connect-struct/issues/95) esforços e envelope, [#93](https://github.com/PFelipe23/connect-struct/issues/93) HTML, [#96](https://github.com/PFelipe23/connect-struct/issues/96) PDF. |
| Configuração e capítulos de engenharia | [#100](https://github.com/PFelipe23/connect-struct/issues/100) perfis de relatório, [#98](https://github.com/PFelipe23/connect-struct/issues/98) vistas, [#97](https://github.com/PFelipe23/connect-struct/issues/97) quantitativos, [#99](https://github.com/PFelipe23/connect-struct/issues/99) MEF, [#101](https://github.com/PFelipe23/connect-struct/issues/101) rigidez. |
| Auditoria e qualificação | [#103](https://github.com/PFelipe23/connect-struct/issues/103) revisões, [#104](https://github.com/PFelipe23/connect-struct/issues/104) pacote de auditoria, [#102](https://github.com/PFelipe23/connect-struct/issues/102) testes de referência. |
| Documentação de conjuntos | [#105](https://github.com/PFelipe23/connect-struct/issues/105) caderno de várias ligações. |

O corte inicial de aceitação combina os projetos LCHS de dois e três parafusos, uma combinação com ações fora do domínio e uma edição após cálculo. A validação compara números, unidades, referências e estados entre tela, HTML e PDF. A qualificação do MEF agrega falha de execução, falta de convergência e rastreio entre a malha e os campos publicados. As mudanças de apresentação usam os mesmos casos na [galeria de renders](renders/README.md).
