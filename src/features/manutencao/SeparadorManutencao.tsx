import { useState } from 'react'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Dialogo,
  StatusBadge,
  type Coluna,
} from '../../components/ui'
import { formatarDataLocal } from '../../lib/datas'
import type { AlertaConfig } from '../../lib/database.types'
import { useAnexos, useUrlsAssinadas } from '../anexos/api'
import { useAlertasFerramenta, useEventosFerramenta, useRemoverAlerta, useRemoverEvento } from './api'
import { DialogoAlerta } from './DialogoAlerta'
import { DialogoEvento } from './DialogoEvento'
import {
  descreverPrazo,
  ESTADO_UI,
  estadoAlerta,
  formatarDias,
  ROTULOS_TIPO_ALERTA,
  ROTULOS_TIPO_EVENTO,
  type EventoManutencao,
} from './modelo'

type Mensagem = { tipo: 'sucesso' | 'erro'; texto: string }

type SeparadorManutencaoProps = {
  ferramenta: { id: string; nome: string }
  podeGerir: boolean
}

export function SeparadorManutencao({ ferramenta, podeGerir }: SeparadorManutencaoProps) {
  const [hoje] = useState(() => new Date())
  const alertas = useAlertasFerramenta(ferramenta.id)
  const eventos = useEventosFerramenta(ferramenta.id)
  const { data: anexos = [] } = useAnexos(ferramenta.id)
  const documentos = anexos.filter((a) => a.tipo !== 'foto')
  const { data: urls = {} } = useUrlsAssinadas('anexos', documentos.map((d) => d.caminho))
  const removerAlerta = useRemoverAlerta()
  const removerEvento = useRemoverEvento()

  const [mensagem, setMensagem] = useState<Mensagem | null>(null)
  const [alertaEmEdicao, setAlertaEmEdicao] = useState<AlertaConfig | 'novo' | null>(null)
  const [novoEvento, setNovoEvento] = useState(false)
  const [alertaARemover, setAlertaARemover] = useState<AlertaConfig | null>(null)
  const [eventoARemover, setEventoARemover] = useState<EventoManutencao | null>(null)

  const listaAlertas = alertas.data ?? []
  const tiposUsados = listaAlertas.map((a) => a.tipo)

  const concluir = (texto: string) => {
    setAlertaEmEdicao(null)
    setNovoEvento(false)
    setMensagem({ tipo: 'sucesso', texto })
  }

  function confirmarRemoverAlerta() {
    if (!alertaARemover) return
    removerAlerta.mutate(alertaARemover.id, {
      onSuccess: () => setMensagem({ tipo: 'sucesso', texto: 'Alerta removido.' }),
      onError: (e) => setMensagem({ tipo: 'erro', texto: e.message }),
      onSettled: () => setAlertaARemover(null),
    })
  }

  function confirmarRemoverEvento() {
    if (!eventoARemover) return
    removerEvento.mutate(eventoARemover.id, {
      onSuccess: () => setMensagem({ tipo: 'sucesso', texto: 'Registo removido.' }),
      onError: (e) => setMensagem({ tipo: 'erro', texto: e.message }),
      onSettled: () => setEventoARemover(null),
    })
  }

  const colunas: Coluna<EventoManutencao>[] = [
    { chave: 'data', titulo: 'Data', render: (e) => formatarDataLocal(e.data) },
    {
      chave: 'tipo',
      titulo: 'Tipo',
      ocultarEmCartao: true,
      render: (e) => <span className="font-semibold text-marinho">{ROTULOS_TIPO_EVENTO[e.tipo]}</span>,
    },
    { chave: 'validade', titulo: 'Válido até', render: (e) => (e.validade ? formatarDataLocal(e.validade) : '-') },
    { chave: 'responsavel', titulo: 'Responsável', render: (e) => e.responsavel ?? '-' },
    { chave: 'notas', titulo: 'Notas', render: (e) => (e.notas ? <span className="whitespace-pre-line">{e.notas}</span> : '-') },
    {
      chave: 'documento',
      titulo: 'Documento',
      render: (e) =>
        e.anexo && urls[e.anexo.caminho] ? (
          <a href={urls[e.anexo.caminho]} target="_blank" rel="noopener noreferrer" className="break-all text-destaque hover:underline">
            {e.anexo.nome}
          </a>
        ) : (
          (e.anexo?.nome ?? '-')
        ),
    },
    ...(podeGerir
      ? [
          {
            chave: 'acoes',
            titulo: 'Ações',
            className: 'text-right',
            render: (e: EventoManutencao) => (
              <Button tamanho="sm" variante="fantasma" onClick={() => setEventoARemover(e)}>
                Remover
              </Button>
            ),
          } satisfies Coluna<EventoManutencao>,
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-6">
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)}>
          {mensagem.texto}
        </Aviso>
      )}

      <Card>
        <CardHeader
          titulo="Alertas de vencimento"
          descricao="Datas de vencimento desta ferramenta e quando avisar."
          acoes={
            podeGerir && (
              <Button variante="destaque" onClick={() => setAlertaEmEdicao('novo')} disabled={tiposUsados.length >= 3}>
                Adicionar alerta
              </Button>
            )
          }
        />
        {alertas.error ? (
          <CardBody>
            <Aviso tipo="erro">{alertas.error.message}</Aviso>
          </CardBody>
        ) : alertas.isPending ? (
          <CardBody>
            <p className="text-sm text-texto-suave">A carregar...</p>
          </CardBody>
        ) : listaAlertas.length === 0 ? (
          <CardBody>
            <p className="text-sm text-texto-suave">Esta ferramenta não tem alertas.</p>
          </CardBody>
        ) : (
          <ul className="divide-y divide-linha">
            {listaAlertas.map((a) => {
              const { nivel, dias } = estadoAlerta(a, hoje)
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-marinho">{ROTULOS_TIPO_ALERTA[a.tipo]}</span>
                      {a.ativo ? (
                        <StatusBadge estado={ESTADO_UI[nivel]} texto={descreverPrazo(dias)} />
                      ) : (
                        <span className="rotulo text-[11px] text-texto-suave">Desativado</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-texto-suave">
                      Vence a {formatarDataLocal(a.data_vencimento)}. Avisa {formatarDias(a.dias_antecedencia)} e no dia.
                    </div>
                  </div>
                  {podeGerir && (
                    <div className="flex gap-2">
                      <Button tamanho="sm" variante="secundario" onClick={() => setAlertaEmEdicao(a)}>
                        Editar
                      </Button>
                      <Button tamanho="sm" variante="fantasma" onClick={() => setAlertaARemover(a)}>
                        Remover
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          titulo="Registos de manutenção"
          descricao="Renovações, reparações, inspeções, calibrações e licenças."
          acoes={
            podeGerir && (
              <Button variante="destaque" onClick={() => setNovoEvento(true)}>
                Registar manutenção
              </Button>
            )
          }
        />
        {eventos.error ? (
          <CardBody>
            <Aviso tipo="erro">{eventos.error.message}</Aviso>
          </CardBody>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={eventos.data ?? []}
            chaveLinha={(e) => e.id}
            tituloCartao={(e) => ROTULOS_TIPO_EVENTO[e.tipo]}
            aCarregar={eventos.isPending}
            vazio="Ainda não há registos de manutenção."
          />
        )}
      </Card>

      {alertaEmEdicao && (
        <DialogoAlerta
          ferramenta={ferramenta}
          alerta={alertaEmEdicao === 'novo' ? undefined : alertaEmEdicao}
          tiposUsados={tiposUsados}
          aoFechar={() => setAlertaEmEdicao(null)}
          aoConcluir={concluir}
        />
      )}
      {novoEvento && (
        <DialogoEvento
          ferramenta={ferramenta}
          documentos={documentos}
          aoFechar={() => setNovoEvento(false)}
          aoConcluir={concluir}
        />
      )}

      <Dialogo
        aberto={alertaARemover !== null}
        titulo="Remover alerta"
        textoConfirmar="Remover"
        perigo
        aProcessar={removerAlerta.isPending}
        aoConfirmar={confirmarRemoverAlerta}
        aoCancelar={() => setAlertaARemover(null)}
      >
        <p>
          Remover o alerta de <strong>{alertaARemover ? ROTULOS_TIPO_ALERTA[alertaARemover.tipo].toLowerCase() : ''}</strong>?
          Deixa de se avisar sobre este vencimento.
        </p>
      </Dialogo>
      <Dialogo
        aberto={eventoARemover !== null}
        titulo="Remover registo"
        textoConfirmar="Remover"
        perigo
        aProcessar={removerEvento.isPending}
        aoConfirmar={confirmarRemoverEvento}
        aoCancelar={() => setEventoARemover(null)}
      >
        <p>
          Remover o registo de <strong>{eventoARemover ? ROTULOS_TIPO_EVENTO[eventoARemover.tipo].toLowerCase() : ''}</strong> de{' '}
          {eventoARemover ? formatarDataLocal(eventoARemover.data) : ''}? A remoção fica na auditoria.
        </p>
      </Dialogo>
    </div>
  )
}
