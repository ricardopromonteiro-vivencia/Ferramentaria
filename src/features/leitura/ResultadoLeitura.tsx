import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Aviso,
  Card,
  CardBody,
  CardHeader,
  classesBotao,
  StatusBadge,
} from '../../components/ui'
import type { Perfil } from '../../lib/database.types'
import { etiquetaEstado, localizacao, type Ferramenta } from '../ferramentas/modelo'
import { useUtilizacoesFerramenta } from '../utilizacoes/api'
import { AcoesUtilizacao } from '../utilizacoes/AcoesUtilizacao'

type ResultadoLeituraProps = {
  ferramenta: Ferramenta
  perfil: Perfil
  aoLerOutro: () => void
}

/** Ferramenta encontrada por leitura: estado e ações de levantar, devolver e atribuir. */
export function ResultadoLeitura({ ferramenta: f, perfil, aoLerOutro }: ResultadoLeituraProps) {
  const { data: utilizacoes = [] } = useUtilizacoesFerramenta(f.id)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)
  const etiqueta = etiquetaEstado(f)
  const aberta = utilizacoes.find((u) => !u.devolvido_em)

  return (
    <div className="flex flex-col gap-6">
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)}>
          {mensagem.texto}
        </Aviso>
      )}

      <Card>
        <CardHeader
          titulo={f.nome}
          descricao={<span className="font-mono">{f.codigo_interno}</span>}
          acoes={<StatusBadge estado={etiqueta.estado} texto={etiqueta.texto} />}
        />
        <CardBody className="flex flex-col gap-1 text-sm">
          <p>
            <span className="rotulo text-[11px] text-texto-suave">Localização </span>
            <strong className="text-marinho">{localizacao(f)}</strong>
          </p>
          <p className="text-texto-suave">{f.categoria?.nome}</p>
          {f.arquivada && <p className="text-indisponivel">Esta ferramenta está arquivada.</p>}
        </CardBody>
      </Card>

      <AcoesUtilizacao ferramenta={f} aberta={aberta} perfil={perfil} aoMensagem={setMensagem} />

      <div className="flex flex-wrap gap-2">
        <Link to={`/ferramentas/${f.id}`} className={classesBotao('secundario')}>
          Abrir ficha completa
        </Link>
        <button type="button" onClick={aoLerOutro} className={classesBotao('fantasma')}>
          Ler outro código
        </button>
      </div>
    </div>
  )
}
