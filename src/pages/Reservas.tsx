import { useMemo, useState } from 'react'
import { eGestor } from '../app/navegacao'
import { useAuth } from '../auth/contexto'
import { Aviso, Card, CardHeader, PageHeader, Tabs } from '../components/ui'
import { useMinhasReservas, useReservasAtivas } from '../features/reservas/api'
import { ListaReservas } from '../features/reservas/ListaReservas'
import { reservaAtiva } from '../features/reservas/modelo'

type Mensagem = { tipo: 'sucesso' | 'erro'; texto: string }

export function Reservas() {
  const { perfil } = useAuth()
  const gestor = eGestor(perfil?.papel)
  const [agora] = useState(() => new Date())
  const [separador, setSeparador] = useState('minhas')
  const [mensagem, setMensagem] = useState<Mensagem | null>(null)
  const minhas = useMinhasReservas(perfil?.id)
  const todas = useReservasAtivas()

  const minhasAtivas = useMemo(
    () => (minhas.data ?? []).filter((r) => reservaAtiva(r, agora)).sort((a, b) => a.inicio.localeCompare(b.inicio)),
    [minhas.data, agora],
  )
  const minhasAnteriores = useMemo(
    () => (minhas.data ?? []).filter((r) => !reservaAtiva(r, agora)),
    [minhas.data, agora],
  )

  if (!perfil) return null
  const eu = { id: perfil.id, papel: perfil.papel }

  const painelMinhas = (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader titulo="Em curso e futuras" descricao={`${minhasAtivas.length} reservas`} />
        {minhas.error ? (
          <div className="p-4">
            <Aviso tipo="erro">{minhas.error.message}</Aviso>
          </div>
        ) : minhas.isPending ? (
          <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">A carregar...</p>
        ) : (
          <ListaReservas
            reservas={minhasAtivas}
            eu={eu}
            agora={agora}
            mostrarFerramenta
            mostrarUtilizador={false}
            aoMensagem={setMensagem}
            vazio="Não tem reservas. Reserve uma ferramenta no separador Reservas da respetiva ficha."
          />
        )}
      </Card>
      {minhasAnteriores.length > 0 && (
        <Card>
          <CardHeader titulo="Anteriores" descricao="Terminadas ou canceladas." />
          <ListaReservas
            reservas={minhasAnteriores}
            eu={eu}
            agora={agora}
            mostrarFerramenta
            mostrarUtilizador={false}
            aoMensagem={setMensagem}
            vazio=""
          />
        </Card>
      )}
    </div>
  )

  const painelTodas = (
    <Card>
      <CardHeader
        titulo="Todas as reservas"
        descricao={`${todas.data?.length ?? 0} reservas em curso ou futuras, de todas as ferramentas`}
      />
      {todas.error ? (
        <div className="p-4">
          <Aviso tipo="erro">{todas.error.message}</Aviso>
        </div>
      ) : todas.isPending ? (
        <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">A carregar...</p>
      ) : (
        <ListaReservas
          reservas={todas.data ?? []}
          eu={eu}
          agora={agora}
          mostrarFerramenta
          aoMensagem={setMensagem}
          vazio="Não há reservas em curso nem futuras."
        />
      )}
    </Card>
  )

  return (
    <>
      <PageHeader
        titulo="Reservas"
        descricao="Reservas informativas: avisam os outros de que vai precisar de uma ferramenta, sem a bloquear."
      />
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem.texto}
        </Aviso>
      )}
      {gestor ? (
        <Tabs
          ativo={separador}
          aoMudar={setSeparador}
          separadores={[
            { id: 'minhas', rotulo: 'As minhas reservas', conteudo: painelMinhas },
            { id: 'todas', rotulo: 'Todas', conteudo: painelTodas },
          ]}
        />
      ) : (
        painelMinhas
      )}
    </>
  )
}
