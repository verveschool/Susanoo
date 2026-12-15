-- Review only. Apply first to an isolated project with the workspace schema.
begin;
create schema susanoo_private;
revoke all on schema susanoo_private from public, anon, authenticated;
create table susanoo_private.members (
 candidate_id uuid primary key references public.candidates(id),
 scout_id uuid not null references public.scouts(id),
 account_id uuid unique references auth.users(id),
 invite_email text not null, invited_at timestamptz not null default now(),
 accepted_at timestamptz, revoked_at timestamptz,
 check ((account_id is null) = (accepted_at is null))
);
create table susanoo_private.access (
 candidate_id uuid references susanoo_private.members(candidate_id),
 requirement_id uuid references public.requirements(id),
 scout_id uuid not null references public.scouts(id),
 state text not null check(state in ('requested','unlocked','applied')),
 requested_at timestamptz, unlocked_at timestamptz, applied_at timestamptz, note text,
 primary key(candidate_id,requirement_id)
);
create table susanoo_private.profile (
 candidate_id uuid primary key references susanoo_private.members(candidate_id),
 industry text, years numeric check(years between 0 and 90), languages text,
 goal text, achievements text, preferences text, availability text, updated_at timestamptz not null default now()
);
alter table susanoo_private.members enable row level security;
alter table susanoo_private.access enable row level security;
alter table susanoo_private.profile enable row level security;
revoke all on all tables in schema susanoo_private from public,anon,authenticated;

-- The caller supplies no user or Scout identity. Member-facing results are allowlisted.
create function public.portfolio_action(op text, person uuid default null, job uuid default null, details jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 actor uuid := auth.uid(); sid uuid; cid uuid; mail text; dest text; active boolean;
 is_scout boolean; member_row susanoo_private.members%rowtype; msg text; result jsonb;
begin
 if actor is null then raise exception 'Sign in first'; end if;
 select scout_id into sid from public.workspace_members where user_id=actor and role='scout';
 is_scout := sid is not null;
 if is_scout then
   if op='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,
       'industry',case when p.candidate_id is null then array_to_string(c.industries,', ') else p.industry end,
       'years',case when p.candidate_id is null then c.total_experience else p.years end,
       'languages',p.languages,'goal',p.goal,'achievements',p.achievements,
       'preferences',p.preferences,'availability',p.availability,
       'requests',array(
         select r.title from susanoo_private.access a
         join susanoo_private.members m on m.candidate_id=a.candidate_id
         join public.requirements r on r.id=a.requirement_id
         where a.candidate_id=c.id and a.scout_id=sid and a.state='requested'
           and m.scout_id=sid and m.revoked_at is null and m.account_id is not null
           and (select status from public.workspace_requirement_states
                where requirement_id=a.requirement_id order by version desc limit 1)='open'
         order by a.requested_at,r.id
       )) order by c.name)
       from public.candidates c left join susanoo_private.profile p on p.candidate_id=c.id where c.scout_id=sid),'[]');
   end if;
   select id,lower(btrim(email)) into cid,dest from public.candidates
    where id=person and scout_id=sid for update;
   if cid is null then raise exception 'Outside portfolio'; end if;
   if op='invite' then
    if (select count(*) from public.candidates where lower(btrim(email))=dest)>1 then
      raise exception 'Check duplicate profiles before sending an invitation';
    end if;
    if dest is null or dest !~ '^[^@ ]+@[^@ ]+$' then raise exception 'Check the email first'; end if;
    insert into susanoo_private.members as m(candidate_id,scout_id,invite_email) values(cid,sid,dest)
      on conflict(candidate_id) do update set invited_at=now(),invite_email=excluded.invite_email,revoked_at=null,scout_id=excluded.scout_id
      where m.account_id is null;
    if not found then raise exception 'Account already linked'; end if;
    return jsonb_build_object('email',dest);
   elsif op='revoke' then
    update susanoo_private.members set revoked_at=now() where candidate_id=cid and revoked_at is null;
    if not found then raise exception 'No current invitation or account'; end if;
    delete from susanoo_private.access where candidate_id=cid and state<>'applied';
    return '"revoked"';
   end if;
 else
   if exists(select 1 from public.workspace_members where user_id=actor) or person is not null then
     raise exception 'Member account required';
   end if;
   if op in ('accept','invitation') then
    select lower(btrim(email)) into mail from auth.users where id=actor and email_confirmed_at is not null;
    select c.id,c.scout_id into cid,sid from public.candidates c join susanoo_private.members m on m.candidate_id=c.id
      where m.invite_email=mail and lower(btrim(c.email))=mail and c.scout_id=m.scout_id
       and m.revoked_at is null and m.account_id is null and m.invited_at>now()-interval '7 days'
       and exists(select 1 from public.workspace_members w where w.role='scout' and w.scout_id=m.scout_id)
      for update of c,m;
    if cid is null or (select count(*) from public.candidates where lower(btrim(email))=mail)<>1 then
      if op='invitation' then return 'false'::jsonb; end if;
      raise exception 'Ask your Scout to check the invitation';
    end if;
    if op='invitation' then return 'true'::jsonb; end if;
    update susanoo_private.members set account_id=actor,accepted_at=now() where candidate_id=cid and account_id is null;
    if not found then raise exception 'Invitation unavailable'; end if;
    return '"accepted"';
   end if;
   select c.id,c.scout_id into cid,sid from public.candidates c join susanoo_private.members m on m.candidate_id=c.id
     where m.account_id=actor and m.revoked_at is null and c.scout_id=m.scout_id
      and exists(select 1 from public.workspace_members w where w.role='scout' and w.scout_id=m.scout_id) for update of c;
   if cid is null then raise exception 'Active membership required'; end if;
 end if;
 select * into member_row from susanoo_private.members where candidate_id=cid for update;
 active := coalesce(member_row.account_id is not null and member_row.revoked_at is null and member_row.scout_id=sid,false);
 if not active and not (is_scout and op='read') then raise exception 'Active membership required'; end if;
 if op='read' then
   select jsonb_build_object('name',c.name,'scout',s.name,
    'membership',case when active then 'active' when member_row.revoked_at is not null and member_row.account_id is null then 'cancelled' when member_row.revoked_at is not null then 'revoked'
      when member_row.scout_id is distinct from sid then 'not invited'
      when member_row.invited_at<=now()-interval '7 days' then 'expired' else 'invited' end,
    'profile',jsonb_build_object('industry',case when p.candidate_id is null then array_to_string(c.industries,', ') else p.industry end,
      'years',case when p.candidate_id is null then c.total_experience else p.years end,'languages',p.languages,'goal',p.goal,'achievements',p.achievements,'preferences',p.preferences,'availability',p.availability),
    'jobs',case when active then coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,
       'state',coalesce(a.state,'locked'),'note',a.note,'open',coalesce(st.status='open',false)) order by r.title)
       from public.requirements r left join lateral (select status from public.workspace_requirement_states
         where requirement_id=r.id order by version desc limit 1) st on true
       left join susanoo_private.access a on a.requirement_id=r.id and a.candidate_id=cid
       where st.status='open' or a.state='applied'),'[]') else '[]'::jsonb end)
     into result from public.candidates c join public.scouts s on s.id=c.scout_id
      left join susanoo_private.profile p on p.candidate_id=c.id where c.id=cid;
   return result;
 elsif not is_scout and op='profile' then
   if jsonb_typeof(details) is distinct from 'object' or details - array['industry','years','languages','goal','achievements','preferences','availability'] <> '{}'::jsonb
     or not(details ?& array['industry','years','languages','goal']) or exists(select from jsonb_each_text(details) f where length(f.value)>200) or length(details::text)>3500 then raise exception 'Invalid profile'; end if;
   insert into susanoo_private.profile(candidate_id,industry,years,languages,goal,achievements,preferences,availability)
    values(cid,btrim(details->>'industry'),nullif(details->>'years','')::numeric,btrim(details->>'languages'),btrim(details->>'goal'),btrim(details->>'achievements'),btrim(details->>'preferences'),btrim(details->>'availability'))
    on conflict(candidate_id) do update set industry=excluded.industry,years=excluded.years,languages=excluded.languages,goal=excluded.goal,achievements=excluded.achievements,preferences=excluded.preferences,availability=excluded.availability,updated_at=now();
   return '"saved"';
 end if;
 if (select status from public.workspace_requirement_states where requirement_id=job order by version desc limit 1 for share)
    is distinct from 'open' then raise exception 'Role unavailable'; end if;
 if op='request' and not is_scout then
   insert into susanoo_private.access(candidate_id,requirement_id,scout_id,state,requested_at) values(cid,job,sid,'requested',now()) on conflict do nothing;
 elsif op='unlock' and is_scout then
   msg:=btrim(details->>'note');
   if coalesce(length(msg),0) not between 1 and 300 then raise exception 'Explain why this role fits'; end if;
   insert into susanoo_private.access as a(candidate_id,requirement_id,scout_id,state,unlocked_at,note)
    values(cid,job,sid,'unlocked',now(),msg) on conflict(candidate_id,requirement_id)
    do update set state='unlocked',unlocked_at=now(),note=msg where a.state='requested' and a.scout_id=sid;
 elsif op='apply' and not is_scout then
   update susanoo_private.access set state='applied',applied_at=now() where candidate_id=cid and requirement_id=job and scout_id=sid and state='unlocked';
 else raise exception 'Action unavailable'; end if;
 if not found then raise exception 'Action unavailable'; end if;
 return '"done"';
end $$;
revoke all on function public.portfolio_action(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.portfolio_action(text,uuid,uuid,jsonb) to authenticated;
commit;
