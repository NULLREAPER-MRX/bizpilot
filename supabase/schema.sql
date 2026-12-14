-- BizPilot initial multi-tenant schema.
-- Run in Supabase SQL Editor on a fresh project.
create extension if not exists pgcrypto;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Salon',
  phone text,
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  unique (id,business_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  price numeric(12,2) not null check(price >= 0),
  duration_minutes integer not null default 30 check(duration_minutes > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id,business_id)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  service_id uuid not null,
  appointment_at timestamptz not null,
  status text not null default 'booked'
    check(status in ('booked','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  foreign key(customer_id,business_id) references public.customers(id,business_id),
  foreign key(service_id,business_id) references public.services(id,business_id)
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid,
  total numeric(12,2) not null check(total >= 0),
  payment_method text not null check(payment_method in ('cash','mpesa','card','other')),
  sold_at timestamptz not null default now(),
  foreign key(customer_id,business_id) references public.customers(id,business_id)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid not null,
  service_id uuid not null,
  quantity integer not null default 1 check(quantity > 0),
  unit_price numeric(12,2) not null check(unit_price >= 0),
  foreign key(sale_id,business_id) references public.sales(id,business_id) on delete cascade,
  foreign key(service_id,business_id) references public.services(id,business_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  description text not null,
  amount numeric(12,2) not null check(amount > 0),
  expense_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  plan text not null default 'trial' check(plan in ('trial','starter','business','premium')),
  status text not null default 'trialing' check(status in ('trialing','active','past_due','cancelled')),
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '60 days'),
  current_period_end timestamptz not null default (now() + interval '60 days'),
  provider_reference text,
  created_at timestamptz not null default now()
);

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

create trigger businesses_start_trial
after insert on public.businesses
for each row execute function public.start_business_trial();

create or replace function public.owns_business(bid uuid)
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.businesses b
    where b.id = bid and b.owner_id = (select auth.uid())
  );
$$;

revoke all on function public.owns_business(uuid) from public;
grant execute on function public.owns_business(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.customers enable row level security;
alter table public.services enable row level security;
alter table public.appointments enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.subscriptions enable row level security;

create policy "Owner reads own businesses" on public.businesses
for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owner creates own businesses" on public.businesses
for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owner updates own businesses" on public.businesses
for update to authenticated using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy "Owner deletes own businesses" on public.businesses
for delete to authenticated using (owner_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['customers','services','appointments','sales','sale_items','expenses']
  loop
    execute format(
      'create policy "Business owner manages own rows" on public.%I
       for all to authenticated
       using (public.owns_business(business_id))
       with check (public.owns_business(business_id))', t
    );
  end loop;
end $$;

create policy "Business owner reads own subscription" on public.subscriptions
for select to authenticated using (public.owns_business(business_id));

create index customers_business_idx on public.customers(business_id);
create index services_business_idx on public.services(business_id);
create index appointments_business_date_idx on public.appointments(business_id,appointment_at);
create index sales_business_date_idx on public.sales(business_id,sold_at);
create index expenses_business_date_idx on public.expenses(business_id,expense_date);

-- Grant normal app access; RLS still determines which rows are visible.
grant usage on schema public to authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
