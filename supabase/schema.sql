-- ============================================================
-- SCHEMA DE BASE DE DATOS - Finanzas & Tiempo
-- Ejecuta este archivo COMPLETO en el SQL Editor de Supabase
-- ============================================================

-- Extensión para UUIDs
create extension if not exists "uuid-ossp";

-- ============================================================
-- TABLA: profiles (perfil del usuario)
-- ============================================================
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  currency text default 'COP',
  monthly_salary numeric default 0,
  timezone text default 'America/Bogota',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============================================================
-- TABLA: categories (categorías personalizables de gastos/ingresos)
-- ============================================================
create table if not exists public.categories (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  icon text default '💰',
  color text default '#7c5cff',
  monthly_budget numeric default 0,
  created_at timestamptz default now()
);

-- ============================================================
-- TABLA: transactions (gastos e ingresos)
-- ============================================================
create table if not exists public.transactions (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  category_id uuid references public.categories on delete set null,
  type text not null check (type in ('expense', 'income')),
  amount numeric not null,
  description text,
  notes text,
  date timestamptz default now(),
  is_recurring boolean default false,
  recurring_frequency text check (recurring_frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  source text default 'manual', -- 'manual' o 'chat'
  created_at timestamptz default now()
);

create index if not exists idx_transactions_user_date on public.transactions(user_id, date desc);
create index if not exists idx_transactions_category on public.transactions(category_id);

-- ============================================================
-- TABLA: goals (metas financieras)
-- ============================================================
create table if not exists public.goals (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  description text,
  target_amount numeric not null,
  current_amount numeric default 0,
  deadline date,
  icon text default '🎯',
  color text default '#3ecf8e',
  is_completed boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============================================================
-- TABLA: tasks (tareas y pendientes)
-- ============================================================
create table if not exists public.tasks (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  description text,
  due_date timestamptz,
  priority text default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text default 'pending' check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  estimated_minutes integer,
  actual_minutes integer,
  tags text[] default '{}',
  source text default 'manual',
  completed_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists idx_tasks_user_status on public.tasks(user_id, status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);

-- ============================================================
-- TABLA: events (eventos del calendario / time-blocking)
-- ============================================================
create table if not exists public.events (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  description text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  location text,
  type text default 'event' check (type in ('event', 'meeting', 'work_block', 'personal', 'reminder')),
  color text default '#7c5cff',
  is_all_day boolean default false,
  source text default 'manual',
  created_at timestamptz default now()
);

create index if not exists idx_events_user_time on public.events(user_id, start_time);

-- ============================================================
-- TABLA: chat_messages (historial de conversaciones con la IA)
-- ============================================================
create table if not exists public.chat_messages (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users on delete cascade not null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  metadata jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_chat_messages_user on public.chat_messages(user_id, created_at desc);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) - cada usuario ve solo lo suyo
-- ============================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.tasks enable row level security;
alter table public.events enable row level security;
alter table public.chat_messages enable row level security;

-- Políticas: cada usuario ve y modifica solo sus propios datos
drop policy if exists "Users can manage own profile" on public.profiles;
create policy "Users can manage own profile" on public.profiles
  for all using (auth.uid() = id);

drop policy if exists "Users can manage own categories" on public.categories;
create policy "Users can manage own categories" on public.categories
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own transactions" on public.transactions;
create policy "Users can manage own transactions" on public.transactions
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own goals" on public.goals;
create policy "Users can manage own goals" on public.goals
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own tasks" on public.tasks;
create policy "Users can manage own tasks" on public.tasks
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own events" on public.events;
create policy "Users can manage own events" on public.events
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own chat_messages" on public.chat_messages;
create policy "Users can manage own chat_messages" on public.chat_messages
  for all using (auth.uid() = user_id);

-- ============================================================
-- TRIGGER: crear perfil automáticamente al registrarse
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));

  -- Categorías por defecto al crear el usuario
  insert into public.categories (user_id, name, type, icon, color) values
    (new.id, 'Comida', 'expense', '🍔', '#f5a623'),
    (new.id, 'Transporte', 'expense', '🚗', '#3ecf8e'),
    (new.id, 'Hogar', 'expense', '🏠', '#7c5cff'),
    (new.id, 'Entretenimiento', 'expense', '🎬', '#ef4444'),
    (new.id, 'Salud', 'expense', '💊', '#06b6d4'),
    (new.id, 'Educación', 'expense', '📚', '#8b5cf6'),
    (new.id, 'Otros gastos', 'expense', '💸', '#6b7280'),
    (new.id, 'Salario', 'income', '💼', '#3ecf8e'),
    (new.id, 'Freelance', 'income', '💻', '#7c5cff'),
    (new.id, 'Otros ingresos', 'income', '✨', '#f5a623');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- VISTAS ÚTILES para reportes
-- ============================================================
create or replace view public.monthly_summary as
select
  user_id,
  date_trunc('month', date) as month,
  type,
  sum(amount) as total,
  count(*) as count
from public.transactions
group by user_id, date_trunc('month', date), type;

-- Permitir que los usuarios consulten su propia vista
grant select on public.monthly_summary to authenticated;
