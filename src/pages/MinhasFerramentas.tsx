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
