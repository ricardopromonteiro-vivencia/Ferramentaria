-- =====================================================================
-- Estado do equipamento ao levantar
-- Executar no SQL Editor depois de 20261215000014_alerta_calibracao.sql
--
-- levantar_ferramenta ganha p_estado_conservacao. A aplicação exige-o sempre que alguém
-- levanta uma ferramenta. Se for diferente do estado registado, a ferramenta passa a ter
-- esse estado e fica uma entrada no histórico de estado, na mesma transação do levantamento.
-- O parâmetro é opcional na base de dados para não quebrar chamadas antigas (por exemplo
-- os testes SQL): sem ele, o estado de conservação não muda.
-- =====================================================================

drop function if exists public.levantar_ferramenta(uuid, timestamptz, boolean, text, uuid);

create or replace function public.levantar_ferramenta(
  p_ferramenta         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null,
  p_estado_conservacao public.estado_conservacao default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_antes public.estado_conservacao;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para levantar ferramentas.' using errcode = '42501';
  end if;

  v_id := public.abrir_utilizacao(
    p_ferramenta, (select auth.uid()), p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada
  );

  if p_estado_conservacao is not null then
    -- abrir_utilizacao já validou e bloqueou a ferramenta nesta transação
    select estado_conservacao into v_antes from public.ferramentas where id = p_ferramenta;
    if v_antes is distinct from p_estado_conservacao then
      update public.ferramentas set estado_conservacao = p_estado_conservacao where id = p_ferramenta;
      insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, nota, autor_id)
      values (p_ferramenta, 'conservacao', v_antes::text, p_estado_conservacao::text,
              'Indicado ao levantar a ferramenta.', (select auth.uid()));
    end if;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text, uuid, public.estado_conservacao) from public, anon;
grant execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text, uuid, public.estado_conservacao) to authenticated;
