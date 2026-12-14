-- Apply once to an existing BizPilot Supabase project.
alter table public.subscriptions
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz;

update public.subscriptions
set trial_started_at = coalesce(trial_started_at, created_at),
    trial_ends_at = coalesce(trial_ends_at, created_at + interval '60 days'),
    current_period_end = coalesce(current_period_end, created_at + interval '60 days')
where trial_started_at is null
   or trial_ends_at is null
   or current_period_end is null;

alter table public.subscriptions
  alter column trial_started_at set default now(),
  alter column trial_started_at set not null,
  alter column trial_ends_at set default (now() + interval '60 days'),
  alter column trial_ends_at set not null,
  alter column current_period_end set default (now() + interval '60 days');

create or replace function public.start_business_trial()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare trial_start timestamptz := now();
begin
  insert into public.subscriptions (
    business_id, plan, status, trial_started_at, trial_ends_at, current_period_end
  ) values (
    new.id, 'trial', 'trialing', trial_start,
    trial_start + interval '60 days',
    trial_start + interval '60 days'
  )
  on conflict (business_id) do nothing;
  return new;
end;
$$;

revoke all on function public.start_business_trial() from public;

drop trigger if exists businesses_start_trial on public.businesses;
create trigger businesses_start_trial
after insert on public.businesses
for each row execute function public.start_business_trial();

-- Grant a full 60-day trial to existing businesses that do not yet have a subscription.
insert into public.subscriptions (
  business_id, plan, status, trial_started_at, trial_ends_at, current_period_end
)
select b.id, 'trial', 'trialing', now(), now() + interval '60 days', now() + interval '60 days'
from public.businesses b
where not exists (
  select 1 from public.subscriptions s where s.business_id = b.id
);

drop policy if exists "Business owner manages own rows" on public.subscriptions;
drop policy if exists "Business owner reads own subscription" on public.subscriptions;
create policy "Business owner reads own subscription" on public.subscriptions
for select to authenticated using (public.owns_business(business_id));
