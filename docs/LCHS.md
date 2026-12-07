# LCHS — domínio, referência e validação

**Fonte principal:** [Gerdau, *Ligações para Estruturas de Aço — Guia Prático para Estruturas com Perfis Laminados*, 7ª edição, 2018](https://gsn.gerdau.com/sites/gsn_gerdau/files/downloadable_files/Manual%20Liga%C3%A7%C3%B5es%20para%20Estruturas%20de%20A%C3%A7o.pdf). Usa-se a numeração impressa. Cap. 5, §§ 5.1–5.5, pp. 95–102. A p. 13 identifica NBR 8800:2008, AISC 13ª ed., AWS D1.1/D1.1M:2008 e ASTM A325. A p. 15 limita as tabelas a cargas estáticas. A p. 9 exclui os elementos-suportes das verificações tabeladas. A edição 2024 ainda não tem implementação. Os outros capítulos figuram como índice de famílias planejadas.

## Hipóteses, geometria e carregamento

- Viga horizontal e pilar vertical, W laminados, a 90° da mesa; chapa ASTM A36; perfis ASTM A572 Gr. 50; parafuso ASTM A325N tipo 1; E70XX. Valores adotados em MPa: chapa 250/400, perfis 345/450 (fy/fu), parafuso fu 825 e solda fu 485. Conceitos, classes e áreas dos parafusos nas pp. 13–15. Para fabricação, confirme materiais e dimensões com fornecedores.
- A vista usa seções I sem filetes de laminação e simplifica porcas, roscas e arruelas. Exibe os furos padrão nas duas peças. Alturas, espessuras e larguras vêm do [catálogo do Open Structural Analysis, commit 3a504c9b](https://github.com/ricardocorsini/open-structural-analysis/blob/3a504c9b900690427a1ee41d1005005de193f52a/osa/data/sections_steel.json), identificado pelo projeto como catálogo Gerdau. Essa fonte não traz raios ou propriedades tabuladas para o recorte. As propriedades de área e módulo da chapa são calculadas. O raio conhecido pode restringir a altura livre da viga. Confirmar interferências junto às raízes, montagem, tolerâncias, rosca e dimensões do conector permanece obrigatório. A validação de ferramenta e pega usa envelopes preliminares, sem simulação de acesso ou montagem.
- O deslocamento vertical posiciona o centro da chapa e dos filetes em relação ao centro do trecho do pilar, em z = 0. O comprimento desse trecho é a maior altura de seção entre viga e pilar mais 270 mm. A geometria só é aceita quando a chapa e os filetes ficam inteiramente no trecho, inclusive no limite. No exemplo, 573 mm de pilar e 230 mm de chapa dão uma faixa de ±171,5 mm. Essa faixa geométrica não representa comprimento efetivo nem verificação de resistência do suporte.
- O raio da raiz informado deve estar entre 0 e 100 mm, ser menor que a metade da altura entre mesas (`d/2 − tf`) e não exceder o balanço da mesa ao lado da alma (`(bf − tw)/2`). O programa ainda verifica se a chapa e o envelope da ferramenta cabem na altura restante. Campo vazio mantém a conferência da raiz pendente. Zero registra explicitamente que o raio foi informado como zero.
- Uma linha vertical de 2–6 parafusos, furos padrão, corte simples com rosca no plano, folga mínima de 10 mm, dois filetes de extensão total e pernas iguais. Regra de espessura conforme § 5.1.2: min 6,3 mm para 2–5 parafusos, 8 mm para 6, e max(altura/64, mínimo); máximo db/2 + 2 mm. A expressão 0,2 da p. 99 usa a convenção em cm e é interpretada com a redação explícita da p. 95. O critério de altura superior a 2g é apresentado como recomendação do manual. A profundidade/posição do furo é comum a chapa e alma, e o programa rejeita geometria que interrompe as mesas. Só está implementada esta topologia, sem recortes ou enrijecedores.
- x aponta da face do pilar para a viga, z para cima, y completa a base destra. N, Vy, Vz em kN, Mt, My, Mz em kN·m. Cargas no centro geométrico do grupo e no plano da chapa. A transformação é Mₒ = Mₚ + (rₒ→ₚ × F), com conversão mm→m. Para Vz = −102 kN, r = (75,0,0) mm e My na solda = +7,65 kN·m. O manual despreza a excentricidade transversal da meia-soma das espessuras de chapa e alma. A orientação desta aplicação é fixa; offsets permitem posicionar o conjunto na mesa.
- Implementado caso § 5.4.1, Vz descendente, estático e já majorado. As combinações com qualquer outra componente simultânea, sinal inverso ou sem majoração ficam pendentes. A aproximação Nd = 25% de Vdmax com Vd igual à metade de Vdmax na p. 99 pertence a outro cenário e não é aplicada.

## Comparação do exemplo

A p. 96 calcula 30 × 1,4 + 40 × 1,5 = 102 kN. Não define a massa linear da viga W 310 nem o pilar. O exemplo digital escolhe W 310 × 21,0 e pilar W 310 × 60,0 (H) para visualização. As tabelas nas pp. 101–102 descrevem linha com passo 75 mm, bordas verticais 40 mm, gabarito 75 mm, borda horizontal 40 mm, folga 10 mm, chapa A36 de 6,3 mm, furos padrão de 21 mm para parafusos A325N 3/4″ e filetes de 5 mm E70XX. Resultam alturas de 155 e 230 mm e largura de 115 mm.

| Grandeza | 2 parafusos · 20-B | 3 parafusos · 30-B |
|---|---:|---:|
| Vd (kN) | 102 | 102 |
| Rd tabelada com Nd = 0 (kN) | 60 | 120 |
| Corte de parafusos reconstruído (kN) | 61,31 | 121,92 |
| Diferença corte calculado / Rd tabelada | +2,19% | +1,60% |
| Comparação histórica | Excede | Abaixo da resistência tabelada |

A extração dos valores tabelados tem tolerância nominal de zero, e a comparação entre a resistência do grupo e o valor tabelado tem tolerância de 3% para estes dois casos. A segunda comparação confirma a ordem de grandeza e a decisão do exemplo. A resistência tabelada é do conjunto e pode refletir arredondamento ou outras verificações. Ela não é reaproveitada após mudar a geometria de referência. A tolerância não é critério de engenharia para outras famílias.

Memória independente do caso de três parafusos: Ab = 285 mm² e c = 1,75, então 0,40 × 285 × 825 × 1,75 / 1,35 = 121,92 kN. Chapa: W = 6,3 × 230² / 6 = 55.545 mm³, dando My,Rd = 12,624 kN·m. Para bloco da chapa, Agv = 1.197 mm², Anv = 834,75 mm² e Ant = 179,55 mm². O menor dos dois caminhos dá 186,20 kN. Nos filetes, a = 5/√2 = 3,536 mm, A = 2aL, W = 2aL²/6. A resultante elástica é 137,81 MPa para 102 kN, ante 215,56 MPa no modelo de metal de solda adotado.

## Correspondência por verificação

| Linha | Origem | Aplicação e diferenças |
|---|---|---|
| Corte dos parafusos | § 5.4.1 p. 96; 6.3.3.2; AISC 13ª, tabela 7-7 | Para os dois arranjos históricos, 0,40 Ab fub c / 1,35 com c do manual. Para variantes, corte unitário e distribuição vetorial elástica V/n e Mzi/Σzi². Esta distribuição modela o grupo para a excentricidade de projeto adotada e não é uma reprodução do centro instantâneo AISC. |
| Pressão de contato e rasgamento | p. 97; 6.3.3.3 | Capacidades 2,4 db t fu / 1,35 e 1,2 lf t fu / 1,35. A demanda vetorial elástica é comparada por furo com uma folga plana conservadora, não com o fator c global. |
| Bloco | pp. 97–98; 6.5.6 | Menor dos caminhos de escoamento e ruptura no cisalhamento, ambos com ruptura à tração, sem excentricidade no mecanismo. Dedução dh+2 mm. A geometria customizada da alma usa a distância real g−folga, igual a g−10 mm na referência. |
| Seções bruta e líquida ao corte | p. 98; 6.5.5 | 0,60 A fy / 1,10 e 0,60 An fu / 1,35. Para a alma adotou-se a altura livre entre mesas, deduzindo as raízes quando informadas. É uma opção conservadora que difere de H, altura total da viga conforme p. 374. |
| Flexão da chapa | p. 98 e p. 375 | W elástico bruto e W líquido geométrico, com deduções de dh+2 mm simétricas. Aplica-se V × e também à seção líquida como envoltória. |
| Filetes, metal de solda | p. 99 como contexto; cálculo elástico próprio | Garganta a = perna/√2 para filete de pernas iguais, L efetivo igual à altura. Combinação de V/(2aL) com M/(2aL²/6) e resistência de 0,60 fu/1,35 de referência. Sem bônus direcional. |
| Metal-base junto à solda | p. 99; 6.2.5.1, Tabela 8 / AISC 13ª, tabela 8-4 | Expressão histórica dependente de c fica pendente. Checagens da chapa separadas não substituem a expressão. Limites de execução, verificação de metal-base junto ao filete e processo de soldagem requerem qualificação. |
| Instabilidade local inicial | pp. 95 e 99 | Restrições de espessura como controle de domínio. Não é análise de flambagem. |
| Pilar e suporte | p. 9 e notas das pp. 101–102 | Mesa, alma, cargas locais, estabilidade, resistência de enrijecedores e necessidade de reforço ficam pendentes, sem conclusão global. |

## Caso MEF executado e limites

A interface e o solver usam o contrato `solver/lchs-domain.json` para os limites do modelo MEF da chapa. A largura admissível vai de 30 a 400 mm, inclusive. A linha de carga deve ficar dentro da largura, e os centros dos furos extremos devem ficar dentro da altura. O painel informa a restrição antes da execução. Esses critérios operacionais são independentes do domínio das verificações analíticas.

O modelo usa a mesma altura, largura, espessura, passo, excentricidade e cortante da entrada paramétrica. O OCC do Gmsh gera a superfície média retangular no plano x–z. A borda x=0 restringe uₓ e uᶻ e idealiza um suporte perfeitamente rígido. Os centros dos furos são pontos incorporados à malha, com Vz/n aplicado no nó associado. Triângulos MSH 2.2 são mapeados para CPS3 do CalculiX. E = 200.000 MPa e ν = 0,3. Sem trecho de barra, furos físicos, contatos, elementos de parafuso, solda explícita, plasticidade, pré-tensão, atrito ou grandes deslocamentos. Esse submodelo permite verificar transferência, equilíbrio e resposta elástica da chapa. Não estima resistência de nenhum componente, rigidez rotacional global ou força real em parafuso.

Gmsh 4.15.2 / CalculiX 2.20, caso de 102 kN:

| Tamanho nominal (mm) | Triângulos | Qualidade mínima | uᶻ da sonda (mm) | Pico bruto von Mises (MPa) |
|---:|---:|---:|---:|---:|
| 24 | 194 | 0,754 | −0,09072 | 239,03 |
| 12 | 732 | 0,786 | −0,09234 | 433,07 |
| 6 | 2832 | 0,752 | −0,09279 | 1007,74 |

A métrica de qualidade é 4√3 × área / soma dos quadrados dos lados. O Gmsh recebe tamanho pela metade no entorno dos pontos de carga. Sonda: interpolação linear de uᶻ no meio da borda livre, fora dos pontos carregados. O critério numérico de variação entre as duas malhas mais finas é 5%, observado 0,486%. Cada malha fecha força e momento com erro relativo menor que 0,01%, ante as reações esperadas +102 kN e −7,65 kN·m. O pico é de tensões não suavizadas nos pontos de integração e localizado pelo centroide do elemento no visualizador. Varia substancialmente por causa das singularidades das forças nodais e não pode ser comparado com fy para aprovar a ligação. Não se extrapola a convergência da sonda para os picos ou outros modelos.

## Próximas qualificações

Verificar independentemente os caminhos de carga das variantes, o metal-base junto aos filetes e o elemento-suporte antes de uso de projeto. Ampliar o catálogo com ficha original, raios, propriedades de seção e fixadores certificados. Adicionar modelos de conectores, contatos, instabilidade, forças combinadas e famílias um a um, com documentação de versões normativas. O modelo ainda não exporta mola para análise global. Integração com catálogo assinado e Launcher depende de um contrato de distribuição e publicação separado.
