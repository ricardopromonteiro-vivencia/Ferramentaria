import { useId, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const baseControlo =
  'w-full rounded-base border border-linha bg-superficie px-3 text-sm text-texto placeholder:text-texto-suave/70 focus:border-destaque focus:outline-none focus:ring-2 focus:ring-destaque/20 disabled:bg-fundo disabled:text-texto-suave aria-[invalid=true]:border-indisponivel'

type Comum = {
  rotulo: string
  erro?: string
  ajuda?: ReactNode
  obrigatorio?: boolean
}

function Envolvente({
  id,
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  children,
}: Comum & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="rotulo text-xs text-marinho">
        {rotulo}
        {obrigatorio && <span className="text-indisponivel"> (obrigatório)</span>}
      </label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-xs text-indisponivel">
          {erro}
        </p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="text-xs text-texto-suave">
          {ajuda}
        </p>
      ) : null}
    </div>
  )
}

function descricao(id: string, erro?: string, ajuda?: ReactNode) {
  if (erro) return `${id}-erro`
  if (ajuda) return `${id}-ajuda`
  return undefined
}

export function Input({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  id: idExterno,
  ...props
}: Comum & ComponentProps<'input'>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <input
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'h-10', className)}
        {...props}
      />
    </Envolvente>
  )
}

export function Select({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  children,
  id: idExterno,
  ...props
}: Comum & ComponentProps<'select'>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <select
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'h-10', className)}
        {...props}
      >
        {children}
      </select>
    </Envolvente>
  )
}

export function Textarea({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  id: idExterno,
  ...props
}: Comum & ComponentProps<'textarea'>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <textarea
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'min-h-24 py-2', className)}
        {...props}
      />
    </Envolvente>
  )
}

function Olho({ riscado }: { riscado: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {riscado && <path d="M4 4l16 16" />}
    </svg>
  )
}

/** Campo de palavra-passe com botão para mostrar ou esconder o que se escreve. */
export function InputPalavraPasse({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  id: idExterno,
  ...props
}: Comum & Omit<ComponentProps<'input'>, 'type'>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  const [visivel, setVisivel] = useState(false)
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <div className="relative">
        <input
          id={id}
          type={visivel ? 'text' : 'password'}
          required={obrigatorio}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricao(id, erro, ajuda)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={cn(baseControlo, 'h-10 pr-11', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-pressed={visivel}
          aria-label={visivel ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
          title={visivel ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-texto-suave hover:text-marinho focus-visible:text-marinho"
        >
          <Olho riscado={visivel} />
        </button>
      </div>
    </Envolvente>
  )
}