-- =====================================================================
-- Criar o primeiro administrador (executar uma única vez)
--
-- 1. Registe-se na aplicação com o email que vai ser administrador
--    (e confirme o email, se a confirmação estiver ativa).
-- 2. Substitua o email abaixo e execute no SQL Editor do Supabase.
-- 3. Os administradores seguintes são promovidos na própria aplicação.
-- =====================================================================

update public.perfis
set papel = 'administrador', ativo = true
where email = lower('substituir.pelo.email@empresa.pt')
returning id, nome, email, papel;

-- Se não aparecer nenhuma linha, o email não está registado.
-- Confirme com: select id, nome, email, papel from public.perfis order by criado_em;
