import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/contexto'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  PageHeader,
  StatusBadge,
  type Coluna,
} from '../components/ui'
import { useUrlsAssinadas } from '../features/anexos/api'
import { caminhoMiniatura } from '../features/anexos/ficheiros'
import { Miniatura } from '../features/anexos/Miniatura'
import { useFerramentas } from '../features/ferramentas/api'
import { etiquetaEstado, ePessoal } from '../features/ferramentas/modelo'
import { useTodosAlertas } from '../features/manutencao/api'
import {
  descreverPrazo,
  ESTADO_UI,
  estadoAlerta,
  ordenarPorUrgencia,
  ROTULOS_TIPO_ALERTA,
} from '../features/manutencao/modelo'
import { formatarDataLocal } from '../lib/datas'
import { useUtilizacoesDoUtilizador } from '../features/utilizacoes/api'
import { DialogoUtilizacao } from '../features/utilizacoes/DialogoUtilizacao'
import {
  duracaoUtilizacao,
  emAtraso,
  textoPrevisao,
  type UtilizacaoComFerramenta,
} from '../features/utilizacoes/modelo'
import { formatarDataHoraCurta } from '../lib/datas'

const colunasHistorico: Coluna<UtilizacaoComFerramenta>[] = [
  {
    chave: 'ferramenta',
    titulo: 'Ferramenta',
    ocultarEmCartao: true,
    render: (u) => (
      <Link to={`/ferramentas/${u.ferramenta_id}`} className="font-semibold text-marinho hover:underline">
        {u.ferramenta?.nome ?? 'Ferramenta removida'}
      </Link>
    ),
  },
  { chave: 'inicio', titulo: 'Levantada', render: (u) => formatarDataHoraCurta(u.inicio) },
  { chave: 'devolvido', titulo: 'Devolvida', render: (u) => (u.devolvido_em ? formatarDataHoraCurta(u.devolvido_em) : '-') },
  { chave: 'duracao', titulo: 'Duração', render: (u) => duracaoUtilizacao(u) },
  { chave: 'nota', titulo: 'Nota', render: (u) => u.notas_devolucao ?? '-' },
]

export function MinhasFerramentas() {
  const { perfil } = useAuth()
  const { data = [], isPending, error } = useUtilizacoesDoUtilizador(perfil?.id)
  const [aDevolver, setADevolver] = useState<UtilizacaoComFerramenta | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)

  const { data: todasFerramentas = [], isPending: aCarregarPessoais } = useFerramentas()
  const { data: alertas = [] } = useTodosAlertas()
  const [hoje] = useState(() => new Date())
  // Ferramentas pessoais (posse permanente): o dono consulta, a gestão trata das manutenções
  const pessoais = useMemo(
    () => todasFerramentas.filter((f) => ePessoal(f) && f.dono_id === perfil?.id && !f.arquivada),
    [todasFerramentas, perfil?.id],
  )
  const { data: miniaturas = {} } = useUrlsAssinadas(
    'fotos',
    pessoais.map((f) => (f.foto_path ? caminhoMiniatura(f.foto_path) : '')),
  )
  const emPosse = useMemo(() => data.filter((u) => !u.devolvido_em), [data])
  const historico = useMemo(() => data.filter((u) => u.devolvido_em), [data])

  return (
    <>
      <PageHeader
        titulo="As minhas ferramentas"
        descricao="Ferramentas que tem em sua posse e as que utilizou recentemente."
      />

      {mensagem && (
        <Aviso tipo="sucesso" aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem}
        </Aviso>
      )}
      {error && (
        <Aviso tipo="erro" className="mb-4">
          {error.message}
        </Aviso>
      )}

      <Card className="mb-6">
        <CardHeader titulo="Em minha posse" descricao={`${emPosse.length} ferramentas`} />
        {isPending ? (
          <CardBody>
            <p className="text-sm text-texto-suave">A carregar...</p>
          </CardBody>
        ) : emPosse.length === 0 ? (
          <CardBody>
            <p className="text-sm text-texto-suave">Não tem nenhuma ferramenta em sua posse.</p>
          </CardBody>
        ) : (
          <ul className="divide-y divide-linha">
            {emPosse.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <Link to={`/ferramentas/${u.ferramenta_id}`} className="font-semibold text-marinho hover:underline">
                    {u.ferramenta?.nome ?? 'Ferramenta removida'}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-suave">
                    <span className="font-mono">{u.ferramenta?.codigo_interno}</span>
                    <span>Desde {formatarDataHoraCurta(u.inicio)}</span>
                    <span>Devolução: {textoPrevisao(u)}</span>
                    {emAtraso(u) && <StatusBadge estado="indisponivel" texto="Em atraso" />}
                  </div>
                </div>
                <Button variante="primario" tamanho="sm" onClick={() => setADevolver(u)}>
                  Devolver
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(aCarregarPessoais || pessoais.length > 0) && (
        <Card className="mb-6">
          <CardHeader
            titulo="Ferramentas pessoais"
            descricao="Ficam sempre consigo e só você e a gestão as veem. A gestão regista as manutenções, calibrações e licenças."
          />
          {aCarregarPessoais ? (
            <CardBody>
              <p className="text-sm text-texto-suave">A carregar...</p>
            </CardBody>
          ) : (
            <ul className="divide-y divide-linha">
              {pessoais.map((f) => {
                const proprios = ordenarPorUrgencia(alertas.filter((a) => a.ferramenta_id === f.id && a.ativo)).map((a) => ({
                  ...a,
                  ...estadoAlerta(a, hoje),
                }))
                const estado = etiquetaEstado(f)
                return (
                  <li key={f.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                    <Miniatura url={f.foto_path ? miniaturas[caminhoMiniatura(f.foto_path)] : undefined} nome={f.nome} />
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link to={`/ferramentas/${f.id}`} className="font-semibold text-marinho hover:underline">
                        {f.nome}
                      </Link>
                      <span className="font-mono text-xs text-texto-suave">{f.codigo_interno}</span>
                      {f.disponibilidade === 'indisponivel' && <StatusBadge estado={estado.estado} texto={estado.texto} />}
                    </div>
                    {proprios.length === 0 ? (
                      <p className="mt-1 text-xs text-texto-suave">Sem datas de vencimento registadas.</p>
                    ) : (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {proprios.map((a) => (
                          <li key={a.id} className="flex items-center gap-2 text-xs text-texto-suave">
                            <span>
                              {ROTULOS_TIPO_ALERTA[a.tipo]} ({formatarDataLocal(a.data_vencimento)})
                            </span>
                            <StatusBadge estado={ESTADO_UI[a.nivel]} texto={descreverPrazo(a.dias)} />
                          </li>
                        ))}
                      </ul>
                    )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      )}
      <Card>
        <CardHeader titulo="Utilizações recentes" />
        <DataTable
          colunas={colunasHistorico}
          linhas={historico}
          chaveLinha={(u) => u.id}
          tituloCartao={(u) => u.ferramenta?.nome ?? 'Ferramenta removida'}
          aCarregar={isPending}
          vazio="Ainda não devolveu nenhuma ferramenta."
        />
      </Card>

      {aDevolver && (
        <DialogoUtilizacao
          tipo="devolver"
          ferramenta={{ id: aDevolver.ferramenta_id, nome: aDevolver.ferramenta?.nome ?? 'Ferramenta' }}
          aoFechar={() => setADevolver(null)}
          aoConcluir={(texto) => {
            setADevolver(null)
            setMensagem(texto)
          }}
        />
      )}
    </>
  )
}
