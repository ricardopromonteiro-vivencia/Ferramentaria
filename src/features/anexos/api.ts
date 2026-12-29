import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Anexo, TipoAnexo } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import { extensaoDe, otimizarImagem, PERFIL_DOCUMENTO, PERFIL_FOTO } from '../../lib/imagem'
import { supabase } from '../../lib/supabase'
import { CHAVES } from '../ferramentas/api'
import { caminhoMiniatura, eImagem, eLink, extensao, mimeDe, nomeDeLink, trocarExtensao, validarLink } from './ficheiros'

type Bucket = 'fotos' | 'anexos'

const VALIDADE_URL_S = 3600
/** Ficheiros com nome único nunca mudam: podem ficar em cache um ano. */
const CACHE_CONTROL = '31536000'

export const chaveAnexos = (ferramentaId: string) => ['anexos', ferramentaId] as const

export function useAnexos(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: chaveAnexos(ferramentaId ?? ''),
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<Anexo[]> => {
      const { data, error } = await supabase
        .from('anexos')
        .select('*')
        .eq('ferramenta_id', ferramentaId!)
        .order('criado_em')
      if (error) throw new ErroApp(error)
      return data
    },
  })
}

/** Ligações temporárias para ficheiros privados (um pedido para vários ficheiros). */
export function useUrlsAssinadas(bucket: Bucket, caminhos: string[]) {
  const unicos = [...new Set(caminhos.filter(Boolean))].sort()
  return useQuery({
    queryKey: ['urls', bucket, unicos],
    enabled: unicos.length > 0,
    staleTime: (VALIDADE_URL_S - 600) * 1000,
    gcTime: (VALIDADE_URL_S - 600) * 1000,
    queryFn: async (): Promise<Record<string, string>> => {
      // Os links externos já são o próprio endereço
      const mapa: Record<string, string> = Object.fromEntries(unicos.filter(eLink).map((u) => [u, u]))
      const ficheiros = unicos.filter((c) => !eLink(c))
      if (ficheiros.length === 0) return mapa
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(ficheiros, VALIDADE_URL_S)
      if (error) throw new ErroApp(error)
      for (const item of data) if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl
      return mapa
    },
  })
}

export async function abrirDocumento(anexo: Pick<Anexo, 'bucket' | 'caminho' | 'nome'>, transferir = false) {
  if (eLink(anexo.caminho)) return anexo.caminho
  const { data, error } = await supabase.storage
    .from(anexo.bucket)
    .createSignedUrl(anexo.caminho, 300, transferir ? { download: anexo.nome } : undefined)
  if (error) throw new ErroApp(error)
  return data.signedUrl
}

async function carregar(bucket: Bucket, caminho: string, blob: Blob, contentType: string) {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(caminho, blob, { contentType, cacheControl: CACHE_CONTROL, upsert: false })
  if (error) throw new ErroApp(error)
}

async function apagarFicheiros(bucket: Bucket, caminhos: string[]) {
  const ficheiros = caminhos.filter((c) => !eLink(c))
  if (ficheiros.length > 0) await supabase.storage.from(bucket).remove(ficheiros)
}

function useInvalidar(ferramentaId: string) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: chaveAnexos(ferramentaId) })
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

export type ResultadoCarregamento = { id?: string; nome: string; tamanhoOriginal: number; tamanhoFinal: number }

/** Otimiza a fotografia no browser e carrega a versão principal e a miniatura. */
export function useCarregarFoto(ferramentaId: string) {
  const invalidar = useInvalidar(ferramentaId)
  return useMutation({
    mutationFn: async (ficheiro: File): Promise<ResultadoCarregamento> => {
      const img = await otimizarImagem(ficheiro, PERFIL_FOTO)
      const base = `${ferramentaId}/${crypto.randomUUID()}`
      const caminho = `${base}.${extensaoDe(img.mime)}`
      const mini = img.miniatura ? caminhoMiniatura(caminho) : null
      const carregados: string[] = []
      try {
        await carregar('fotos', caminho, img.blob, img.mime)
        carregados.push(caminho)
        if (mini && img.miniatura) {
          await carregar('fotos', mini, img.miniatura, img.mime)
          carregados.push(mini)
        }
        const { error } = await supabase.from('anexos').insert({
          ferramenta_id: ferramentaId,
          tipo: 'foto',
          nome: trocarExtensao(ficheiro.name, extensaoDe(img.mime)),
          bucket: 'fotos',
          caminho,
          caminho_miniatura: mini,
          mime: img.mime,
          tamanho_bytes: img.blob.size,
          largura: img.largura,
          altura: img.altura,
        })
        if (error) throw new ErroApp(error)
      } catch (e) {
        await apagarFicheiros('fotos', carregados)
        throw e
      }
      return { nome: ficheiro.name, tamanhoOriginal: ficheiro.size, tamanhoFinal: img.blob.size + (img.miniatura?.size ?? 0) }
    },
    onSettled: invalidar,
  })
}

/** Documentos são carregados tal como estão; imagens (por exemplo, fotos de certificados) são otimizadas. */
export function useCarregarDocumento(ferramentaId: string) {
  const invalidar = useInvalidar(ferramentaId)
  return useMutation({
    mutationFn: async ({
      ficheiro,
      tipo,
      descricao,
    }: {
      ficheiro: File
      tipo: Exclude<TipoAnexo, 'foto'>
      descricao?: string
    }): Promise<ResultadoCarregamento> => {
      let blob: Blob = ficheiro
      let mime = mimeDe(ficheiro)
      let nome = ficheiro.name
      let ext = extensao(ficheiro.name) || 'bin'
      let dimensoes: { largura: number; altura: number } | null = null

      if (eImagem(ficheiro)) {
        const img = await otimizarImagem(ficheiro, PERFIL_DOCUMENTO)
        blob = img.blob
        mime = img.mime
        ext = extensaoDe(img.mime)
        nome = trocarExtensao(ficheiro.name, ext)
        dimensoes = { largura: img.largura, altura: img.altura }
      }

      const caminho = `${ferramentaId}/${crypto.randomUUID()}.${ext}`
      await carregar('anexos', caminho, blob, mime)
      const { data, error } = await supabase
        .from('anexos')
        .insert({
          ferramenta_id: ferramentaId,
          tipo,
          nome,
          descricao: descricao?.trim() || null,
          bucket: 'anexos',
          caminho,
          mime,
          tamanho_bytes: blob.size,
          largura: dimensoes?.largura ?? null,
          altura: dimensoes?.altura ?? null,
        })
        .select('id')
        .single()
      if (error) {
        await apagarFicheiros('anexos', [caminho])
        throw new ErroApp(error)
      }
      return { id: data.id, nome: ficheiro.name, tamanhoOriginal: ficheiro.size, tamanhoFinal: blob.size }
    },
    onSettled: invalidar,
  })
}

/** Regista uma fotografia ou um documento que está noutro sítio (link http/https). Nada vai para o Storage. */
export function useCarregarLink(ferramentaId: string) {
  const invalidar = useInvalidar(ferramentaId)
  return useMutation({
    mutationFn: async ({
      endereco,
      tipo,
      nome,
      descricao,
    }: {
      endereco: string
      tipo: TipoAnexo
      nome?: string
      descricao?: string
    }): Promise<{ id: string; nome: string }> => {
      const valido = validarLink(endereco)
      if (!valido.ok) throw new Error(valido.erro)
      const nomeFinal = nome?.trim() || nomeDeLink(valido.url)
      const { data, error } = await supabase
        .from('anexos')
        .insert({
          ferramenta_id: ferramentaId,
          tipo,
          nome: nomeFinal,
          descricao: descricao?.trim() || null,
          bucket: tipo === 'foto' ? 'fotos' : 'anexos',
          caminho: valido.url,
          mime: 'text/uri-list',
        })
        .select('id')
        .single()
      if (error) throw new ErroApp(error)
      return { id: data.id, nome: nomeFinal }
    },
    onSettled: invalidar,
  })
}

/** Apaga o registo primeiro (é o que conta para a aplicação) e depois os ficheiros. */
export function useRemoverAnexo(ferramentaId: string) {
  const invalidar = useInvalidar(ferramentaId)
  return useMutation({
    mutationFn: async (anexo: Anexo) => {
      const { error } = await supabase.from('anexos').delete().eq('id', anexo.id).select('id').single()
      if (error) throw new ErroApp(error)
      await apagarFicheiros(
        anexo.bucket,
        [anexo.caminho, anexo.caminho_miniatura].filter((c): c is string => Boolean(c)),
      )
    },
    onSettled: invalidar,
  })
}

export function useDefinirFotoPrincipal(ferramentaId: string) {
  const invalidar = useInvalidar(ferramentaId)
  return useMutation({
    mutationFn: async (anexoId: string) => {
      const { error } = await supabase.rpc('definir_foto_principal', { p_anexo: anexoId })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}
