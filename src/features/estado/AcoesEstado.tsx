import { useState } from 'react'
import { Button, Card, CardBody, CardHeader, StatusBadge } from '../../components/ui'
import { ROTULOS_CONSERVACAO, ROTULOS_MOTIVO, type Ferramenta } from '../ferramentas/modelo'
import { DialogoEstado, type TipoAcaoEstado } from './DialogoEstado'

type AcoesEstadoProps = {
  ferramenta: Ferramenta
  aoMensagem: (mensagem: { tipo: 'sucesso' | 'erro'; texto: string }) => void
}

/** Estado de conservação e indisponibilidade (administrador e responsável). */
export function AcoesEstado({ ferramenta: f, aoMensagem }: AcoesEstadoProps) {
  const [acao, setAcao] = useState<TipoAcaoEstado | null>(null)
  if (f.arquivada) return null

  const indisponivel = f.disponibilidade === 'indisponivel'

  return (
    <Card>
      <CardHeader titulo="Estado" />
      <CardBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <p>
            Conservação: <strong>{ROTULOS_CONSERVACAO[f.estado_conservacao]}</strong>
          </p>
          {indisponivel && f.motivo_indisponibilidade && (
            <div className="flex flex-col gap-1">
              <p className="flex flex-wrap items-center gap-2">
                Disponibilidade: <StatusBadge estado="indisponivel" texto={ROTULOS_MOTIVO[f.motivo_indisponibilidade]} />
              </p>
              {f.nota_indisponibilidade && <p className="whitespace-pre-line text-texto-suave">{f.nota_indisponibilidade}</p>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {indisponivel ? (
            <>
              <Button variante="primario" onClick={() => setAcao('disponivel')}>
                Tornar disponível
              </Button>
              <Button variante="secundario" onClick={() => setAcao('indisponivel')}>
                Alterar motivo
              </Button>
            </>
          ) : (
            <Button variante="secundario" onClick={() => setAcao('indisponivel')}>
              Marcar indisponível
            </Button>
          )}
          <Button variante="secundario" onClick={() => setAcao('conservacao')}>
            Registar conservação
          </Button>
        </div>
      </CardBody>

      {acao && (
        <DialogoEstado
          tipo={acao}
          ferramenta={f}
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
