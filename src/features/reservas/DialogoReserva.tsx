import { useState } from 'react'
import { addHours } from 'date-fns'
import { Aviso, Dialogo, Input, Textarea } from '../../components/ui'
import { paraInputLocal } from '../utilizacoes/modelo'
import { useCriarReserva } from './api'
import { conflitos, periodoTexto, proximaHora, validarReserva, type ReservaDetalhada } from './modelo'

type DialogoReservaProps = {
  ferramenta: { id: string; nome: string }
  /** Reservas da ferramenta, para avisar de sobreposições. */
  reservas: ReservaDetalhada[]
  euId: string
  aoFechar: () => void
  aoConcluir: (mensagem: string) => void
}

/** Criar uma reserva. Montar apenas quando aberto, para o formulário começar limpo. */
export function DialogoReserva({ ferramenta, reservas, euId, aoFechar, aoConcluir }: DialogoReservaProps) {
  const criar = useCriarReserva()
  const [agora] = useState(() => new Date())
  const [inicio, setInicio] = useState(() => paraInputLocal(proximaHora(new Date())))
  const [fim, setFim] = useState(() => paraInputLocal(addHours(proximaHora(new Date()), 2)))
  const [notas, setNotas] = useState('')
  const [erros, setErros] = useState<{ inicio?: string; fim?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const periodoValido = Object.keys(validarReserva(inicio, fim, agora)).length === 0
  const sobrepostas = periodoValido ? conflitos(reservas, new Date(inicio), new Date(fim), agora, euId) : []

  function confirmar() {
    setErroGeral(undefined)
    const novos = validarReserva(inicio, fim, agora)
    setErros(novos)
    if (novos.inicio || novos.fim) return
    criar.mutate(
      { ferramentaId: ferramenta.id, inicio: new Date(inicio), fim: new Date(fim), notas },
      {
        onSuccess: () => aoConcluir(`Reserva de ${ferramenta.nome} criada.`),
        onError: (e) => setErroGeral(e.message),
      },
    )
  }

  return (
    <Dialogo
      aberto
      titulo="Reservar ferramenta"
      textoConfirmar="Reservar"
      aProcessar={criar.isPending}
      aoConfirmar={confirmar}
      aoCancelar={aoFechar}
    >
      <p className="mb-4 font-semibold text-marinho">{ferramenta.nome}</p>
      <div className="flex flex-col gap-4">
        <Aviso tipo="info">
          A reserva é só informativa: avisa os outros de que vai precisar da ferramenta, mas não a bloqueia.
        </Aviso>
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            rotulo="Início"
            obrigatorio
            type="datetime-local"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            erro={erros.inicio}
          />
          <Input
            rotulo="Fim"
            obrigatorio
            type="datetime-local"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            erro={erros.fim}
          />
        </div>

        {sobrepostas.length > 0 && (
          <Aviso tipo="info">
            Neste período já há {sobrepostas.length === 1 ? 'uma reserva' : `${sobrepostas.length} reservas`}:
            <ul className="mt-1 list-disc pl-5">
              {sobrepostas.map((r) => (
                <li key={r.id}>
                  {r.utilizador?.nome ?? 'Utilizador'}, {periodoTexto(r)}
                </li>
              ))}
            </ul>
            Pode reservar na mesma.
          </Aviso>
        )}

        <Textarea
          rotulo="Notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          maxLength={1000}
          ajuda="Opcional. Por exemplo, a obra ou o trabalho para que vai precisar."
          className="min-h-20"
        />
      </div>
    </Dialogo>
  )
}
