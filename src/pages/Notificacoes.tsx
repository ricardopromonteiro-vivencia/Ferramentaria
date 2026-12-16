import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Aviso, Button, Card, CardHeader, PageHeader, StatusBadge } from '../components/ui'
import { cn } from '../lib/cn'
import { formatarDataHoraCurta } from '../lib/datas'
import { useMarcarLidas, useNotificacoes } from '../features/notificacoes/api'
import { destinoSeguro, ROTULOS_TIPO_NOTIFICACAO } from '../features/notificacoes/modelo'

export function Notificacoes() {
  const { data = [], isPending, error } = useNotificacoes()
  const marcar = useMarcarLidas()
  const [soPorLer, setSoPorLer] = useState(false)

  const porLer = data.filter((n) => !n.lida_em).length
  const lista = soPorLer ? data.filter((n) => !n.lida_em) : data

  return (
    <>
      <PageHeader
        titulo="Notificações"
        descricao="Avisos de vencimentos, devoluções em atraso, reservas e transferências."
        acoes={
          porLer > 0 && (
            <Button variante="secundario" aCarregar={marcar.isPending} onClick={() => marcar.mutate(undefined)}>
              Marcar todas como lidas
            </Button>
          )
        }
      />

      <Card>
        <CardHeader
          titulo="Os seus avisos"
          descricao={isPending ? 'A carregar...' : porLer > 0 ? `${porLer} por ler` : 'Nada por ler'}
          acoes={
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={soPorLer}
                onChange={(e) => setSoPorLer(e.target.checked)}
                className="h-4 w-4 accent-marinho"
              />
              Só por ler
            </label>
          }
        />

        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : isPending ? (
          <p className="px-4 py-8 text-center text-sm text-texto-suave">A carregar...</p>
        ) : lista.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-texto-suave">
            {soPorLer ? 'Não tem avisos por ler.' : 'Ainda não tem notificações.'}
          </p>
        ) : (
          <ul className="divide-y divide-linha">
            {lista.map((n) => {
              const porLerEsta = !n.lida_em
              return (
                <li
                  key={n.id}
                  className={cn('border-l-[3px] px-4 py-3 sm:px-5', porLerEsta ? 'border-l-destaque bg-em-uso-fundo/40' : 'border-l-transparent')}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <time dateTime={n.criada_em} className="text-xs text-texto-suave">
                      {formatarDataHoraCurta(n.criada_em)}
                    </time>
                    <span className="rotulo text-[11px] text-texto-suave">{ROTULOS_TIPO_NOTIFICACAO[n.tipo]}</span>
                    {porLerEsta && <StatusBadge estado="em_uso" texto="Nova" />}
                  </div>
                  <p className={cn('mt-1 text-sm', porLerEsta ? 'font-semibold text-marinho' : 'text-texto')}>{n.titulo}</p>
                  <p className="text-sm text-texto-suave">{n.corpo}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    <Link
                      to={destinoSeguro(n.url)}
                      onClick={() => porLerEsta && marcar.mutate([n.id])}
                      className="rotulo text-destaque hover:underline"
                    >
                      Abrir
                    </Link>
                    {porLerEsta && (
                      <button
                        type="button"
                        onClick={() => marcar.mutate([n.id])}
                        className="rotulo text-texto-suave hover:text-marinho hover:underline"
                      >
                        Marcar como lida
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <p className="mt-4 text-sm text-texto-suave">
        Para receber os avisos no telemóvel ou no computador mesmo com a aplicação fechada, ative as notificações no{' '}
        <Link to="/perfil" className="text-destaque hover:underline">
          seu perfil
        </Link>
        .
      </p>
    </>
  )
}
