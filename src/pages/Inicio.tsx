import { Link } from 'react-router-dom'
import { Card, CardBody, CardHeader, classesBotao, DataTable, PageHeader, StatusBadge } from '../components/ui'
import type { Coluna, Estado } from '../components/ui'

type LinhaExemplo = {
  id: string
  codigo: string
  nome: string
  estado: Estado
  localizacao: string
}

// Dados de demonstração apenas para validar o layout. Serão substituídos pelos dados do Supabase.
const EXEMPLO: LinhaExemplo[] = [
  { id: '1', codigo: 'FER-0001', nome: 'Chave dinamométrica 40-200 Nm', estado: 'disponivel', localizacao: 'Na ferramentaria: Armário A3' },
  { id: '2', codigo: 'FER-0002', nome: 'Rebarbadora 230 mm', estado: 'em_uso', localizacao: 'Na posse de João Silva' },
  { id: '3', codigo: 'FER-0003', nome: 'Multímetro digital', estado: 'reservado', localizacao: 'Na ferramentaria: Bancada 2' },
  { id: '4', codigo: 'FER-0004', nome: 'Macaco hidráulico 20 t', estado: 'indisponivel', localizacao: 'Na ferramentaria: Zona C' },
]

const colunas: Coluna<LinhaExemplo>[] = [
  { chave: 'codigo', titulo: 'Código', render: (l) => <span className="font-mono text-xs">{l.codigo}</span> },
  { chave: 'nome', titulo: 'Ferramenta', render: (l) => l.nome, ocultarEmCartao: true },
  { chave: 'estado', titulo: 'Estado', render: (l) => <StatusBadge estado={l.estado} /> },
  { chave: 'localizacao', titulo: 'Localização', render: (l) => l.localizacao },
]

const indicadores = [
  { rotulo: 'Disponíveis', valor: '0' },
  { rotulo: 'Em uso', valor: '0' },
  { rotulo: 'Indisponíveis', valor: '0' },
  { rotulo: 'A vencer', valor: '0' },
]

export function Inicio() {
  return (
    <>
      <PageHeader
        titulo="Início"
        descricao="Resumo da ferramentaria e acesso rápido às operações do dia a dia."
        acoes={
          <>
            <Link to="/ler" className={classesBotao('destaque')}>
              Ler código
            </Link>
            <Link to="/ferramentas" className={classesBotao('secundario')}>
              Ver ferramentas
            </Link>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicadores.map((i) => (
          <Card key={i.rotulo} className="border-t-[3px] border-t-marinho">
            <CardBody>
              <div className="rotulo text-xs text-texto-suave">{i.rotulo}</div>
              <div className="mt-1 font-display text-3xl font-semibold text-marinho">{i.valor}</div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader titulo="Movimentos recentes" descricao="Dados de demonstração do layout." />
        <DataTable colunas={colunas} linhas={EXEMPLO} chaveLinha={(l) => l.id} tituloCartao={(l) => l.nome} />
      </Card>
    </>
  )
}
