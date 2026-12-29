import { useState } from 'react'
import { eGestor } from '../../app/navegacao'
import { Button, Card, CardBody, CardHeader, StatusBadge } from '../../components/ui'
import { formatarDataHoraCurta } from '../../lib/datas'
import type { Perfil } from '../../lib/database.types'
import { useUtilizadores } from '../utilizadores/api'
import { descreverPosse, type Ferramenta } from '../ferramentas/modelo'
import { DialogoUtilizacao, type TipoAcao } from './DialogoUtilizacao'
import { emAtraso, textoPrevisao, type UtilizacaoDetalhada } from './modelo'

type AcoesUtilizacaoProps = {
  ferramenta: Ferramenta
  /** Utilização em curso, se existir. */
  aberta?: UtilizacaoDetalhada
  perfil: Perfil
  aoMensagem: (mensagem: { tipo: 'sucesso' | 'erro'; texto: string }) => void
}

/** Estado de posse e botões de levantar, devolver, atribuir e transferir. */
export function AcoesUtilizacao({ ferramenta: f, aberta, perfil, aoMensagem }: AcoesUtilizacaoProps) {
  const gestor = eGestor(perfil.papel)
  const { data: utilizadores = [] } = useUtilizadores()
  const [acao, setAcao] = useState<TipoAcao | null>(null)

  if (f.arquivada) return null

  const minha = f.utilizador_em_posse === perfil.id
  const atrasada = aberta ? emAtraso(aberta) : false

  return (
    <Card>
      <CardHeader titulo="Utilização" />
      <CardBody className="flex flex-col gap-4">
        {f.disponibilidade === 'disponivel' && (
          <p className="text-sm">
            Disponível na ferramentaria: <strong>{f.local_fisico}</strong>.
          </p>
        )}

        {f.disponibilidade === 'indisponivel' && (
          <p className="text-sm">
            Indisponível. Não pode ser levantada enquanto não voltar a estar disponível.
          </p>
        )}

        {f.disponibilidade === 'em_uso' && (
          <div className="flex flex-col gap-1 text-sm">
            <p>
              Na posse de <strong>{descreverPosse(f.posse?.nome, f.posse_externa)}</strong>
              {minha && ' (você)'}
              {aberta && <> desde {formatarDataHoraCurta(aberta.inicio)}</>}.
            </p>
            {aberta && (
              <p className="flex flex-wrap items-center gap-2">
                Devolução prevista: <strong>{textoPrevisao(aberta)}</strong>
                {atrasada && <StatusBadge estado="indisponivel" texto="Em atraso" />}
              </p>
            )}
            {aberta?.notas && <p className="text-texto-suave">{aberta.notas}</p>}
            {!minha && (
              <p className="text-texto-suave">
                Se precisar desta ferramenta, pode levantá-la diretamente: a posse passa para si, sem passar pela
                ferramentaria.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {f.disponibilidade === 'disponivel' && (
            <Button variante="destaque" onClick={() => setAcao('levantar')}>
              Levantar
            </Button>
          )}
          {f.disponibilidade === 'em_uso' && !minha && (
            <Button variante="destaque" onClick={() => setAcao('levantar')}>
              Levantar
            </Button>
          )}
          {f.disponibilidade === 'em_uso' && (minha || gestor) && (
            <Button variante={minha ? 'destaque' : 'primario'} onClick={() => setAcao('devolver')}>
              Devolver
            </Button>
          )}
          {gestor && f.disponibilidade === 'disponivel' && (
            <Button variante="secundario" onClick={() => setAcao('atribuir')}>
              Atribuir a utilizador
            </Button>
          )}
          {gestor && f.disponibilidade === 'em_uso' && (
            <Button variante="secundario" onClick={() => setAcao('transferir')}>
              Transferir
            </Button>
          )}
        </div>
      </CardBody>

      {acao && (
        <DialogoUtilizacao
          tipo={acao}
          ferramenta={{ id: f.id, nome: f.nome }}
          estadoAtual={f.estado_conservacao}
          posseId={f.utilizador_em_posse}
          posseNome={f.posse?.nome}
          utilizadores={utilizadores}
          aoFechar={() => setAcao(null)}
          aoConcluir={(texto) => {
            setAcao(null)
            aoMensagem({ tipo: 'sucesso', texto })
          }}
        />
      )}
    </Card>
  )
}
