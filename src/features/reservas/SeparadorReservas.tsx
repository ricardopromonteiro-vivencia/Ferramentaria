import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale/pt'
import { Aviso, Button, Card, CardHeader } from '../../components/ui'
import type { Perfil } from '../../lib/database.types'
import { useReservasFerramenta } from './api'
import { Calendario } from './Calendario'
import { DialogoReserva } from './DialogoReserva'
import { ListaReservas } from './ListaReservas'
import { reservaAtiva, reservasDoDia } from './modelo'

type Mensagem = { tipo: 'sucesso' | 'erro'; texto: string }

type SeparadorReservasProps = {
  ferramenta: { id: string; nome: string; arquivada: boolean }
  perfil: Perfil
}

export function SeparadorReservas({ ferramenta, perfil }: SeparadorReservasProps) {
  const [agora] = useState(() => new Date())
  const { data = [], isPending, error } = useReservasFerramenta(ferramenta.id)
  const [dia, setDia] = useState<Date | null>(null)
  const [aReservar, setAReservar] = useState(false)
  const [mensagem, setMensagem] = useState<Mensagem | null>(null)

  const eu = { id: perfil.id, papel: perfil.papel }
  const ativas = useMemo(() => data.filter((r) => reservaAtiva(r, agora)), [data, agora])
  const anteriores = useMemo(
    () => data.filter((r) => !reservaAtiva(r, agora)).sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 10),
    [data, agora],
  )
  const doDia = dia ? reservasDoDia(data, dia) : null

  if (error) return <Aviso tipo="erro">{error.message}</Aviso>

  return (
    <div className="flex flex-col gap-6">
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)}>
          {mensagem.texto}
        </Aviso>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            titulo="Calendário"
            descricao="Reservas desta ferramenta. Escolha um dia para ver as reservas desse dia."
            acoes={
              !ferramenta.arquivada && (
                <Button variante="destaque" onClick={() => setAReservar(true)}>
                  Reservar
                </Button>
              )
            }
          />
          <div className="px-4 py-4 sm:px-5">
            <Calendario reservas={data} euId={perfil.id} selecionado={dia} aoSelecionar={setDia} />
          </div>
        </Card>

        <Card>
          <CardHeader
            titulo={dia ? `Reservas de ${format(dia, "d 'de' MMMM", { locale: pt })}` : 'Próximas reservas'}
            descricao={dia ? 'Toque no dia outra vez para ver todas.' : 'Em curso e futuras.'}
          />
          {isPending ? (
            <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">A carregar...</p>
          ) : (
            <ListaReservas
              reservas={doDia ?? ativas}
              eu={eu}
              agora={agora}
              aoMensagem={setMensagem}
              vazio={dia ? 'Não há reservas neste dia.' : 'Não há reservas em curso nem futuras.'}
            />
          )}
        </Card>
      </div>

      {anteriores.length > 0 && (
        <Card>
          <CardHeader titulo="Reservas anteriores" descricao="Terminadas ou canceladas, as 10 mais recentes." />
          <ListaReservas reservas={anteriores} eu={eu} agora={agora} aoMensagem={setMensagem} vazio="" />
        </Card>
      )}

      {aReservar && (
        <DialogoReserva
          ferramenta={ferramenta}
          reservas={data}
          euId={perfil.id}
          aoFechar={() => setAReservar(false)}
          aoConcluir={(texto) => {
            setAReservar(false)
            setMensagem({ tipo: 'sucesso', texto })
          }}
        />
      )}
    </div>
  )
}
