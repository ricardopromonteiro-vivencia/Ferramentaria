import { useState } from 'react'
import { VisorImagem } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useUrlsAssinadas } from './api'

type FotoPrincipalProps = {
  caminho: string | null
  nome: string
  className?: string
}

/** Foto principal da ferramenta. Toque para ver em ecrã inteiro. */
export function FotoPrincipal({ caminho, nome, className }: FotoPrincipalProps) {
  const { data: urls, isPending } = useUrlsAssinadas('fotos', caminho ? [caminho] : [])
  const [aberta, setAberta] = useState(false)
  const url = caminho ? urls?.[caminho] : undefined

  if (!caminho) {
    return (
      <div className={cn('flex aspect-[4/3] items-center justify-center bg-fundo text-sm text-texto-suave', className)}>
        Sem fotografia
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => url && setAberta(true)}
        className={cn('block aspect-[4/3] w-full overflow-hidden bg-fundo', className)}
        aria-label={`Ver fotografia de ${nome} em ecrã inteiro`}
      >
        {url ? (
          <img src={url} alt={`Fotografia de ${nome}`} className="h-full w-full object-contain" loading="lazy" />
        ) : (
          <span className="text-sm text-texto-suave">{isPending ? 'A carregar...' : 'Fotografia indisponível'}</span>
        )}
      </button>
      <VisorImagem url={aberta ? (url ?? null) : null} descricao={nome} aoFechar={() => setAberta(false)} />
    </>
  )
}
