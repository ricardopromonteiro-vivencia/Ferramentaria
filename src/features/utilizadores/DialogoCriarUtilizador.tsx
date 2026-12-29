import { useState, type FormEvent } from 'react'
import { Aviso, Dialogo, Input } from '../../components/ui'
import { validarEmail, validarNome } from '../../lib/validacao'
import { useCriarUtilizador, type NovoUtilizador } from './api'
import { abrirProgramaEmail, ligacaoMailto, montarEmailBoasVindas } from './boasVindas'

type DialogoCriarUtilizadorProps = {
  /** Nome de quem cria a conta, usado para assinar o email. */
  remetente?: string
  aoFechar: () => void
}

/**
 * Cria uma conta com nome e email. Depois de criada, mostra as credenciais e o botão
 * "Enviar email", que abre o programa de email do dispositivo com a mensagem já escrita.
 * Montar apenas quando aberto, para o formulário começar limpo.
 */
export function DialogoCriarUtilizador({ remetente, aoFechar }: DialogoCriarUtilizadorProps) {
  const criar = useCriarUtilizador()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [erros, setErros] = useState<{ nome?: string; email?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()
  const [criado, setCriado] = useState<NovoUtilizador>()

  function submeter(e?: FormEvent) {
    e?.preventDefault()
    const novos = { nome: validarNome(nome), email: validarEmail(email) }
    setErros(novos)
    setErroGeral(undefined)
    if (novos.nome || novos.email) return
    criar.mutate(
      { nome: nome.trim(), email: email.trim() },
      { onSuccess: setCriado, onError: (err) => setErroGeral(err.message) },
    )
  }

  if (criado) {
    const mensagem = montarEmailBoasVindas({
      nome: criado.nome,
      email: criado.email,
      palavraPasse: criado.palavraPasse,
      url: window.location.origin,
      remetente,
    })
    return (
      <Dialogo
        aberto
        titulo="Utilizador criado"
        textoConfirmar="Enviar email"
        textoCancelar="Fechar"
        aoConfirmar={() => abrirProgramaEmail(ligacaoMailto(criado.email, mensagem.assunto, mensagem.corpo))}
        aoCancelar={aoFechar}
      >
        <div className="flex flex-col gap-4">
          <Aviso tipo="sucesso">
            A conta de <strong>{criado.nome}</strong> foi criada com o papel de utilizador.
          </Aviso>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-base border border-linha bg-fundo px-3 py-3">
            <dt className="rotulo text-[11px] text-texto-suave">Email</dt>
            <dd className="break-all">{criado.email}</dd>
            <dt className="rotulo text-[11px] text-texto-suave">Palavra-passe</dt>
            <dd className="select-all break-all font-mono font-semibold text-marinho">{criado.palavraPasse}</dd>
          </dl>
          <p className="text-texto-suave">
            Toque em <strong>Enviar email</strong> para abrir o seu programa de email com a mensagem de boas-vindas e
            estas credenciais já escritas. A palavra-passe só é mostrada agora: depois de fechar, não a pode consultar. O
            utilizador pode alterá-la em "O meu perfil".
          </p>
        </div>
      </Dialogo>
    )
  }

  return (
    <Dialogo
      aberto
      titulo="Criar utilizador"
      textoConfirmar="Criar"
      aProcessar={criar.isPending}
      aoConfirmar={() => submeter()}
      aoCancelar={aoFechar}
    >
      <form onSubmit={submeter} noValidate className="flex flex-col gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}
        <Input
          rotulo="Nome"
          obrigatorio
          autoComplete="off"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          erro={erros.nome}
          maxLength={120}
        />
        <Input
          rotulo="Email"
          obrigatorio
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
          ajuda="A palavra-passe é gerada pela aplicação. A conta começa como utilizador."
        />
        <button type="submit" className="hidden" tabIndex={-1} aria-hidden="true" />
      </form>
    </Dialogo>
  )
}
