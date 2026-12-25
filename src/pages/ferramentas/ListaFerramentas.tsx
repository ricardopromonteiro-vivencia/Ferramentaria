import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { eGestor } from '../../app/navegacao'
import { useAuth } from '../../auth/contexto'
import {
  Aviso,
  Card,
  CardHeader,
  classesBotao,
  DataTable,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  type Coluna,
} from '../../components/ui'
import { BotoesExportar } from '../../features/exportacao/BotoesExportar'
import { tabelaFerramentas } from '../../features/exportacao/dados'
import { descreverFiltroFerramentas } from '../../features/exportacao/documentos'
import { useUrlsAssinadas } from '../../features/anexos/api'
import { caminhoMiniatura } from '../../features/anexos/ficheiros'
import { useCategorias, useFerramentas } from '../../features/ferramentas/api'
import {
  FILTRO_FERRAMENTAS_INICIAL,
  filtrarFerramentas,
  type FiltroFerramentas,
} from '../../features/ferramentas/filtro'
import { ePessoal, etiquetaEstado, localizacao, ROTULOS_DISPONIBILIDADE, type Ferramenta } from '../../features/ferramentas/modelo'
import type { Disponibilidade } from '../../lib/database.types'

function Miniatura({ url, nome }: { url?: string; nome: string }) {
  return (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-base bg-fundo">
      {url && <img src={url} alt={`Fotografia de ${nome}`} className="h-full w-full object-cover" loading="lazy" />}
    </div>
  )
}

const colunasBase: Coluna<Ferramenta>[] = [
  {
    chave: 'codigo',
    titulo: 'Código',
    render: (f) => <span className="font-mono text-xs">{f.codigo_interno}</span>,
  },
  {
    chave: 'nome',
    titulo: 'Ferramenta',
    ocultarEmCartao: true,
    render: (f) => <span className="font-semibold text-marinho">{f.nome}</span>,
  },
  { chave: 'categoria', titulo: 'Categoria', render: (f) => f.categoria?.nome ?? '' },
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

export function ListaFerramentas() {
  const { perfil } = useAuth()
  const gestor = eGestor(perfil?.papel)
  const navegar = useNavigate()
  const { data: ferramentas = [], isPending, error } = useFerramentas()
  const { data: categorias = [] } = useCategorias()
  const [filtro, setFiltro] = useState<FiltroFerramentas>(FILTRO_FERRAMENTAS_INICIAL)

  const filtradas = useMemo(() => filtrarFerramentas(ferramentas, filtro), [ferramentas, filtro])
  const { data: miniaturas = {} } = useUrlsAssinadas(
    'fotos',
    filtradas.map((f) => (f.foto_path ? caminhoMiniatura(f.foto_path) : '')),
  )
  const urlMiniatura = (f: Ferramenta) => (f.foto_path ? miniaturas[caminhoMiniatura(f.foto_path)] : undefined)
  const colunas: Coluna<Ferramenta>[] = [
    {
      chave: 'foto',
      titulo: 'Foto',
      ocultarEmCartao: true,
      className: 'w-16',
      render: (f) => <Miniatura url={urlMiniatura(f)} nome={f.nome} />,
    },
    ...colunasBase,
  ]
  const pessoais = filtro.ambito === 'pessoais'
  const totalVisivel = ferramentas.filter(
    (f) => f.arquivada === filtro.arquivadas && ePessoal(f) === pessoais,
  ).length

  const alterar = <K extends keyof FiltroFerramentas>(chave: K, valor: FiltroFerramentas[K]) =>
    setFiltro((f) => ({ ...f, [chave]: valor }))

  return (
    <>
      <PageHeader
        titulo="Ferramentas"
        descricao={
          gestor
            ? 'Estado e localização de cada ferramenta da ferramentaria. As pessoais (posse permanente) estão no filtro Pertence a.'
            : 'Estado e localização de cada ferramenta da ferramentaria.'
        }
        acoes={
          gestor && (
            <>
              <Link to="/etiquetas" className={classesBotao('secundario')}>
                Etiquetas
              </Link>
              <Link to="/ferramentas/categorias" className={classesBotao('secundario')}>
                Categorias
              </Link>
              <Link to="/ferramentas/nova" className={classesBotao('destaque')}>
                Nova ferramenta
              </Link>
            </>
          )
        }
      />

      <Card>
        <CardHeader
          titulo={
            filtro.arquivadas
              ? pessoais ? 'Ferramentas pessoais arquivadas' : 'Ferramentas arquivadas'
              : pessoais ? 'Ferramentas pessoais' : 'Inventário'
          }
          descricao={`${filtradas.length} de ${totalVisivel} ferramentas`}
          acoes={
            gestor && (
              <BotoesExportar
                desativado={filtradas.length === 0}
                obter={() =>
                  tabelaFerramentas(
                    filtradas,
                    descreverFiltroFerramentas(filtro, categorias.find((c) => c.id === filtro.categoriaId)?.nome),
                  )
                }
              />
            )
          }
        />
        <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
          <Input
            rotulo="Pesquisar"
            type="search"
            placeholder="Nome, código, local ou pessoa"
            value={filtro.pesquisa}
            onChange={(e) => alterar('pesquisa', e.target.value)}
          />
          <Select rotulo="Categoria" value={filtro.categoriaId} onChange={(e) => alterar('categoriaId', e.target.value)}>
            <option value="todas">Todas</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Select>
          <Select
            rotulo="Estado"
            value={filtro.disponibilidade}
            onChange={(e) => alterar('disponibilidade', e.target.value as Disponibilidade | 'todas')}
          >
            <option value="todas">Todos</option>
            {(Object.keys(ROTULOS_DISPONIBILIDADE) as Disponibilidade[]).map((d) => (
              <option key={d} value={d}>
                {ROTULOS_DISPONIBILIDADE[d]}
              </option>
            ))}
          </Select>
          <Select
            rotulo="Localização"
            value={filtro.localizacao}
            onChange={(e) => alterar('localizacao', e.target.value as FiltroFerramentas['localizacao'])}
          >
            <option value="todas">Todas</option>
            <option value="ferramentaria">Na ferramentaria</option>
            <option value="em_posse">Na posse de alguém</option>
          </Select>
          {gestor && (
            <Select
              rotulo="Pertence a"
              value={filtro.ambito}
              onChange={(e) => alterar('ambito', e.target.value as FiltroFerramentas['ambito'])}
            >
              <option value="ferramentaria">Ferramentaria</option>
              <option value="pessoais">Ferramentas pessoais</option>
            </Select>
          )}
          {gestor && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
              <input
                type="checkbox"
                checked={filtro.arquivadas}
                onChange={(e) => alterar('arquivadas', e.target.checked)}
                className="h-4 w-4 accent-marinho"
              />
              Mostrar apenas ferramentas arquivadas
            </label>
          )}
        </div>
        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={filtradas}
            chaveLinha={(f) => f.id}
            tituloCartao={(f) => (
              <span className="flex items-center gap-3">
                <Miniatura url={urlMiniatura(f)} nome={f.nome} />
                {f.nome}
              </span>
            )}
            aoClicar={(f) => navegar(`/ferramentas/${f.id}`)}
            aCarregar={isPending}
            vazio={
              ferramentas.length > 0 && (totalVisivel > 0 || !pessoais)
                ? 'Nenhuma ferramenta corresponde aos filtros.'
                : pessoais
                  ? 'Não há ferramentas pessoais. Indique o dono ao criar ou editar uma ferramenta.'
                  : gestor
                    ? 'Ainda não há ferramentas. Crie primeiro as categorias e depois a primeira ferramenta.'
                    : 'Ainda não há ferramentas registadas.'
            }
          />
        )}
      </Card>
    </>
  )
}
