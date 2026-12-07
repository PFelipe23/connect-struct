# Licenças, instalação e alternativas

O código do Connect-Struct tem licença GPL-3.0, alinhada à licença da origem do catálogo de dimensões W. O recorte do arquivo de perfis mantém a origem no código e no memorial. O manual Gerdau é referenciado externamente. Nenhuma cópia do manual, do AISC ou de normas ABNT acompanha o projeto.

| Tecnologia | Uso / avaliação | Versão e licença aplicável |
|---|---|---|
| Gmsh | Malha 2D com geometria OCC e nós incorporados. Executável externo. | 4.15.2 conferida. [GPL v2 ou posterior com exceção descrita pelo projeto](https://gmsh.info/doc/texinfo/gmsh.html#License). |
| CalculiX CrunchiX | Análise de tensão plana e resultados por processo externo. | Debian calculix-ccx 2.20-1 ensaiado. [Copyright do pacote](https://sources.debian.org/copyright/license/calculix-ccx/2.20-1/) registra GPL v2 para o núcleo e licenças separadas em partes de terceiros. |
| Open CASCADE Technology | Via kernel OCC do Gmsh. Nenhum vínculo direto na aplicação. | Versão vinculada depende da distribuição do Gmsh. [LGPL 2.1 com exceção](https://dev.opencascade.org/resources/licensing). |
| PrePoMax | Candidato a inspecionar decks INP e resultados CalculiX durante o desenvolvimento. Importação específica do deck ainda não ensaiada. | [Projeto e documentação de distribuições](https://prepomax.fs.um.si/). Não empacotado. Conferir licença da distribuição selecionada antes de incorporar. |
| Code_Aster | Candidato para comparação independente de cascas, contato e não linearidade. Nenhum adaptador na versão inicial. | [Projeto](https://www.code-aster.org/). Software distribuído sob GPL. A versão específica ainda não foi selecionada nem validada. |
| React / Three.js | Interface e visualização. | MIT. Versões exatas no arquivo de lock e textos de licença nas dependências. |

A aplicação troca arquivos pela linha de comando e não incorpora, vincula ou redistribui binários Gmsh/CalculiX. Qualquer instalador monolítico ou uso de SDK requer análise dos termos da versão escolhida, inclusive bibliotecas de terceiros e obrigações de distribuição. O código do projeto não é uma avaliação jurídica de redistribuição.
