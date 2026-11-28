-- Library Management System: run this whole file in Supabase > SQL Editor

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  role text not null default 'member' check (role in ('member','librarian')),
  created_at timestamptz default now()
);

create table public.books (
  id bigint generated always as identity primary key,
  title text not null,
  author text not null,
  isbn text,
  category text,
  cover_url text,
  tagline text,
  popular boolean not null default false,
  total_copies int not null default 1 check (total_copies >= 0),
  available_copies int not null default 1 check (available_copies >= 0),
  created_at timestamptz default now()
);

create table public.loans (
  id bigint generated always as identity primary key,
  book_id bigint not null references public.books on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  borrowed_at timestamptz default now(),
  due_at timestamptz default (now() + interval '14 days'),
  returned_at timestamptz
);

-- Auto-create a profile on signup
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_librarian() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'librarian');
$$;

-- Borrow / return are atomic functions so members never edit stock directly
create function public.borrow_book(p_book bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from loans where book_id = p_book and user_id = auth.uid() and returned_at is null) then
    raise exception 'You already have this book';
  end if;
  update books set available_copies = available_copies - 1
    where id = p_book and available_copies > 0;
  if not found then raise exception 'No copies available'; end if;
  insert into loans (book_id, user_id) values (p_book, auth.uid());
end $$;

create function public.return_book(p_loan bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_book bigint;
begin
  update loans set returned_at = now()
    where id = p_loan and returned_at is null
      and (user_id = auth.uid() or is_librarian())
    returning book_id into v_book;
  if v_book is null then raise exception 'Loan not found'; end if;
  update books set available_copies = available_copies + 1 where id = v_book;
end $$;

-- Row Level Security
alter table profiles enable row level security;
alter table books enable row level security;
alter table loans enable row level security;

create policy "read own or librarian" on profiles for select
  using (id = auth.uid() or is_librarian());
create policy "librarian updates profiles" on profiles for update
  using (is_librarian());

create policy "anyone signed in reads books" on books for select
  using (auth.role() = 'authenticated');
create policy "librarian inserts books" on books for insert with check (is_librarian());
create policy "librarian updates books" on books for update using (is_librarian());
create policy "librarian deletes books" on books for delete using (is_librarian());

create policy "own loans or librarian" on loans for select
  using (user_id = auth.uid() or is_librarian());

-- Sample data
insert into books (title, author, isbn, category, total_copies, available_copies) values
 ('The Pragmatic Programmer','Andrew Hunt','9780135957059','Technology',3,3),
 ('Sapiens','Yuval Noah Harari','9780062316097','History',2,2),
 ('To Kill a Mockingbird','Harper Lee','9780061120084','Fiction',4,4),
 ('Clean Code','Robert C. Martin','9780132350884','Technology',2,2);

-- After signing up, make yourself a librarian:
-- update public.profiles set role='librarian' where id = (select id from auth.users where email='YOU@EXAMPLE.COM');
