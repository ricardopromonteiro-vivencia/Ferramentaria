-- =====================================================================
-- Anexos por link: fotografias e documentos podem ser uma ligação (http/https)
-- em vez de um ficheiro no Storage.
-- Executar no SQL Editor depois de 20261215000017_seguranca.sql
--
-- Num anexo por link, "caminho" guarda o endereço completo, sem miniatura
-- e sem tamanho. Assim, a foto principal (ferramentas.foto_path) e os
-- triggers existentes continuam a funcionar sem alterações.
-- =====================================================================

alter table public.anexos alter column tamanho_bytes drop not null;

alter table public.anexos drop constraint anexos_caminho_na_pasta;
alter table public.anexos add constraint anexos_caminho_valido check (
  -- Link externo
  (
    caminho ~* '^https?://[^[:space:]]+$'
    and char_length(caminho) <= 2000
    and caminho_miniatura is null
    and tamanho_bytes is null
  )
  -- Ficheiro no Storage, numa pasta com o id da ferramenta
  or (
    caminho like ferramenta_id::text || '/%'
    and (caminho_miniatura is null or caminho_miniatura like ferramenta_id::text || '/%')
    and tamanho_bytes is not null
  )
);

-- O mesmo endereço pode ser usado em ferramentas diferentes
alter table public.anexos drop constraint anexos_caminho_unico;
alter table public.anexos add constraint anexos_caminho_unico unique (ferramenta_id, bucket, caminho);
