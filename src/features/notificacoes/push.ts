import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'

export type EstadoPush =
  /** iPhone e iPad: só funciona com a aplicação instalada no ecrã principal. */
  | { tipo: 'ios_sem_instalar' }
  | { tipo: 'nao_suportado' }
  /** Falta a chave pública VAPID na configuração da aplicação. */
  | { tipo: 'sem_configuracao' }
  | { tipo: 'bloqueado' }
  | { tipo: 'desativado' }
  | { tipo: 'ativo' }

export function ehIos(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** A aplicação foi aberta a partir do ícone no ecrã principal, e não no browser. */
export function emModoApp(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export function suportePush(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** A chave pública VAPID vem em base64url; o browser pede-a em bytes. */
export function chaveParaBytes(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

async function subscricaoAtual(): Promise<PushSubscription | null> {
  const registo = await navigator.serviceWorker.getRegistration()
  return registo ? registo.pushManager.getSubscription() : null
}

export async function estadoPush(chaveVapid: string | undefined): Promise<EstadoPush> {
  if (!suportePush()) return ehIos() && !emModoApp() ? { tipo: 'ios_sem_instalar' } : { tipo: 'nao_suportado' }
  if (!chaveVapid) return { tipo: 'sem_configuracao' }
  if (Notification.permission === 'denied') return { tipo: 'bloqueado' }
  const subscricao = await subscricaoAtual()
  return Notification.permission === 'granted' && subscricao ? { tipo: 'ativo' } : { tipo: 'desativado' }
}

function mesmaChave(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false
  const x = new Uint8Array(a)
  return x.length === b.length && x.every((v, i) => v === b[i])
}

/** Pede a permissão, subscreve este dispositivo e guarda-o na conta. */
export async function ativarPush(chaveVapid: string): Promise<void> {
  const permissao = await Notification.requestPermission()
  if (permissao === 'denied') throw new Error('As notificações estão bloqueadas neste browser. Permita-as nas definições do site.')
  if (permissao !== 'granted') throw new Error('Não foi concedida a permissão para notificações.')

  const registo = await navigator.serviceWorker.ready
  const chave = chaveParaBytes(chaveVapid)

  // Uma subscrição criada com outra chave VAPID já não serve: substitui-se
  let subscricao = await registo.pushManager.getSubscription()
  if (subscricao && !mesmaChave(subscricao.options.applicationServerKey, chave)) {
    await subscricao.unsubscribe()
    subscricao = null
  }
  subscricao ??= await registo.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave as BufferSource })

  const { p256dh, auth } = subscricao.toJSON().keys ?? {}
  if (!p256dh || !auth) throw new Error('O browser não devolveu as chaves da subscrição.')

  const { error } = await supabase.rpc('guardar_subscricao_push', {
    p_endpoint: subscricao.endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_agente: navigator.userAgent.slice(0, 300),
  })
  if (error) throw new ErroApp(error)
}

/** Remove este dispositivo da conta e anula a subscrição no browser, mesmo que a rede falhe. */
export async function desativarPush(): Promise<void> {
  const subscricao = await subscricaoAtual()
  if (!subscricao) return
  try {
    const { error } = await supabase.rpc('remover_subscricao_push', { p_endpoint: subscricao.endpoint })
    if (error) throw new ErroApp(error)
  } finally {
    await subscricao.unsubscribe()
  }
}
