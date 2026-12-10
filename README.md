# Connect-Struct

Biblioteca paramétrica de ligações de aço do ecossistema OpenStruct. A versão 0.1 implementa a primeira família LCHS: viga W laminada ligada à mesa de um pilar W por chapa vertical simples, soldada com dois filetes e parafusada à alma da viga. As verificações são parciais e usam uma referência histórica. O programa não emite aprovação global da ligação.

Para a evolução do cálculo, veja o [estudo de implementação normativa](docs/NORMAS.md).

## Executar

Requer Node.js 24 LTS e npm. Para o MEF, instale Python 3.10+, Gmsh e CalculiX. Os comandos `gmsh` e `ccx` devem estar no PATH usado para iniciar a aplicação; `CONNECT_PYTHON` pode apontar para outro interpretador. Versões ensaiadas no Linux: Gmsh 4.15.2 e CalculiX 2.20. Um pacote Gmsh instalado via Python precisa também das bibliotecas de sistema exigidas pela distribuição. O aplicativo não instala os executáveis.

```sh
git clone https://github.com/PFelipe23/connect-struct.git
cd connect-struct
npm ci
npm run dev
```

Abra o endereço local mostrado pelo Vite. A vista tridimensional requer WebGL. Para conferir o build local, use `npm run build` e `npm run preview`. Os dois modos servem o cálculo MEF localmente pelo mesmo endpoint. Hospedar apenas a pasta `dist` permite usar o editor e as verificações analíticas, mas exige um serviço de solver compatível para o MEF. O middleware foi feito para execução local, com uma análise de cada vez.

1. Abra **Biblioteca** para escolher uma [família de conexão](docs/CONEXOES.md). Para o fluxo analítico e MEF da LCHS, selecione o exemplo de três parafusos ou abra [o JSON salvo](examples/lchs-w310-3-parafusos.json). A variante de dois parafusos tem [projeto próprio](examples/lchs-w310-2-parafusos.json).
2. Clique em uma peça na vista ou na legenda e ajuste o painel **Componentes**. Use o mouse para órbita e zoom. Transparência, corte, isolamento e vista explodida são recursos de inspeção.
3. Confira **Esforços** e as combinações simultâneas. Informe esforços de cálculo já majorados. Em **Verificações**, execute o cálculo ou compare quantidades discretas de parafusos.
4. Em **MEF**, escolha uma combinação e execute as três malhas. Clique no tamanho da malha para vê-la. O JSON exportado inclui malhas, logs e resultados.
5. Use **Salvar JSON** para o projeto ou **Memorial → Imprimir / salvar PDF** para a memória da revisão atual. Alterações invalidam análises anteriores. O projeto salva entradas, sem carregar resultados antigos como se fossem atuais.

A abertura e o salvamento usam a mesma validação para arquivos LCHS (v1) e da biblioteca (v2), com limite de 250 kB. É possível reabrir rascunhos com incompatibilidades geométricas que respeitem o formato do arquivo. Se faltar a identificação de uma combinação ou houver um campo inválido, o editor indica o que corrigir antes de baixar. Uma importação rejeitada preserva o projeto em edição.

## Arquitetura

O Connect-Struct começou como aplicativo independente. O portal [OpenStruct](https://github.com/ricardocorsini/openstruct-front) é um site editorial React/TypeScript/Vite e não tinha um aplicativo Connect-Struct para estender. O novo aplicativo adota a mesma base web, componentes de interface em português e organização por dados e domínio. Reutiliza o recorte W do catálogo do [Open Structural Analysis](https://github.com/ricardocorsini/open-structural-analysis). Não altera catálogo assinado, site, Launcher ou motor global de barras.

- `src/model.ts`: contrato JSON, tipologias, parâmetros, diagnósticos e transporte de esforços.
- `src/checks.ts`: propriedades, resistências, combinação e comparação histórica.
- `src/Viewer.tsx`: montagem paramétrica Three.js com seleção e filtros.
- `solver/lchs.py`: adaptador MEF com Gmsh/OCC, transferência MSH 2.2, deck CalculiX, extração de resultados e equilíbrio.
- `vite.config.ts`: serviço local de execução. A interface chama os executáveis como processos externos, usando entradas numéricas limitadas e diretórios temporários.

Leia [fundamentação, resultados e limites](docs/LCHS.md) e [licenças e ferramentas](docs/FERRAMENTAS.md).

Consulte também a [arquitetura proposta para relatórios](docs/RELATORIOS.md) e o [histórico de renders antes e depois](docs/renders/README.md).

```sh
npm test
npm run build
python3 solver/lchs.py < examples/lchs-mef-entrada.json > lchs-resultado.json
```
