import { useState } from 'react'
import { Aviso } from '../../components/ui'
import { useReservasFerramenta } from './api'
import { estadoReserva, periodoTexto, reservaAtiva } from './modelo'

const MAXIMO = 3

/** Avisos no topo da ficha: reservas em curso ou futuras, para quem vai levantar a ferramenta. */
export function AvisosReserva({ ferramentaId, euId }: { ferramentaId: string; euId: string }) {
  const [agora] = useState(() => new Date())
  const { data = [] } = useReservasFerramenta(ferramentaId)

  const ativas = data.filter((r) => reservaAtiva(r, agora)).slice(0, MAXIMO)
  if (ativas.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {ativas.map((r) => {
        const minha = r.utilizador_id === euId
        const nome = r.utilizador?.nome ?? 'outro utilizador'
        const emCurso = estadoReserva(r, agora) === 'em_curso'
        return (
          <Aviso key={r.id} tipo="info">
            {minha ? (
              <>
                <strong>Tem uma reserva sua{emCurso ? ' em curso' : ''}:</strong> {periodoTexto(r)}.
              </>
            ) : (
              <>
                <strong>{emCurso ? `Reservada por ${nome}` : `Reserva de ${nome}`}:</strong> {periodoTexto(r)}.
              </>
            )}
          </Aviso>
        )
      })}
    </div>
  )
}
