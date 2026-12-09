# Biblioteca paramétrica de conexões

A biblioteca abre a LCHS histórica e doze novas montagens. As novas variantes estão integradas ao editor de componentes, à visualização 3D, à entrada de combinações e ao memorial. O contorno das peças, os eixos de parafusos e chumbadores e os cordões vêm de um modelo geométrico em milímetros. A fonte histórica de cada arranjo está no [manual Gerdau, 7ª ed., 2018](https://gsn.gerdau.com/sites/gsn_gerdau/files/downloadable_files/Manual%20Liga%C3%A7%C3%B5es%20para%20Estruturas%20de%20A%C3%A7o.pdf).

| Família | Arranjo disponível | Referência e trabalho de qualificação |
| --- | --- | --- |
| LCHS | Chapa simples na alma, soldada à mesa do pilar | [Caso de cálculo histórico e MEF da chapa](LCHS.md) |
| LCHE | Chapa de extremidade entre mesas da viga, parafusada à mesa do pilar | Cap. 4, pp. 65–68 e 70 · [#51](https://github.com/PFelipe23/connect-struct/issues/51) |
| LCPP / LCSP | Par de cantoneiras. A ligação à alma usa parafusos na LCPP e filetes na LCSP | Cap. 3, pp. 19–24 · [#52](https://github.com/PFelipe23/connect-struct/issues/52) e [#129](https://github.com/PFelipe23/connect-struct/issues/129) |
| LMPA / LMPA-S | Chapa de cabeça, com extensão superior ou detalhes superior e inferior espelhados | Cap. 6, pp. 113–115 · [#67](https://github.com/PFelipe23/connect-struct/issues/67) a [#69](https://github.com/PFelipe23/connect-struct/issues/69) |
| LMSS | Chapa de alma parafusada e solda de penetração indicada nas mesas da viga | Cap. 7, pp. 143–144 · [#130](https://github.com/PFelipe23/connect-struct/issues/130) |
| LT / LMTS | Recorte de perfil W em T. Na LMTS, usa os T nas duas mesas e cantoneiras na alma | Cap. 8, pp. 157–159 · [#131](https://github.com/PFelipe23/connect-struct/issues/131) |
| EP1 / EP2 | Emenda alinhada diretamente ou com chapa de transição. Usa cantoneira auxiliar de posicionamento | Cap. 9, pp. 189–191 e 194 · [#70](https://github.com/PFelipe23/connect-struct/issues/70) a [#72](https://github.com/PFelipe23/connect-struct/issues/72) |
| PBR / PBE | Base com dois chumbadores entre mesas ou quatro chumbadores exteriores, placa, graute e bloco | Caps. 10–11, pp. 203–204, 219 e 235–237 · [#81](https://github.com/PFelipe23/connect-struct/issues/81) a [#85](https://github.com/PFelipe23/connect-struct/issues/85) |

## Operação

1. Execute `npm run dev`. Abra **Biblioteca** e escolha a família. Os templates novos têm parâmetros iniciais de demonstração e perfis compatíveis com a geometria representada.
2. Selecione as peças no 3D ou na legenda. Edite altura ou largura quando expostas pelo template, gabaritos, espessuras, posições do grupo, perfis, filetes ou parâmetros do bloco. As dimensões derivadas seguem as relações do arranjo escolhido. A checagem aponta furos fora dos contornos, interferências tratadas e incompatibilidades de perfis.
3. Informe **Esforços**. Em membros horizontais, `xℓ` aponta da interface para o membro, com `zℓ` vertical. Em emendas e bases, `xℓ` é `+Z`, `yℓ` é `+Y` e `zℓ` é `−X`. Os seis esforços são preservados por combinação. A distância da interface até a seção informada atua ao longo de `xℓ` no transporte `M_interface = M_entrada + r × F`, com conversão de mm para m. Compressão axial tem `N < 0`.
4. Em **Verificações**, confira a geometria. Nas bases, a demanda de pressão tem hipótese de placa em contato integral e distribuição linear. Para PBR o recorte é compressão centrada. Para PBE aceita compressão com momentos fletores enquanto a pressão mínima calculada é não negativa. O resultado é uma demanda em MPa. Contato parcial, deslizamento, levantamento, resistência do concreto e resistência de chumbadores permanecem sem verificação.
5. Exporte o projeto em **Salvar JSON** e imprima o **Memorial** da revisão em tela. [Exemplo LCHE](../examples/lche-geometria.json) · [Exemplo PBE](../examples/pbe-geometria.json)

A LCHS mantém projeto v1, fórmulas históricas parciais e seu solver local. As outras famílias usam projeto v2 e registram a NBR 8800:2024, Versão Corrigida 2025, como base prevista. A [auditoria da edição corrigida](https://github.com/PFelipe23/connect-struct/issues/116) e os casos de referência precedem a liberação das resistências. Rigidez, modelos MEF, verificação de juntas de penetração e detalhamento de fabricação estão pendentes nas novas variantes. Perfis e cantoneiras usam seções idealizadas, os cordões indicam a extensão e os fixadores têm representação simplificada. Somente as disposições listadas acima estão disponíveis.

[Render das montagens](renders/biblioteca/montagens-3d.png) · [Comparação da biblioteca antes e depois](renders/biblioteca/README.md)
