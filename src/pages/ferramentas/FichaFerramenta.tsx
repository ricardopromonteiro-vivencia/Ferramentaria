import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { eGestor } from '../../app/navegacao'
import { formatarDataHora } from '../../lib/datas'
import { useAuth } from '../../auth/contexto'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  classesBotao,
  Dialogo,
  PageHeader,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { FotoPrincipal } from '../../features/anexos/FotoPrincipal'
import { SeparadorAnexos } from '../../features/anexos/SeparadorAnexos'
import { AvisosVencimento } from '../../features/manutencao/AvisosVencimento'
import { SeparadorManutencao } from '../../features/manutencao/SeparadorManutencao'
import { AvisosReserva } from '../../features/reservas/AvisosReserva'
import { SeparadorReservas } from '../../features/reservas/SeparadorReservas'
import { CartaoCodigo } from '../../features/etiquetas/CartaoCodigo'
import { AcoesEstado } from '../../features/estado/AcoesEstado'
import { SeparadorEstado } from '../../features/estado/SeparadorEstado'
import { BotaoPdf } from '../../features/exportacao/BotoesExportar'
import { nomeFicheiro } from '../../features/exportacao/tabela'
import { useHistoricoEstado } from '../../features/estado/api'
import { useEventosFerramenta } from '../../features/manutencao/api'
import { useUtilizacoesFerramenta } from '../../features/utilizacoes/api'
import { AcoesUtilizacao } from '../../features/utilizacoes/AcoesUtilizacao'
import { SeparadorUtilizacao } from '../../features/utilizacoes/SeparadorUtilizacao'
import { useArquivarFerramenta, useFerramenta, useRemoverFerramenta } from '../../features/ferramentas/api'
import {
  ePessoal,
  etiquetaEstado,
  formatarPeso,
  localizacao,
  ROTULOS_CONSERVACAO,
  ROTULOS_IDENTIFICACAO,
  ROTULOS_MOTIVO,
} from '../../features/ferramentas/modelo'

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="rotulo text-[11px] text-texto-suave">{rotulo}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  )
}

export function FichaFerramenta() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { perfil } = useAuth()
  const gestor = eGestor(perfil?.papel)
  const { data: f, isPending, error } = useFerramenta(id)
  const { data: utilizacoes = [] } = useUtilizacoesFerramenta(id)
  const { data: eventosManutencao = [] } = useEventosFerramenta(id)
  const { data: eventosEstado = [] } = useHistoricoEstado(id)
  const remover = useRemoverFerramenta()
  const arquivar = useArquivarFerramenta()
  const [parametros, setParametros] = useSearchParams()
  const separador = parametros.get('separador') ?? 'resumo'
  const [confirmarRemover, setConfirmarRemover] = useState(false)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  if (isPending) return <p className="text-sm text-texto-suave">A carregar...</p>
  if (error) return <Aviso tipo="erro">{error.message}</Aviso>
  if (!f) {
    return (
      <>
        <PageHeader titulo="Ferramenta não encontrada" descricao="A ferramenta não existe ou foi removida." />
        <Link to="/ferramentas" className={classesBotao()}>
          Voltar às ferramentas
        </Link>
      </>
    )
  }

  const etiqueta = etiquetaEstado(f)
  const pessoal = ePessoal(f)
  // O dono só consulta; quem gere é a gestão
  const urlVoltar = pessoal && !gestor ? '/minhas' : '/ferramentas'
  const aberta = utilizacoes.find((u) => !u.devolvido_em)

  function executarRemover() {
    if (!f) return
    remover.mutate(f.id, {
      onSuccess: (resultado) => {
        setConfirmarRemover(false)
        if (resultado === 'removida') navegar('/ferramentas', { replace: true })
        else setMensagem({ tipo: 'sucesso', texto: 'A ferramenta tem histórico e foi arquivada.' })
      },
      onError: (e) => {
        setConfirmarRemover(false)
        setMensagem({ tipo: 'erro', texto: e.message })
      },
    })
  }

  function alternarArquivo() {
    if (!f) return
    arquivar.mutate(
      { id: f.id, arquivar: !f.arquivada },
      {
        onSuccess: () =>
          setMensagem({ tipo: 'sucesso', texto: f.arquivada ? 'Ferramenta restaurada.' : 'Ferramenta arquivada.' }),
        onError: (e) => setMensagem({ tipo: 'erro', texto: e.message }),
      },
    )
  }

  return (
    <>
      <div className="mb-3">
        <Link to={urlVoltar} className="rotulo text-xs text-destaque hover:underline">
          {pessoal && !gestor ? 'Voltar às minhas ferramentas' : 'Voltar às ferramentas'}
        </Link>
      </div>
      <PageHeader
        titulo={f.nome}
        descricao={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{f.codigo_interno}</span>
            <StatusBadge estado={etiqueta.estado} texto={etiqueta.texto} />
            {pessoal && <StatusBadge estado="reservado" texto={`Pessoal: ${f.dono?.nome ?? 'sem dono'}`} />}
          </span>
        }
        acoes={
          gestor && (
            <>
              <Link to={`/ferramentas/${f.id}/editar`} className={classesBotao('primario')}>
                Editar
              </Link>
              <BotaoPdf
                rotulo="Ficha em PDF"
                gerar={async () => {
                  const [{ gerarPdf }, { documentoFerramenta }] = await Promise.all([
                    import('../../features/exportacao/pdf'),
                    import('../../features/exportacao/documentos'),
                  ])
                  const blob = await gerarPdf(documentoFerramenta(f, utilizacoes, eventosManutencao, eventosEstado))
                  return { blob, nome: nomeFicheiro(`ficha-${f.codigo_interno}`, 'pdf') }
                }}
              />
              <Link to={`/auditoria?ferramenta=${f.id}`} className={classesBotao('secundario')}>
                Auditoria
              </Link>
              <Button variante="secundario" onClick={alternarArquivo} aCarregar={arquivar.isPending}>
                {f.arquivada ? 'Restaurar' : 'Arquivar'}
              </Button>
              <Button variante="perigo" onClick={() => setConfirmarRemover(true)}>
                Remover
              </Button>
            </>
          )
        }
      />

      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem.texto}
        </Aviso>
      )}

      <Tabs
        ativo={separador}
        aoMudar={(s) => setParametros(s === 'resumo' ? {} : { separador: s }, { replace: true })}
        separadores={[
          {
            id: 'resumo',
            rotulo: 'Resumo',
            conteudo: (
      <div className="flex flex-col gap-6">
      <AvisosVencimento ferramentaId={f.id} />
      {perfil && !pessoal && <AvisosReserva ferramentaId={f.id} euId={perfil.id} />}
      {perfil && !pessoal && (
        <AcoesUtilizacao ferramenta={f} aberta={aberta} perfil={perfil} aoMensagem={setMensagem} />
      )}
      {gestor && <AcoesEstado ferramenta={f} aoMensagem={setMensagem} />}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader titulo="Resumo" />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Localização">
                <span className="font-semibold text-marinho">{localizacao(f)}</span>
              </Campo>
              {pessoal ? (
                <Campo rotulo="Dono">{f.dono?.nome ?? 'Utilizador desconhecido'}</Campo>
              ) : (
                <Campo rotulo="Local físico na ferramentaria">{f.local_fisico}</Campo>
              )}
              <Campo rotulo="Categoria">{f.categoria?.nome}</Campo>
              <Campo rotulo="Estado de conservação">{ROTULOS_CONSERVACAO[f.estado_conservacao]}</Campo>
              <Campo rotulo="Peso">{formatarPeso(f.peso_kg)}</Campo>
              <Campo rotulo="Identificação">
                {f.id_rastreamento ? (
                  <>
                    <span className="font-mono">{f.id_rastreamento}</span>
                    {f.tipo_identificacao && (
                      <span className="text-texto-suave"> ({ROTULOS_IDENTIFICACAO[f.tipo_identificacao]})</span>
                    )}
                  </>
                ) : (
                  'Sem identificação associada'
                )}
              </Campo>
              {f.disponibilidade === 'indisponivel' && f.motivo_indisponibilidade && (
                <div className="sm:col-span-2">
                  <Campo rotulo="Motivo de indisponibilidade">
                    {ROTULOS_MOTIVO[f.motivo_indisponibilidade]}
                    {f.nota_indisponibilidade && <p className="mt-1 text-texto-suave">{f.nota_indisponibilidade}</p>}
                  </Campo>
                </div>
              )}
              <div className="sm:col-span-2">
                <Campo rotulo="Observações">
                  <span className="whitespace-pre-line">{f.observacoes || 'Sem observações.'}</span>
                </Campo>
              </div>
            </dl>
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6">
        <Card className="overflow-hidden">
          <FotoPrincipal caminho={f.foto_path} nome={f.nome} />
        </Card>
        {gestor && <CartaoCodigo ferramenta={f} aoMensagem={setMensagem} />}
        <Card>
          <CardHeader titulo="Registo" />
          <CardBody>
            <dl className="grid gap-4">
              <Campo rotulo="Criada em">{formatarDataHora(f.criado_em)}</Campo>
              <Campo rotulo="Última alteração">
                {formatarDataHora(f.atualizado_em)}
              </Campo>
              {f.arquivada && f.arquivada_em && (
                <Campo rotulo="Arquivada em">
                  {formatarDataHora(f.arquivada_em)}
                </Campo>
              )}
            </dl>
          </CardBody>
        </Card>
        </div>
      </div>
      </div>
            ),
          },
          ...(pessoal
            ? []
            : [
                {
                  id: 'utilizacao',
                  rotulo: 'Utilização',
                  conteudo: <SeparadorUtilizacao ferramentaId={f.id} />,
                },
              ]),
          {
            id: 'estado',
            rotulo: 'Estado',
            conteudo: <SeparadorEstado ferramentaId={f.id} />,
          },
          ...(pessoal
            ? []
            : [
          {
            id: 'reservas',
            rotulo: 'Reservas',
            conteudo: perfil ? <SeparadorReservas ferramenta={{ id: f.id, nome: f.nome, arquivada: f.arquivada }} perfil={perfil} /> : null,
          },
              ]),
          {
            id: 'manutencao',
            rotulo: 'Manutenção',
            conteudo: <SeparadorManutencao ferramenta={{ id: f.id, nome: f.nome }} podeGerir={gestor} />,
          },
          {
            id: 'anexos',
            rotulo: 'Fotos e anexos',
            conteudo: (
              <SeparadorAnexos
                ferramentaId={f.id}
                nomeFerramenta={f.nome}
                fotoPrincipal={f.foto_path}
                podeGerir={gestor}
              />
            ),
          },
        ]}
      />

      <Dialogo
        aberto={confirmarRemover}
        titulo="Remover ferramenta"
        textoConfirmar="Remover"
        perigo
        aProcessar={remover.isPending}
        aoConfirmar={executarRemover}
        aoCancelar={() => setConfirmarRemover(false)}
      >
        <p>
          Remover <strong>{f.nome}</strong> ({f.codigo_interno})?
        </p>
        <p className="mt-2 text-texto-suave">
          Se a ferramenta tiver histórico de utilização, manutenção ou estado, é arquivada em vez de apagada, para não
          perder o histórico.
        </p>
      </Dialogo>
    </>
  )
}
