-- =====================================================================
-- Kullanıcı platform ban sistemi
-- =====================================================================

-- profiles tablosuna is_banned kolonu ekle
alter table public.profiles
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_at timestamptz,
  add column if not exists banned_reason text;

-- Admin: kullanıcıyı platformdan banla
create or replace function public.admin_ban_user(p_user_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Yalnızca admin çağırabilir
  if not public.is_admin() then
    raise exception 'Yetkisiz erişim.';
  end if;
  -- Kendini banlayamazsin
  if p_user_id = auth.uid() then
    raise exception 'Kendinizi banlayamazsınız.';
  end if;
  -- Hedef admin mi kontrol et
  if exists (select 1 from public.profiles where id = p_user_id and is_admin = true) then
    raise exception 'Yönetici hesapları banlanamaz.';
  end if;

  update public.profiles
  set is_banned = true,
      banned_at = now(),
      banned_reason = p_reason
  where id = p_user_id;
end;
$$;

-- Admin: kullanıcının banını kaldır
create or replace function public.admin_unban_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Yetkisiz erişim.';
  end if;

  update public.profiles
  set is_banned = false,
      banned_at = null,
      banned_reason = null
  where id = p_user_id;
end;
$$;

-- Grant
revoke all on function public.admin_ban_user(uuid, text) from public, anon;
grant execute on function public.admin_ban_user(uuid, text) to authenticated;

revoke all on function public.admin_unban_user(uuid) from public, anon;
grant execute on function public.admin_unban_user(uuid) to authenticated;
