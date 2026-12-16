import { describe, expect, it } from 'vitest'
import {
  argumentosAuditoria,
  descreverEntrada,
  descreverRegisto,
  FILTRO_AUDITORIA_INICIAL,
  formatarValor,
  haFiltros,
  linhasDetalhe,
  totalPaginas,
  type EntradaAuditoria,
  type Resolvedores,
} from './modelo'

const res: Resolvedores = {
  utilizador: (id) => ({ u1: 'Ana Costa', u2: 'Rui Sá' })[id],
  ferramenta: (id) => ({ f1: 'Berbequim' })[id],
  categoria: (id) => ({ c1: 'Elétricas' })[id],
}

function entrada(parcial: Partial<EntradaAuditoria>): EntradaAuditoria {
  return {
    id: 1,
    tabela: 'ferramentas',
    registo_id: 'f1',
    acao: 'alterar',
    antes: null,
    depois: null,
    campos_alterados: null,
    autor_id: 'u1',
    autor_nome: 'Ana Costa',
    autor_email: 'ana@exemplo.pt',
    criado_em: '2026-12-15T10:30:05Z',
    total: 1,
    ...parcial,
  }
}

describe('formatarValor', () => {
  it('troca identificadores por nomes e códigos por rótulos', () => {
    expect(formatarValor('perfis', 'papel', 'responsavel', res)).toBe('Responsável')
    expect(formatarValor('ferramentas', 'disponibilidade', 'em_uso', res)).toBe('Em uso')
    expect(formatarValor('ferramentas', 'estado_conservacao', 'razoavel', res)).toBe('Razoável')
    expect(formatarValor('ferramentas', 'motivo_indisponibilidade', 'em_reparacao', res)).toBe('Em reparação')
    expect(formatarValor('ferramentas', 'utilizador_em_posse', 'u2', res)).toBe('Rui Sá')
    expect(formatarValor('ferramentas', 'categoria_id', 'c1', res)).toBe('Elétricas')
    expect(formatarValor('utilizacoes', 'ferramenta_id', 'f1', res)).toBe('Berbequim')
  })

  it('mostra remoções de nomes e ferramentas como "removida"', () => {
    expect(formatarValor('reservas', 'utilizador_id', 'x', res)).toBe('conta removida')
    expect(formatarValor('reservas', 'ferramenta_id', 'x', res)).toBe('ferramenta removida')
  })

  it('formata booleanos, listas, datas, pesos e vazios', () => {
    expect(formatarValor('perfis', 'ativo', false, res)).toBe('Não')
    expect(formatarValor('utilizacoes', 'indeterminada', true, res)).toBe('Sim')
    expect(formatarValor('alertas_config', 'dias_antecedencia', [30, 15, 7], res)).toBe('30, 15, 7')
    expect(formatarValor('alertas_config', 'data_vencimento', '2027-03-31', res)).toBe('31/03/2027')
    expect(formatarValor('utilizacoes', 'devolvido_em', new Date(2026, 11, 15, 9, 5).toISOString(), res)).toBe('15/12/2026 09:05')
    expect(formatarValor('ferramentas', 'peso_kg', 2.5, res)).toBe('2,5 kg')
    expect(formatarValor('ferramentas', 'observacoes', null, res)).toBe('-')
    expect(formatarValor('ferramentas', 'observacoes', '', res)).toBe('-')
  })

  it('o tipo depende da entidade', () => {
    expect(formatarValor('anexos', 'tipo', 'certificado', res)).toBe('Certificado')
    expect(formatarValor('eventos_manutencao', 'tipo', 'inspecao', res)).toBe('Inspeção')
    expect(formatarValor('alertas_config', 'tipo', 'licenca', res)).toBe('Licença')
  })
})

describe('linhasDetalhe', () => {
  it('na alteração mostra só os campos alterados, antes e depois', () => {
    const linhas = linhasDetalhe(
      entrada({
        tabela: 'perfis',
        antes: { id: 'u2', nome: 'Rui Sá', papel: 'utilizador', atualizado_em: 'x' },
        depois: { id: 'u2', nome: 'Rui Sá', papel: 'responsavel', atualizado_em: 'y' },
        campos_alterados: ['atualizado_em', 'papel'],
      }),
      res,
    )
    expect(linhas).toEqual([{ campo: 'Papel', antes: 'Utilizador', depois: 'Responsável' }])
  })

  it('ordena os campos como no formulário', () => {
    const linhas = linhasDetalhe(
      entrada({
        antes: { local_fisico: 'A1', nome: 'Berbequim', observacoes: null },
        depois: { local_fisico: 'B2', nome: 'Berbequim Pro', observacoes: 'Novo' },
        campos_alterados: ['observacoes', 'local_fisico', 'nome'],
      }),
      res,
    )
    expect(linhas.map((l) => l.campo)).toEqual(['Nome', 'Local físico', 'Observações'])
    expect(linhas[2]).toEqual({ campo: 'Observações', antes: '-', depois: 'Novo' })
  })

  it('na criação mostra os valores iniciais sem os campos técnicos nem os vazios', () => {
    const linhas = linhasDetalhe(
      entrada({
        acao: 'inserir',
        depois: {
          id: 'f1', nome: 'Berbequim', codigo_interno: 'FER-0001', categoria_id: 'c1', peso_kg: null,
          criado_em: 'x', atualizado_em: 'y', criado_por: 'u1', foto_path: null, arquivada: false,
        },
      }),
      res,
    )
    expect(linhas).toEqual([
      { campo: 'Nome', depois: 'Berbequim' },
      { campo: 'Categoria', depois: 'Elétricas' },
      { campo: 'Código interno', depois: 'FER-0001' },
      { campo: 'Arquivada', depois: 'Não' },
    ])
  })

  it('na remoção mostra o que existia', () => {
    const linhas = linhasDetalhe(
      entrada({ acao: 'remover', tabela: 'categorias', antes: { id: 'c1', nome: 'Elétricas', criado_em: 'x' } }),
      res,
    )
    expect(linhas).toEqual([{ campo: 'Nome', antes: 'Elétricas' }])
  })

  it('campos desconhecidos aparecem com um nome legível', () => {
    const linhas = linhasDetalhe(
      entrada({ antes: { novo_campo_x: 1 }, depois: { novo_campo_x: 2 }, campos_alterados: ['novo_campo_x'] }),
      res,
    )
    expect(linhas[0]).toEqual({ campo: 'Novo campo x', antes: '1', depois: '2' })
  })
})

describe('descreverEntrada', () => {
  it('escreve quem fez o quê, com nomes', () => {
    expect(
      descreverEntrada(
        entrada({ depois: { nome: 'Berbequim', codigo_interno: 'FER-0001' }, antes: { nome: 'Berbequim', codigo_interno: 'FER-0001' } }),
        res,
      ),
    ).toBe('Ana Costa alterou a ferramenta Berbequim (FER-0001)')
    expect(
      descreverEntrada(
        entrada({ tabela: 'utilizacoes', acao: 'inserir', depois: { ferramenta_id: 'f1', utilizador_id: 'u2' } }),
        res,
      ),
    ).toBe('Ana Costa criou a utilização Berbequim, Rui Sá')
    expect(
      descreverEntrada(
        entrada({ tabela: 'alertas_config', acao: 'remover', antes: { tipo: 'licenca', ferramenta_id: 'f1' } }),
        res,
      ),
    ).toBe('Ana Costa removeu o alerta licença em Berbequim')
  })

  it('sem autor, atribui a ação ao sistema', () => {
    const e = entrada({
      tabela: 'perfis',
      acao: 'inserir',
      autor_nome: null,
      autor_id: null,
      depois: { nome: 'Rui Sá', email: 'rui@exemplo.pt' },
    })
    expect(descreverEntrada(e, res)).toBe('Sistema criou a conta Rui Sá (rui@exemplo.pt)')
  })

  it('identifica o registo mesmo sem dados conhecidos', () => {
    expect(descreverRegisto({ tabela: 'reservas', antes: null, depois: { ferramenta_id: 'x', utilizador_id: 'y' } }, res)).toBe(
      'ferramenta removida, conta removida',
    )
  })
})

describe('filtros e paginação', () => {
  it('traduz os filtros para a consulta, com o dia final inclusivo', () => {
    const a = argumentosAuditoria(
      { desde: '2026-12-01', ate: '2026-12-31', tabela: 'ferramentas', acao: 'alterar', autor: 'u1', ferramenta: 'f1' },
      2,
    )
    expect(a.p_desde).toBe(new Date(2026, 11, 1).toISOString())
    expect(a.p_ate).toBe(new Date(2027, 0, 1).toISOString())
    expect(a).toMatchObject({ p_tabela: 'ferramentas', p_acao: 'alterar', p_autor: 'u1', p_ferramenta: 'f1', p_limite: 25, p_desvio: 50 })
  })

  it('filtros vazios não filtram', () => {
    expect(argumentosAuditoria(FILTRO_AUDITORIA_INICIAL, 0)).toEqual({
      p_desde: null,
      p_ate: null,
      p_tabela: null,
      p_acao: null,
      p_autor: null,
      p_ferramenta: null,
      p_limite: 25,
      p_desvio: 0,
    })
  })

  it('conta páginas e deteta filtros ativos', () => {
    expect(totalPaginas(0)).toBe(1)
    expect(totalPaginas(25)).toBe(1)
    expect(totalPaginas(26)).toBe(2)
    expect(haFiltros(FILTRO_AUDITORIA_INICIAL)).toBe(false)
    expect(haFiltros({ ...FILTRO_AUDITORIA_INICIAL, autor: 'u1' })).toBe(true)
  })
})
