# Exportação de dados

Só administradores e responsáveis veem estes botões. Os ficheiros são gerados no navegador, sem passar por servidores externos.

| Onde | O que exporta | Formatos |
| --- | --- | --- |
| Ferramentas, no cabeçalho do inventário | A lista com os filtros ativos (pesquisa, categoria, estado, localização, arquivadas). Os filtros ficam escritos no ficheiro. | Excel, CSV, PDF |
| Auditoria, no cabeçalho | Todos os registos que correspondem aos filtros, não só a página visível. | Excel, CSV, PDF |
| Exportar dados (menu) | Utilizações iniciadas num período, ou manutenção, inspeções e licenças com data nesse período. | Excel, CSV, PDF |
| Ficha da ferramenta, "Ficha em PDF" | Dados, histórico de utilização, manutenção e histórico de estado. | PDF |
| Dashboard, "Relatório em PDF" | Indicadores, rankings e situação atual do período escolhido. | PDF |

## Detalhes

- CSV: UTF-8 com BOM, separador ponto e vírgula e decimais com vírgula, para abrir diretamente no Excel em português.
- Texto que começa por `=`, `+`, `-` ou `@` recebe um apóstrofo no CSV, para o Excel não o executar como fórmula.
- Limite de 20 000 linhas por ficheiro. Acima disso, reduza o período ou aplique filtros.
- O PDF usa o logótipo de `public/logo.png`. Se não estiver acessível, o documento sai sem logótipo.
- Excel e PDF só são carregados quando se clica no botão, por isso não pesam no arranque da aplicação.
