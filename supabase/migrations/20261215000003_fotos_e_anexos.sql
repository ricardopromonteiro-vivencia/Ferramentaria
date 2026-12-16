-- =====================================================================
-- Task 5: Fotos e anexos (certificados, manuais)
-- Executar no SQL Editor depois de 20261215000002_ferramentas_e_auditoria.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Buckets privados no Storage
--   fotos:  imagens já otimizadas no browser (WebP ou JPEG), máx. 2 MB
--   anexos: certificados, manuais e outros documentos, máx. 20 MB
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('fotos', 'fotos', false, 2097152, array['image/webp', 'image/jpeg']),
  ('anexos', 'anexos', false, 20971520, array[
    'application/pdf',
    'image/webp',
    'image/jpeg',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain'
  ])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- Tabela de anexos
-- ---------------------------------------------------------------------
create type public.tipo_anexo as enum ('foto', 'certificado', 'manual', 'outro');

create table public.anexos (
  id                uuid primary key default gen_random_uuid(),
  ferramenta_id     uuid not null,
  tipo              public.tipo_anexo not null,
  nome              text not null check (char_length(trim(nome)) between 1 and 255),
  descricao         text check (char_length(descricao) <= 500),
  bucket            text not null check (bucket in ('fotos', 'anexos')),
  caminho           text not null,
  caminho_miniatura text,
  mime              text not null,
  tamanho_bytes     integer not null check (tamanho_bytes > 0),
  largura           integer check (largura > 0),
  altura            integer check (altura > 0),
  carregado_por     uuid default auth.uid(),
  criado_em         timestamptz not null default now(),

  -- Com anexos, a ferramenta é arquivada em vez de apagada (ver ferramenta_tem_historico)
  constraint anexos_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete restrict,
  constraint anexos_carregado_por_fkey
    foreign key (carregado_por) references public.perfis (id) on delete set null,
  constraint anexos_caminho_unico unique (bucket, caminho),
  -- Fotos no bucket de fotos; documentos no bucket de anexos
  constraint anexos_bucket_coerente check ((tipo = 'foto') = (bucket = 'fotos')),
  -- Os ficheiros ficam numa pasta com o id da ferramenta
  constraint anexos_caminho_na_pasta check (
    caminho like ferramenta_id::text || '/%'
    and (caminho_miniatura is null or caminho_miniatura like ferramenta_id::text || '/%')
  )
);

create index anexos_ferramenta_idx on public.anexos (ferramenta_id, tipo, criado_em);

create trigger auditar_anexos
  after insert or update or delete on public.anexos
  for each row execute function public.registar_auditoria();

-- ---------------------------------------------------------------------
-- Foto principal: gerida pela base de dados
-- ---------------------------------------------------------------------

-- A primeira foto passa a principal
create or replace function public.anexo_foto_inserida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo = 'foto' then
    update public.ferramentas
    set foto_path = new.caminho
    where id = new.ferramenta_id and foto_path is null;
  end if;
  return new;
end;
$$;

create trigger anexos_apos_inserir
  after insert on public.anexos
  for each row execute function public.anexo_foto_inserida();

-- Ao remover a foto principal, a foto mais antiga restante passa a principal
create or replace function public.anexo_foto_removida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.tipo = 'foto' then
    update public.ferramentas f
    set foto_path = (
      select a.caminho from public.anexos a
      where a.ferramenta_id = old.ferramenta_id and a.tipo = 'foto'
      order by a.criado_em, a.id
      limit 1
    )
    where f.id = old.ferramenta_id and f.foto_path = old.caminho;
  end if;
  return old;
end;
$$;

create trigger anexos_apos_remover
  after delete on public.anexos
  for each row execute function public.anexo_foto_removida();

create or replace function public.definir_foto_principal(p_anexo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anexo public.anexos;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem alterar a foto principal.' using errcode = '42501';
  end if;
  select * into v_anexo from public.anexos where id = p_anexo and tipo = 'foto';
  if not found then
    raise exception 'A fotografia não existe.' using errcode = 'P0001';
  end if;
  update public.ferramentas set foto_path = v_anexo.caminho where id = v_anexo.ferramenta_id;
end;
$$;

-- A foto principal deixa de poder ser alterada diretamente
revoke insert (foto_path), update (foto_path) on public.ferramentas from authenticated;

-- Ferramentas com anexos têm histórico: são arquivadas em vez de apagadas
create or replace function public.ferramenta_tem_historico(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.anexos where ferramenta_id = p_id)
$$;

-- ---------------------------------------------------------------------
-- Permissões e RLS de anexos
-- ---------------------------------------------------------------------
alter table public.anexos enable row level security;
revoke all on public.anexos from anon, authenticated;
grant select, delete on public.anexos to authenticated;
grant insert (ferramenta_id, tipo, nome, descricao, bucket, caminho, caminho_miniatura, mime,
              tamanho_bytes, largura, altura)
  on public.anexos to authenticated;
grant update (descricao) on public.anexos to authenticated;

create policy anexos_ler on public.anexos for select to authenticated using (public.e_ativo());
create policy anexos_inserir on public.anexos for insert to authenticated with check (public.e_gestor());
create policy anexos_atualizar on public.anexos for update to authenticated
  using (public.e_gestor()) with check (public.e_gestor());
create policy anexos_remover on public.anexos for delete to authenticated using (public.e_gestor());

revoke execute on function public.definir_foto_principal(uuid) from public, anon;
grant execute on function public.definir_foto_principal(uuid) to authenticated;
revoke execute on function public.anexo_foto_inserida() from public, anon, authenticated;
revoke execute on function public.anexo_foto_removida() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Políticas do Storage
--   Ler: qualquer utilizador ativo (através de ligações temporárias)
--   Carregar e apagar: administrador e responsável, numa pasta com o id de uma ferramenta
--   Substituir ficheiros: não permitido (cada ficheiro tem nome único)
-- ---------------------------------------------------------------------
create policy ferramentaria_ler_ficheiros
  on storage.objects for select
  to authenticated
  using (bucket_id in ('fotos', 'anexos') and public.e_ativo());

create policy ferramentaria_carregar_ficheiros
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('fotos', 'anexos')
    and public.e_gestor()
    and exists (
      select 1 from public.ferramentas f
      where f.id::text = (storage.foldername(name))[1]
    )
  );

create policy ferramentaria_apagar_ficheiros
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('fotos', 'anexos') and public.e_gestor());
