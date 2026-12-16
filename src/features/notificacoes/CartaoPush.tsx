import { useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Aviso, Button, Card, CardBody, CardHeader } from '../../components/ui'
import { formatarData } from '../../lib/datas'
import { useDispositivos, useEnviarTeste } from './api'
import { descreverDispositivo } from './modelo'
import { ativarPush, desativarPush, estadoPush } from './push'

const CHAVE_VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY

function Instrucoes({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 text-sm">{children}</div>
}

/** Ativar ou desativar as notificações push neste dispositivo. */
export function CartaoPush() {
  const queryClient = useQueryClient()
  const { data: estado, isPending } = useQuery({
    queryKey: ['push-estado'],
    queryFn: () => estadoPush(CHAVE_VAPID),
  })
  const { data: dispositivos = [] } = useDispositivos()
  const teste = useEnviarTeste()
  const [aProcessar, setAProcessar] = useState(false)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  const atualizar = () => {
    void queryClient.invalidateQueries({ queryKey: ['push-estado'] })
    void queryClient.invalidateQueries({ queryKey: ['notificacoes', 'dispositivos'] })
  }

  async function executar(acao: () => Promise<void>, sucesso: string) {
    setAProcessar(true)
    setMensagem(null)
    try {
      await acao()
      setMensagem({ tipo: 'sucesso', texto: sucesso })
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: (e as Error).message || 'Não foi possível concluir. Tente novamente.' })
    } finally {
      setAProcessar(false)
      atualizar()
    }
  }

  return (
    <Card>
      <CardHeader
        titulo="Notificações neste dispositivo"
        descricao="Receba os avisos de vencimentos, devoluções em atraso e reservas, mesmo com a aplicação fechada."
      />
      <CardBody className="flex flex-col gap-4">
        {mensagem && (
          <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)}>
            {mensagem.texto}
          </Aviso>
        )}

        {isPending || !estado ? (
          <p className="text-sm text-texto-suave">A verificar...</p>
        ) : estado.tipo === 'ios_sem_instalar' ? (
          <Instrucoes>
            <p>
              No iPhone e no iPad, as notificações só funcionam depois de instalar a aplicação no ecrã principal
              (iOS 16.4 ou superior).
            </p>
            <ol className="list-decimal pl-5">
              <li>Abra esta página no Safari.</li>
              <li>Toque em Partilhar.</li>
              <li>Escolha Adicionar ao ecrã principal.</li>
              <li>Abra a aplicação a partir do novo ícone e volte a esta página para ativar as notificações.</li>
            </ol>
          </Instrucoes>
        ) : estado.tipo === 'nao_suportado' ? (
          <Aviso tipo="info">
            Este browser não suporta notificações push. Use o Chrome, o Edge ou o Firefox no computador ou no Android. Os
            avisos continuam a aparecer dentro da aplicação, em Notificações.
          </Aviso>
        ) : estado.tipo === 'sem_configuracao' ? (
          <Aviso tipo="info">
            As notificações push ainda não estão configuradas (falta a chave VAPID). Fale com o administrador. Os avisos
            continuam a aparecer dentro da aplicação, em Notificações.
          </Aviso>
        ) : estado.tipo === 'bloqueado' ? (
          <Aviso tipo="erro">
            As notificações estão bloqueadas neste browser. Para as ativar, permita-as nas definições do site (junto ao
            endereço, ou nas definições do browser) e volte a esta página.
          </Aviso>
        ) : estado.tipo === 'desativado' ? (
          <div>
            <Button
              variante="destaque"
              aCarregar={aProcessar}
              onClick={() =>
                void executar(() => ativarPush(CHAVE_VAPID!), 'Notificações ativadas neste dispositivo.')
              }
            >
              Ativar notificações
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm">Ativadas neste dispositivo.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variante="secundario"
                aCarregar={teste.isPending}
                onClick={() =>
                  void executar(
                    () => teste.mutateAsync(),
                    'Notificação de teste criada. Chega ao dispositivo em poucos minutos.',
                  )
                }
              >
                Enviar notificação de teste
              </Button>
              <Button
                variante="fantasma"
                aCarregar={aProcessar}
                onClick={() => void executar(desativarPush, 'Notificações desativadas neste dispositivo.')}
              >
                Desativar neste dispositivo
              </Button>
            </div>
          </>
        )}

        {dispositivos.length > 0 && (
          <div>
            <div className="rotulo text-[11px] text-texto-suave">Dispositivos com notificações ativas na sua conta</div>
            <ul className="mt-1 text-sm">
              {dispositivos.map((d) => (
                <li key={d.id}>
                  {descreverDispositivo(d.agente)}, desde {formatarData(d.criada_em)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
