import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Aviso, Card, CardHeader, Input, PageHeader, Select } from '../components/ui'
import { periodoDeDatas, validarPeriodo } from '../features/dashboard/modelo'
import { BotoesExportar } from '../features/exportacao/BotoesExportar'
import { tabelaManutencao, tabelaUtilizacoes } from '../features/exportacao/dados'
import { obterManutencao, obterUtilizacoes } from '../features/exportacao/obter'
import type { Tabela } from '../features/exportacao/tabela'
import { formatarDataLocal } from '../lib/datas'
import { paraInputData } from '../features/manutencao/modelo'
import { subDays } from 'date-fns'

type Conjunto = 'utilizacoes' | 'manutencao'

const ROTULOS: Record<Conjunto, string> = {
  utilizacoes: 'Utilizações (levantamentos e devoluções)',
  manutencao: 'Manutenção, inspeções e licenças',
}

export function Exportar() {
  const [hoje] = useState(() => new Date())
  const [conjunto, setConjunto] = useState<Conjunto>('utilizacoes')
  const [desde, setDesde] = useState(() => paraInputData(subDays(hoje, 29)))
  const [ate, setAte] = useState(() => paraInputData(hoje))

  const periodo = periodoDeDatas(desde, ate)
  const erro = validarPeriodo(periodo)
  const textoPeriodo = `${formatarDataLocal(desde || paraInputData(hoje))} a ${formatarDataLocal(ate || paraInputData(hoje))}`

  async function obter(): Promise<Tabela> {
    if (!periodo || erro) throw new Error(erro ?? 'Período inválido.')
    const subtitulo = [`Período: ${textoPeriodo}`]
    if (conjunto === 'utilizacoes') {
      return tabelaUtilizacoes(await obterUtilizacoes(periodo), {
        comFerramenta: true,
        subtitulo: [...subtitulo, 'Utilizações iniciadas no período'],
      })
    }
    return tabelaManutencao(await obterManutencao(desde, ate), { comFerramenta: true, subtitulo })
  }

  return (
    <>
      <PageHeader
        titulo="Exportar dados"
        descricao="Ficheiros Excel, CSV e PDF com os dados da ferramentaria."
      />
      <Card className="mb-6">
        <CardHeader titulo="Relatório por período" />
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3 sm:px-5">
          <Select rotulo="Dados" value={conjunto} onChange={(e) => setConjunto(e.target.value as Conjunto)}>
            {(Object.keys(ROTULOS) as Conjunto[]).map((c) => (
              <option key={c} value={c}>
                {ROTULOS[c]}
              </option>
            ))}
          </Select>
          <Input rotulo="De" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          <Input rotulo="Até" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </div>
        <div className="border-t border-linha px-4 py-4 sm:px-5">
          {erro && (
            <div className="mb-3">
              <Aviso tipo="erro">{erro}</Aviso>
            </div>
          )}
          <BotoesExportar obter={obter} desativado={Boolean(erro)} />
        </div>
      </Card>
      <Card>
        <CardHeader titulo="Outras exportações" />
        <ul className="divide-y divide-linha text-sm">
          <li className="px-4 py-3 sm:px-5">
            <Link to="/ferramentas" className="font-semibold text-marinho hover:underline">Ferramentas</Link>
            <span className="text-texto-suave"> | exporta a lista com os filtros ativos. Na ficha de cada ferramenta há um PDF com todo o histórico.</span>
          </li>
          <li className="px-4 py-3 sm:px-5">
            <Link to="/auditoria" className="font-semibold text-marinho hover:underline">Auditoria</Link>
            <span className="text-texto-suave"> | exporta todos os registos que correspondem aos filtros ativos.</span>
          </li>
          <li className="px-4 py-3 sm:px-5">
            <Link to="/painel" className="font-semibold text-marinho hover:underline">Dashboard</Link>
            <span className="text-texto-suave"> | relatório em PDF do período escolhido.</span>
          </li>
        </ul>
      </Card>
    </>
  )
}
