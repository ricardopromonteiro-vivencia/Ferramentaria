-- =====================================================================
-- Criar o primeiro administrador (executar uma única vez)
--
-- 1. Crie a conta no Supabase: Authentication > Users > Add user > Create new user,
--    com o email e uma palavra-passe, e com 'Auto Confirm User' ligado.
--    A aplicação não tem registo público: as restantes contas são criadas por um administrador.
-- 2. Substitua o email abaixo e execute no SQL Editor do Supabase.
-- 3. Os administradores seguintes são promovidos na própria aplicação.
-- =====================================================================

update public.perfis
set papel = 'administrador', ativo = true
where email = lower('substituir.pelo.email@empresa.pt')
returning id, nome, email, papel;

-- Se não aparecer nenhuma linha, o email não tem conta.
-- Confirme com: select id, nome, email, papel from public.perfis order by criado_em;
