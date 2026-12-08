-- =====================================================================
-- Muhabbet — Supabase (PostgreSQL) şeması
--
-- Kurulum: Supabase panelinde  SQL Editor → New query → bu dosyanın
-- tamamını yapıştır → Run. Birden fazla kez çalıştırmak güvenlidir.
--
-- Güvenlik modeli:
--   * Parolalar Supabase Auth tarafından (bcrypt ile) saklanır; bu tabloda YOK.
--   * public.profiles satırını yalnızca aşağıdaki tetikleyici oluşturur.
--     Tarayıcıdan INSERT / UPDATE / DELETE yetkisi kimseye verilmez; bu yüzden
--     hiç kimse kendini "admin" yapamaz.
--   * "admin" olmak yalnızca SQL Editor'den (service role) verilebilir.
--   * Normal kullanıcı yalnızca kendi satırını, admin ise tüm satırları okur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Kullanıcı adı kuralları (hem tetikleyici hem de istemci kontrolü için)
-- ---------------------------------------------------------------------
create or replace function public.username_ok(p text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p ~ '^[a-z0-9_]{3,24}$'
     and p <> all (array['admin','administrator','root','system','moderator','mod','support','muhabbet','yonetici','yonetim'])
$$;

-- ---------------------------------------------------------------------
-- Profil tablosu
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$')
);

alter table public.profiles enable row level security;

-- Varsayılan geniş yetkileri kaldır, yalnızca okumaya izin ver (RLS ile süzülür).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- Yardımcı fonksiyonlar
-- ---------------------------------------------------------------------

-- Çağıran kullanıcı admin mi? (RLS'e takılmamak için security definer)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Kayıt formu için: kullanıcı adı boş mu? (yalnızca true/false döner)
create or replace function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.username_ok(lower(trim(p_username)))
     and not exists (select 1 from public.profiles where username = lower(trim(p_username)))
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Yeni kayıt → profil satırı (is_admin HER ZAMAN false başlar)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw      text := nullif(lower(trim(coalesce(new.raw_user_meta_data ->> 'username', ''))), '');
  v_username text;
begin
  if v_raw is null then
    -- Panelden elle eklenen kullanıcılar için yedek ad.
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  elsif public.username_ok(v_raw) then
    v_username := v_raw;
  else
    raise exception 'Geçersiz kullanıcı adı' using errcode = '22023';
  end if;

  insert into public.profiles (id, username, is_admin)
  values (new.id, v_username, false);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Satır düzeyi güvenlik (RLS) politikaları
-- ---------------------------------------------------------------------
drop policy if exists "profiles: kendi satirini oku" on public.profiles;
create policy "profiles: kendi satirini oku"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "profiles: admin hepsini okur" on public.profiles;
create policy "profiles: admin hepsini okur"
  on public.profiles for select to authenticated
  using (public.is_admin());

-- INSERT / UPDATE / DELETE politikası bilerek YOK: tarayıcıdan değiştirilemez.

-- =====================================================================
-- İLK YÖNETİCİYİ ATAMAK İÇİN (önce siteden normal şekilde kayıt ol, sonra):
--
--   update public.profiles
--      set is_admin = true
--    where id = (select id from auth.users where email = 'senin@epostan.com');
--
-- Yönetici yetkisini almak için is_admin = false yapman yeterli.
-- =====================================================================


-- =====================================================================
-- SOHBET (odalar, mesajlar, banlar, sesli arama sinyalleri)
--
-- Tüm veri artık Supabase'te durur; böylece farklı cihazlardaki arkadaşların aynı odaya girer.
-- Güvenlik modeli:
--   * Tablolarda RLS açık ve HİÇBİR politika yok: tarayıcı tablolara doğrudan erişemez.
--   * Her işlem aşağıdaki security definer fonksiyonlardan geçer; kullanıcı kimliği
--     istemciden değil, oturumdan (auth.uid()) alınır. Başkası adına işlem yapılamaz.
--   * Sohbet kullanıcıları = kayıtlı hesaplar. Ban hesaba bağlıdır.
-- Birden fazla kez çalıştırmak güvenlidir.
-- =====================================================================

create table if not exists public.chat_rooms (
  id          bigint generated always as identity primary key,
  code        text not null unique,
  name        text not null,
  emoji       text not null,
  admin_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.chat_room_codes (
  old_code    text primary key,
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  changed_at  timestamptz not null default now()
);

create table if not exists public.chat_members (
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  color       text not null,
  last_seen   timestamptz not null default now(),
  typing_at   timestamptz,
  primary key (room_id, user_id)
);

create table if not exists public.chat_messages (
  id          bigint generated always as identity primary key,
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  author      text not null,
  color       text not null,
  body        text not null default '',
  image       text,
  reply_to    bigint,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index if not exists chat_messages_room_idx on public.chat_messages (room_id, id);

create table if not exists public.chat_bans (
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  banned_at   timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.chat_avatars (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  rev         text not null,
  data        text not null
);

create table if not exists public.chat_call_members (
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  sharing     boolean not null default false,
  joined_at   timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.chat_call_signals (
  id          bigint generated always as identity primary key,
  room_id     bigint not null references public.chat_rooms (id) on delete cascade,
  from_id     uuid not null,
  to_id       uuid not null,
  kind        text not null,
  payload     text not null,
  created_at  timestamptz not null default now()
);
create index if not exists chat_call_signals_to_idx on public.chat_call_signals (room_id, to_id, id);

alter table public.chat_rooms        enable row level security;
alter table public.chat_room_codes   enable row level security;
alter table public.chat_members      enable row level security;
alter table public.chat_messages     enable row level security;
alter table public.chat_bans         enable row level security;
alter table public.chat_avatars      enable row level security;
alter table public.chat_call_members enable row level security;
alter table public.chat_call_signals enable row level security;

revoke all on public.chat_rooms, public.chat_room_codes, public.chat_members, public.chat_messages,
  public.chat_bans, public.chat_avatars, public.chat_call_members, public.chat_call_signals
  from anon, authenticated;

-- ---------------------------------------------------------------------
-- İç yardımcılar (tarayıcıdan çağrılamaz)
-- ---------------------------------------------------------------------
create or replace function public._chat_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789';
  c text;
  i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from chat_rooms r where r.code = c)
          and not exists (select 1 from chat_room_codes h where h.old_code = c);
  end loop;
  return c;
end $$;

create or replace function public._chat_room_json(r public.chat_rooms)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('code', r.code, 'name', r.name, 'emoji', r.emoji, 'createdAt', r.created_at)
$$;

create or replace function public._chat_msg_json(m public.chat_messages)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', m.id,
    'clientId', m.user_id,
    'author', m.author,
    'color', m.color,
    'body', case when m.deleted_at is null then m.body else '' end,
    'hasImage', (m.deleted_at is null and m.image is not null),
    'createdAt', m.created_at,
    'deleted', (m.deleted_at is not null),
    'replyToId', m.reply_to,
    'replyTo', (
      select jsonb_build_object(
        'id', t.id,
        'author', t.author,
        'body', case when t.deleted_at is null then left(regexp_replace(t.body, '\s+', ' ', 'g'), 140) else '' end,
        'deleted', (t.deleted_at is not null),
        'image', (t.deleted_at is null and t.image is not null))
      from chat_messages t where t.id = m.reply_to and t.room_id = m.room_id)
  )
$$;

-- Odayı bulur, çağıranın üye olduğunu ve banlı olmadığını doğrular.
create or replace function public._chat_member_room(p_code text)
returns public.chat_rooms language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms;
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from chat_rooms where code = lower(btrim(p_code));
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = v_uid) then
    raise exception 'Bu odadan banlandın.';
  end if;
  if not exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = v_uid) then
    raise exception 'Önce odaya katılmalısın.';
  end if;
  return r;
end $$;

revoke all on function public._chat_code() from public, anon, authenticated;
revoke all on function public._chat_room_json(public.chat_rooms) from public, anon, authenticated;
revoke all on function public._chat_msg_json(public.chat_messages) from public, anon, authenticated;
revoke all on function public._chat_member_room(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Odalar
-- ---------------------------------------------------------------------
create or replace function public.create_room(p_name text, p_emoji text, p_user_name text, p_color text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  r chat_rooms;
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  if length(v_name) not between 1 and 40 then raise exception 'Oda adı 1-40 karakter olmalı.'; end if;
  if (select count(*) from chat_rooms x where x.admin_id = v_uid and x.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Kısa sürede çok fazla oda kurdun, daha sonra tekrar dene.';
  end if;

  insert into chat_rooms (code, name, emoji, admin_id)
  values (_chat_code(), v_name, left(btrim(coalesce(nullif(p_emoji, ''), '💬')), 8), v_uid)
  returning * into r;

  insert into chat_members (room_id, user_id, name, color, last_seen)
  values (r.id, v_uid,
          left(btrim(coalesce(nullif(p_user_name, ''), 'Misafir')), 24),
          case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#e8572a' end,
          now());
  return _chat_room_json(r);
end $$;

create or replace function public.get_room(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chat_rooms;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from chat_rooms where code = lower(btrim(p_code));
  if not found then return null; end if;
  return _chat_room_json(r);
end $$;

-- Yoklama: odaya katılır (yoksa üye olur), canlılık sinyali gönderir, yeni her şeyi döndürür.
create or replace function public.poll_room(p_code text, p_after bigint, p_from bigint, p_name text, p_color text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(p_code));
  v_name text := left(btrim(coalesce(p_name, '')), 24);
  v_color text := case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#e8572a' end;
  r chat_rooms;
  v_banned boolean;
  v_empty jsonb := jsonb_build_object(
    'messages', '[]'::jsonb, 'deletedIds', '[]'::jsonb, 'online', '[]'::jsonb, 'avatars', '{}'::jsonb,
    'typing', '[]'::jsonb, 'isAdmin', false, 'adminClientId', '', 'banned', false, 'autoBanned', false,
    'movedTo', null, 'callMembers', '[]'::jsonb, 'bans', '[]'::jsonb);
  v_msgs jsonb;
  v_deleted jsonb;
  v_online jsonb;
  v_avatars jsonb;
  v_typing jsonb;
  v_calls jsonb;
  v_bans jsonb;
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;

  select * into r from chat_rooms where code = v_code;
  if not found then
    -- Oda kodu değiştirilmiş olabilir: yalnızca eski üyeler yeni koda yönlendirilir.
    select x.* into r from chat_room_codes h join chat_rooms x on x.id = h.room_id where h.old_code = v_code;
    if found and exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = v_uid) then
      if exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = v_uid) then
        return v_empty || jsonb_build_object('banned', true);
      end if;
      return v_empty || jsonb_build_object('movedTo', r.code);
    end if;
    raise exception 'Oda bulunamadı.';
  end if;

  v_banned := exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = v_uid);
  if v_banned then return v_empty || jsonb_build_object('banned', true); end if;

  insert into chat_members (room_id, user_id, name, color, last_seen)
  values (r.id, v_uid, coalesce(nullif(v_name, ''), 'Misafir'), v_color, now())
  on conflict (room_id, user_id) do update
    set name = coalesce(nullif(v_name, ''), chat_members.name), color = v_color, last_seen = now();

  if p_after = 0 then
    select coalesce(jsonb_agg(_chat_msg_json(m) order by m.id), '[]'::jsonb) into v_msgs
      from chat_messages m
     where m.id in (select x.id from chat_messages x where x.room_id = r.id order by x.id desc limit 100);
  else
    select coalesce(jsonb_agg(_chat_msg_json(m) order by m.id), '[]'::jsonb) into v_msgs
      from chat_messages m
     where m.id in (select x.id from chat_messages x where x.room_id = r.id and x.id > p_after order by x.id limit 200);
  end if;

  if p_from > 0 then
    select coalesce(jsonb_agg(d.id order by d.id), '[]'::jsonb) into v_deleted
      from (select x.id from chat_messages x
             where x.room_id = r.id and x.deleted_at is not null and x.id >= p_from
             order by x.id limit 500) d;
  else
    v_deleted := '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'clientId', m.user_id, 'name', m.name, 'color', m.color, 'isAdmin', (m.user_id = r.admin_id))
           order by m.name), '[]'::jsonb) into v_online
    from chat_members m
   where m.room_id = r.id and m.last_seen > now() - interval '20 seconds'
     and not exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = m.user_id);

  select coalesce(jsonb_object_agg(m.user_id::text, a.rev), '{}'::jsonb) into v_avatars
    from chat_members m join chat_avatars a on a.user_id = m.user_id
   where m.room_id = r.id
     and not exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = m.user_id);

  select coalesce(jsonb_agg(m.name order by m.name), '[]'::jsonb) into v_typing
    from chat_members m
   where m.room_id = r.id and m.user_id <> v_uid
     and m.last_seen > now() - interval '20 seconds' and m.typing_at > now() - interval '5 seconds'
     and not exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = m.user_id);

  select coalesce(jsonb_agg(c.user_id), '[]'::jsonb) into v_calls
    from chat_call_members c
   where c.room_id = r.id and c.last_seen > now() - interval '12 seconds'
     and not exists (select 1 from chat_bans b where b.room_id = r.id and b.user_id = c.user_id);

  if r.admin_id = v_uid then
    select coalesce(jsonb_agg(jsonb_build_object('clientId', b.user_id, 'name', b.name, 'bannedAt', b.banned_at)
                              order by b.banned_at desc), '[]'::jsonb) into v_bans
      from chat_bans b where b.room_id = r.id;
  else
    v_bans := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'messages', v_msgs, 'deletedIds', v_deleted, 'online', v_online, 'avatars', v_avatars,
    'typing', v_typing, 'isAdmin', (r.admin_id = v_uid), 'adminClientId', coalesce(r.admin_id::text, ''),
    'banned', false, 'autoBanned', false, 'movedTo', null, 'callMembers', v_calls, 'bans', v_bans);
end $$;

create or replace function public.send_message(p_code text, p_body text, p_image text, p_reply_to bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
  v_body text := btrim(coalesce(p_body, ''));
  v_image text := nullif(p_image, '');
  v_reply bigint;
  v_last timestamptz;
  v_author text;
  v_color text;
  m chat_messages;
begin
  if length(v_body) > 2000 then raise exception 'Mesaj çok uzun (en fazla 2000 karakter).'; end if;
  if v_body = '' and v_image is null then raise exception 'Boş mesaj gönderilemez.'; end if;
  if v_image is not null and (v_image !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(v_image) > 700000) then
    raise exception 'Bu fotoğraf kabul edilmedi. JPG, PNG veya WebP dene.';
  end if;

  select max(x.created_at) into v_last from chat_messages x where x.room_id = r.id and x.user_id = v_uid;
  if v_last is not null and v_last > now() - interval '1800 milliseconds' then
    raise exception 'Mesajlar arasında en az 2 saniye beklemelisin.';
  end if;
  if (select count(*) from chat_messages x where x.room_id = r.id and x.user_id = v_uid
        and x.created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'Çok hızlı yazıyorsun, birkaç saniye bekle.';
  end if;
  if v_image is not null and (select count(*) from chat_messages x where x.room_id = r.id and x.user_id = v_uid
        and x.image is not null and x.created_at > now() - interval '1 minute') >= 4 then
    raise exception 'Çok fazla fotoğraf gönderdin, bir dakika bekle.';
  end if;
  if v_body <> '' and exists (select 1 from chat_messages x where x.room_id = r.id and x.user_id = v_uid
        and x.created_at > now() - interval '30 seconds' and x.body <> ''
        and lower(regexp_replace(btrim(x.body), '\s+', ' ', 'g')) = lower(regexp_replace(v_body, '\s+', ' ', 'g'))) then
    raise exception 'Aynı mesajı kısa sürede tekrar gönderemezsin.';
  end if;

  if p_reply_to is not null then
    select x.id into v_reply from chat_messages x where x.id = p_reply_to and x.room_id = r.id;
  end if;

  select cm.name, cm.color into v_author, v_color from chat_members cm where cm.room_id = r.id and cm.user_id = v_uid;

  insert into chat_messages (room_id, user_id, author, color, body, image, reply_to)
  values (r.id, v_uid, v_author, v_color, v_body, v_image, v_reply)
  returning * into m;

  update chat_members cm set typing_at = null, last_seen = now() where cm.room_id = r.id and cm.user_id = v_uid;
  return _chat_msg_json(m);
end $$;

create or replace function public.delete_message(p_code text, p_message_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
  m chat_messages;
begin
  select * into m from chat_messages x where x.id = p_message_id and x.room_id = r.id;
  if not found then raise exception 'Mesaj bulunamadı.'; end if;
  if m.user_id <> v_uid and r.admin_id is distinct from v_uid then
    raise exception 'Bu mesajı silme yetkin yok.';
  end if;
  update chat_messages x set deleted_at = coalesce(x.deleted_at, now()), body = '', image = null where x.id = m.id;
  return jsonb_build_object('ok', true, 'messageId', m.id);
end $$;

create or replace function public.ban_member(p_code text, p_target uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
  v_name text;
  v_deleted int;
begin
  if r.admin_id is distinct from v_uid then raise exception 'Bu işlem için yetkin yok.'; end if;
  if p_target = r.admin_id then raise exception 'Oda yöneticisi banlanamaz.'; end if;
  select coalesce(
           (select cm.name from chat_members cm where cm.room_id = r.id and cm.user_id = p_target),
           (select x.author from chat_messages x where x.room_id = r.id and x.user_id = p_target order by x.id desc limit 1))
    into v_name;
  if v_name is null then raise exception 'Kullanıcı bulunamadı.'; end if;

  insert into chat_bans (room_id, user_id, name) values (r.id, p_target, v_name)
  on conflict (room_id, user_id) do nothing;

  update chat_messages x set deleted_at = now(), body = '', image = null
   where x.room_id = r.id and x.user_id = p_target and x.deleted_at is null;
  get diagnostics v_deleted = row_count;

  delete from chat_call_members c where c.room_id = r.id and c.user_id = p_target;
  delete from chat_call_signals s where s.room_id = r.id and (s.from_id = p_target or s.to_id = p_target);
  return jsonb_build_object('ok', true, 'name', v_name, 'deleted', v_deleted);
end $$;

create or replace function public.unban_member(p_code text, p_target uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chat_rooms := _chat_member_room(p_code);
begin
  if r.admin_id is distinct from auth.uid() then raise exception 'Bu işlem için yetkin yok.'; end if;
  delete from chat_bans b where b.room_id = r.id and b.user_id = p_target;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.set_typing(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chat_rooms;
begin
  select * into r from chat_rooms where code = lower(btrim(p_code));
  if not found or auth.uid() is null then return jsonb_build_object('ok', false); end if;
  update chat_members m set typing_at = now() where m.room_id = r.id and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- Profil fotoğrafı hesaba bağlıdır (her odada aynı). p_data null ise kaldırılır.
create or replace function public.set_avatar(p_rev text, p_data text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_data is null or coalesce(p_rev, '') = '' then
    delete from chat_avatars where user_id = v_uid;
    return jsonb_build_object('ok', true);
  end if;
  if p_data !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(p_data) > 80000 then
    raise exception 'Bu fotoğraf kabul edilmedi. JPG, PNG veya WebP dene.';
  end if;
  insert into chat_avatars (user_id, rev, data) values (v_uid, left(p_rev, 40), p_data)
  on conflict (user_id) do update set rev = excluded.rev, data = excluded.data;
  return jsonb_build_object('ok', true);
end $$;

-- Odadaki kişilerin profil fotoğrafları: { "<kullanıcı>": { "rev": "...", "data": "data:..." } }
create or replace function public.get_avatars(p_code text, p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r chat_rooms := _chat_member_room(p_code);
  v jsonb;
begin
  select coalesce(jsonb_object_agg(a.user_id::text, jsonb_build_object('rev', a.rev, 'data', a.data)), '{}'::jsonb)
    into v
    from chat_avatars a
   where a.user_id = any (p_ids)
     and exists (select 1 from chat_members m where m.room_id = r.id and m.user_id = a.user_id);
  return v;
end $$;

create or replace function public.get_image(p_code text, p_message_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare
  r chat_rooms := _chat_member_room(p_code);
  v text;
begin
  select x.image into v from chat_messages x
   where x.id = p_message_id and x.room_id = r.id and x.deleted_at is null;
  return v;
end $$;

create or replace function public.change_room_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r chat_rooms := _chat_member_room(p_code);
  v_new text;
begin
  if r.admin_id is distinct from auth.uid() then raise exception 'Bu işlem için yetkin yok.'; end if;
  if (select count(*) from chat_room_codes h where h.room_id = r.id and h.changed_at > now() - interval '1 hour') >= 5 then
    raise exception 'Oda kodunu çok sık değiştirdin, daha sonra tekrar dene.';
  end if;
  v_new := _chat_code();
  insert into chat_room_codes (old_code, room_id) values (r.code, r.id);
  update chat_rooms x set code = v_new where x.id = r.id;
  return jsonb_build_object('code', v_new);
end $$;

-- ---------------------------------------------------------------------
-- Sesli arama sinyalleşmesi (medya doğrudan tarayıcılar arasında akar)
-- ---------------------------------------------------------------------
create or replace function public.join_call(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
  v_active int;
begin
  delete from chat_call_members c where c.room_id = r.id and c.last_seen < now() - interval '30 seconds';
  select count(*) into v_active from chat_call_members c
   where c.room_id = r.id and c.last_seen > now() - interval '12 seconds' and c.user_id <> v_uid;
  if v_active >= 6 then raise exception 'Arama dolu, en fazla 6 kişi katılabilir.'; end if;

  delete from chat_call_signals s where s.room_id = r.id and (s.from_id = v_uid or s.to_id = v_uid);
  insert into chat_call_members (room_id, user_id, sharing, joined_at, last_seen)
  values (r.id, v_uid, false, now(), now())
  on conflict (room_id, user_id) do update set sharing = false, joined_at = now(), last_seen = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.leave_call(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chat_rooms;
begin
  select * into r from chat_rooms where code = lower(btrim(p_code));
  if not found or auth.uid() is null then return jsonb_build_object('ok', false); end if;
  delete from chat_call_members c where c.room_id = r.id and c.user_id = auth.uid();
  delete from chat_call_signals s where s.room_id = r.id and (s.from_id = auth.uid() or s.to_id = auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.poll_call(p_code text, p_after bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
  v_members jsonb;
  v_signals jsonb;
begin
  delete from chat_call_members c where c.room_id = r.id and c.last_seen < now() - interval '30 seconds';
  if not exists (select 1 from chat_call_members c where c.room_id = r.id and c.user_id = v_uid) then
    return jsonb_build_object('inCall', false, 'members', '[]'::jsonb, 'signals', '[]'::jsonb);
  end if;
  update chat_call_members c set last_seen = now() where c.room_id = r.id and c.user_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'clientId', c.user_id, 'name', m.name, 'color', m.color, 'sharing', c.sharing,
           'joinedAt', (extract(epoch from c.joined_at) * 1000)::bigint) order by c.joined_at), '[]'::jsonb)
    into v_members
    from chat_call_members c join chat_members m on m.room_id = c.room_id and m.user_id = c.user_id
   where c.room_id = r.id and c.last_seen > now() - interval '12 seconds';

  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'from', d.from_id, 'kind', d.kind, 'payload', d.payload)
                            order by d.id), '[]'::jsonb)
    into v_signals
    from (select s.* from chat_call_signals s
           where s.room_id = r.id and s.to_id = v_uid and s.id > p_after
           order by s.id limit 200) d;

  if random() < 0.05 then
    delete from chat_call_signals s where s.room_id = r.id and s.created_at < now() - interval '120 seconds';
  end if;
  return jsonb_build_object('inCall', true, 'members', v_members, 'signals', v_signals);
end $$;

create or replace function public.send_signal(p_code text, p_to uuid, p_kind text, p_payload text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r chat_rooms := _chat_member_room(p_code);
begin
  if p_kind not in ('offer', 'answer', 'candidate') then raise exception 'Geçersiz sinyal.'; end if;
  if length(coalesce(p_payload, '')) not between 2 and 30000 then raise exception 'Geçersiz sinyal.'; end if;
  if (select count(*) from chat_call_signals s where s.room_id = r.id and s.from_id = v_uid
        and s.created_at > now() - interval '1 minute') >= 600 then
    raise exception 'Arama için çok fazla veri gönderiyorsun, biraz bekle.';
  end if;
  if not exists (select 1 from chat_call_members c where c.room_id = r.id and c.user_id = v_uid
                   and c.last_seen > now() - interval '12 seconds') then
    raise exception 'Aramada değilsin.';
  end if;
  if not exists (select 1 from chat_call_members c where c.room_id = r.id and c.user_id = p_to
                   and c.last_seen > now() - interval '12 seconds') then
    return jsonb_build_object('ok', false);
  end if;
  insert into chat_call_signals (room_id, from_id, to_id, kind, payload) values (r.id, v_uid, p_to, p_kind, p_payload);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.set_sharing(p_code text, p_sharing boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chat_rooms := _chat_member_room(p_code);
begin
  update chat_call_members c set sharing = coalesce(p_sharing, false) where c.room_id = r.id and c.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Yönetici paneli (yalnızca profiles.is_admin = true)
-- ---------------------------------------------------------------------
create or replace function public.admin_list_rooms()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz erişim.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', r.id, 'code', r.code, 'name', r.name, 'emoji', r.emoji,
            'adminClientId', coalesce(r.admin_id::text, ''), 'createdAt', r.created_at) order by r.created_at), '[]'::jsonb)
          from chat_rooms r);
end $$;

create or replace function public.admin_delete_room(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz erişim.'; end if;
  delete from chat_rooms where code = lower(btrim(p_code));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_set_room_active(p_code text, p_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz erişim.'; end if;
  if not coalesce(p_active, true) then
    update chat_rooms set admin_id = null where code = lower(btrim(p_code));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Yalnızca giriş yapmış hesaplar çağırabilir (anon çağıramaz).
do $$
declare f text;
begin
  foreach f in array array[
    'create_room(text,text,text,text)', 'get_room(text)', 'poll_room(text,bigint,bigint,text,text)',
    'send_message(text,text,text,bigint)', 'delete_message(text,bigint)', 'ban_member(text,uuid)',
    'unban_member(text,uuid)', 'set_typing(text)', 'set_avatar(text,text)', 'get_avatars(text,uuid[])',
    'get_image(text,bigint)', 'change_room_code(text)', 'join_call(text)', 'leave_call(text)',
    'poll_call(text,bigint)', 'send_signal(text,uuid,text,text)', 'set_sharing(text,boolean)',
    'admin_list_rooms()', 'admin_delete_room(text)', 'admin_set_room_active(text,boolean)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
