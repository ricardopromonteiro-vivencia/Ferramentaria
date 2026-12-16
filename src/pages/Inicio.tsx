import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/contexto'
import { Aviso, Card, CardBody, CardHeader, classesBotao, DataTable, PageHeader, StatusBadge } from '../components/ui'
import type { Coluna } from '../components/ui'
import { useFerramentas } from '../features/ferramentas/api'
import { contarFerramentas } from '../features/ferramentas/filtro'
import { etiquetaEstado, localizacao, type Ferramenta } from '../features/ferramentas/modelo'

const colunas: Coluna<Ferramenta>[] = [
  { chave: 'codigo', titulo: 'Código', render: (f) => <span className="font-mono text-xs">{f.codigo_interno}</span> },
  { chave: 'nome', titulo: 'Ferramenta', render: (f) => f.nome, ocultarEmCartao: true },
  {
    chave: 'estado',
    titulo: 'Estado',
    render: (f) => {
      const e = etiquetaEstado(f)
      return <StatusBadge estado={e.estado} texto={e.texto} />
    },
  },
  { chave: 'localizacao', titulo: 'Localização', render: (f) => localizacao(f) },
]

export function Inicio() {
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const { data: ferramentas = [], isPending, error } = useFerramentas()
  const contagens = useMemo(() => contarFerramentas(ferramentas), [ferramentas])
  const emUso = useMemo(
    () => ferramentas.filter((f) => !f.arquivada && f.disponibilidade === 'em_uso'),
    [ferramentas],
  )

  const indicadores = [
    { rotulo: 'Total', valor: contagens.total },
    { rotulo: 'Disponíveis', valor: contagens.disponivel },
    { rotulo: 'Em uso', valor: contagens.em_uso },
    { rotulo: 'Indisponíveis', valor: contagens.indisponivel },
  ]

  return (
    <>
      <PageHeader
        titulo="Início"
        descricao={perfil ? `Bem-vindo, ${perfil.nome}.` : undefined}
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

      {error && (
        <Aviso tipo="erro" className="mb-4">
          {error.message}
        </Aviso>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicadores.map((i) => (
          <Card key={i.rotulo} className="border-t-[3px] border-t-marinho">
            <CardBody>
              <div className="rotulo text-xs text-texto-suave">{i.rotulo}</div>
              <div className="mt-1 font-display text-3xl font-semibold text-marinho">{isPending ? '...' : i.valor}</div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader titulo="Ferramentas em uso" descricao="Ferramentas que estão neste momento na posse de alguém." />
        <DataTable
          colunas={colunas}
          linhas={emUso}
          chaveLinha={(f) => f.id}
          tituloCartao={(f) => f.nome}
          aoClicar={(f) => navegar(`/ferramentas/${f.id}`)}
          aCarregar={isPending}
          vazio="Nenhuma ferramenta em uso."
        />
      </Card>
    </>
  )
}
