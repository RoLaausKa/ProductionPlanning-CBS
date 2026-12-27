-- Storage for the workshop page. Run once in the Supabase SQL editor.
-- The page can only call the five ws_ functions; the tables are not reachable from outside.
-- Afterwards create the workshop with your own code and host password (at least 10 characters):
--   select workshop.create_session('CODE', 'host password');
-- After the workshop delete everything:
--   delete from workshop.session;

create schema if not exists workshop;
revoke all on schema workshop from public;

create table if not exists workshop.session (
  code text primary key, password_hash text not null, created timestamptz not null default now());
create table if not exists workshop.team (
  code text references workshop.session on delete cascade, id text, name text not null, desk text,
  primary key (code, id));
create unique index if not exists team_name on workshop.team (code, lower(name));
create table if not exists workshop.player (
  code text references workshop.session on delete cascade, id text, token_hash text not null, nick text not null, team text,
  primary key (code, id));
create unique index if not exists player_nick on workshop.player (code, lower(nick));
create table if not exists workshop.record (
  code text references workshop.session on delete cascade, kind text, key text, data jsonb not null,
  primary key (code, kind, key));

create or replace function workshop.hash(t text) returns text language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;

create or replace function workshop.create_session(p_code text, p_password text) returns text language plpgsql set search_path = '' as $$
begin
  if length(p_password) < 10 then raise exception 'The host password needs at least 10 characters'; end if;
  insert into workshop.session (code, password_hash) values (upper(p_code), workshop.hash(upper(p_code) || p_password))
  on conflict (code) do update set password_hash = excluded.password_hash;
  return 'Workshop ' || upper(p_code) || ' is ready';
end $$;

create or replace function workshop.me(p_code text, p_player text, p_token text) returns workshop.player language plpgsql set search_path = '' as $$
declare r workshop.player;
begin
  select * into r from workshop.player where code = p_code and id = p_player and token_hash = workshop.hash(p_token);
  if not found then raise exception 'not_signed_in'; end if;
  return r;
end $$;

create or replace function public.ws_join(p_code text, p_player text, p_token text, p_nick text) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(p_nick);
begin
  perform 1 from workshop.session where code = p_code for update;
  if not found then raise exception 'wrong_code'; end if;
  if length(n) not between 2 and 20 or length(p_player) not between 8 and 40 or length(p_token) not between 16 and 80 then raise exception 'bad_name'; end if;
  if exists (select 1 from workshop.player where code = p_code and lower(nick) = lower(n) and id <> p_player) then raise exception 'name_taken'; end if;
  if exists (select 1 from workshop.player where code = p_code and id = p_player) then
    perform workshop.me(p_code, p_player, p_token);
    update workshop.player set nick = n where code = p_code and id = p_player;
  else
    if (select count(*) from workshop.player where code = p_code) >= 60 then raise exception 'full'; end if;
    insert into workshop.player values (p_code, p_player, workshop.hash(p_token), n, null);
  end if;
  return json_build_object('ok', true);
end $$;

-- Create a group (p_name given), join one, or take over its control desk (p_desk).
create or replace function public.ws_team(p_code text, p_player text, p_token text, p_team text, p_name text, p_desk boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(p_name);
begin
  perform 1 from workshop.session where code = p_code for update;
  perform workshop.me(p_code, p_player, p_token);
  if n is not null then
    if length(n) not between 2 and 20 or length(p_team) not between 4 and 40 then raise exception 'bad_name'; end if;
    if exists (select 1 from workshop.team where code = p_code and (lower(name) = lower(n) or id = p_team)) then raise exception 'name_taken'; end if;
    if (select count(*) from workshop.team where code = p_code) >= 6 then raise exception 'full'; end if;
    insert into workshop.team values (p_code, p_team, n, p_player);
  elsif not exists (select 1 from workshop.team where code = p_code and id = p_team) then raise exception 'no_group';
  end if;
  update workshop.player set team = p_team where code = p_code and id = p_player;
  update workshop.team t set desk = p_player where t.code = p_code and t.id = p_team
    and (p_desk or not exists (select 1 from workshop.player p where p.code = p_code and p.id = t.desk and p.team = t.id));
  return json_build_object('ok', true);
end $$;

-- Students may write their own exercise scores and the factory and results of their own group.
create or replace function public.ws_put(p_code text, p_player text, p_token text, p_kind text, p_key text, p_data jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare r workshop.player := workshop.me(p_code, p_player, p_token);
begin
  if length(p_data::text) > 120000 or length(p_key) > 100 then raise exception 'too_big'; end if;
  if not coalesce((p_kind = 'score' and p_key in (r.id || ':1', r.id || ':2', r.id || ':3', r.id || ':4', r.id || ':5'))
    or (p_kind = 'factory' and p_key = r.team)
    or (p_kind = 'result' and p_key in (r.team || ':0', r.team || ':1', r.team || ':2')), false) then raise exception 'not_allowed'; end if;
  insert into workshop.record values (p_code, p_kind, p_key, p_data)
  on conflict (code, kind, key) do update set data = excluded.data;
  return json_build_object('ok', true);
end $$;

-- p_key limits the records to one key, used for the factory of one group.
create or replace function public.ws_list(p_code text, p_kinds text[], p_key text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from workshop.session where code = p_code) then raise exception 'wrong_code'; end if;
  return json_build_object('now', floor(extract(epoch from clock_timestamp()) * 1000), 'records', (
    select coalesce(json_agg(x), '[]'::json) from (
      select 'player' as kind, id as key, jsonb_build_object('nick', nick, 'team', team) as data from workshop.player where code = p_code and 'player' = any (p_kinds)
      union all select 'team', id, jsonb_build_object('name', name, 'desk', desk) from workshop.team where code = p_code and 'team' = any (p_kinds)
      union all select kind, key, data from workshop.record where code = p_code and kind = any (p_kinds) and (p_key is null or key = p_key)
    ) x));
end $$;

-- Everything the host page can do.
create or replace function public.ws_host(p_code text, p_password text, p_action text, p_key text, p_data jsonb) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from workshop.session where code = p_code and password_hash = workshop.hash(p_code || p_password)) then
    perform pg_sleep(1); raise exception 'wrong_password';
  end if;
  if p_action = 'control' then
    insert into workshop.record values (p_code, 'control', 'challenge', p_data) on conflict (code, kind, key) do update set data = excluded.data;
  elsif p_action = 'result' then
    insert into workshop.record values (p_code, 'result', p_key, p_data) on conflict (code, kind, key) do update set data = excluded.data;
  elsif p_action = 'remove_player' then
    delete from workshop.player where code = p_code and id = p_key;
    delete from workshop.record where code = p_code and kind = 'score' and split_part(key, ':', 1) = p_key;
  elsif p_action = 'remove_team' then
    update workshop.player set team = null where code = p_code and team = p_key;
    delete from workshop.team where code = p_code and id = p_key;
    delete from workshop.record where code = p_code and kind in ('factory', 'result') and split_part(key, ':', 1) = p_key;
  elsif p_action <> 'check' then raise exception 'not_allowed';
  end if;
  return json_build_object('ok', true);
end $$;

do $$
declare f text;
begin
  foreach f in array array['ws_join(text,text,text,text)', 'ws_team(text,text,text,text,text,boolean)', 'ws_put(text,text,text,text,text,jsonb)', 'ws_list(text,text[],text)', 'ws_host(text,text,text,text,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, authenticated';
    execute 'grant execute on function public.' || f || ' to anon';
  end loop;
end $$;
alter table workshop.session enable row level security;
alter table workshop.team enable row level security;
alter table workshop.player enable row level security;
alter table workshop.record enable row level security;
revoke all on all tables in schema workshop from public;
revoke all on all functions in schema workshop from public;
