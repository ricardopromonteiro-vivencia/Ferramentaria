/** Miniatura quadrada da foto de uma ferramenta; vazia se ainda não houver foto. */
export function Miniatura({ url, nome }: { url?: string; nome: string }) {
  return (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-base bg-fundo">
      {url && <img src={url} alt={`Fotografia de ${nome}`} className="h-full w-full object-cover" loading="lazy" />}
    </div>
  )
}