import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Dialogo, StatusBadge } from '../../components/ui'
import type { Papel, Reserva } from '../../lib/database.types'
import { useCancelarReserva } from './api'
import { estadoReserva, periodoTexto, podeCancelar } from './modelo'

type ReservaNaLista = Reserva & {
  utilizador?: { id: string; nome: string } | null
  ferramenta?: { id: string; nome: string; codigo_interno: string } | null
}

type ListaReservasProps = {
  reservas: ReservaNaLista[]
  eu: { id: string; papel: Papel }
  agora: Date
  mostrarFerramenta?: boolean
  mostrarUtilizador?: boolean
  vazio: string
  aoMensagem: (mensagem: { tipo: 'sucesso' | 'erro'; texto: string }) => void
}

/** Lista de reservas com o cancelamento (autor, responsável e administrador). */
export function ListaReservas({
  reservas,
  eu,
  agora,
  mostrarFerramenta = false,
  mostrarUtilizador = true,
  vazio,
  aoMensagem,
}: ListaReservasProps) {
  const cancelar = useCancelarReserva()
  const [aCancelar, setACancelar] = useState<ReservaNaLista | null>(null)

  function confirmar() {
    if (!aCancelar) return
    cancelar.mutate(aCancelar.id, {
      onSuccess: () => aoMensagem({ tipo: 'sucesso', texto: 'Reserva cancelada.' }),
      onError: (e) => aoMensagem({ tipo: 'erro', texto: e.message }),
      onSettled: () => setACancelar(null),
    })
  }

  if (reservas.length === 0) return <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">{vazio}</p>

  return (
    <>
      <ul className="divide-y divide-linha">
        {reservas.map((r) => {
          const estado = estadoReserva(r, agora)
          return (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {mostrarFerramenta && r.ferramenta && (
                    <Link to={`/ferramentas/${r.ferramenta.id}`} className="font-semibold text-marinho hover:underline">
                      {r.ferramenta.nome}
                    </Link>
                  )}
                  {mostrarUtilizador && (
                    <span className={mostrarFerramenta ? 'text-sm text-texto-suave' : 'font-semibold text-marinho'}>
                      {r.utilizador?.nome ?? 'Conta removida'}
                    </span>
                  )}
                  {estado === 'em_curso' && <StatusBadge estado="em_uso" texto="Em curso" />}
                  {estado === 'futura' && <StatusBadge estado="reservado" texto="Futura" />}
                  {estado === 'cancelada' && <StatusBadge estado="indisponivel" texto="Cancelada" />}
                  {estado === 'terminada' && <span className="rotulo text-[11px] text-texto-suave">Terminada</span>}
                </div>
                <div className="mt-0.5 text-sm">{periodoTexto(r)}</div>
                {r.notas && <div className="mt-0.5 text-xs whitespace-pre-line text-texto-suave">{r.notas}</div>}
              </div>
              {podeCancelar(r, eu, agora) && (
                <Button tamanho="sm" variante="secundario" onClick={() => setACancelar(r)}>
                  Cancelar reserva
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      <Dialogo
        aberto={aCancelar !== null}
        titulo="Cancelar reserva"
        textoConfirmar="Cancelar reserva"
        textoCancelar="Manter"
        perigo
        aProcessar={cancelar.isPending}
        aoConfirmar={confirmar}
        aoCancelar={() => setACancelar(null)}
      >
        {aCancelar && (
          <p>
            Cancelar a reserva de <strong>{aCancelar.utilizador?.nome ?? 'utilizador'}</strong>
            {aCancelar.ferramenta ? ` para ${aCancelar.ferramenta.nome}` : ''}, {periodoTexto(aCancelar)}?
          </p>
        )}
      </Dialogo>
    </>
  )
}
