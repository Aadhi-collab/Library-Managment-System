-- Run once in Supabase > SQL Editor. Creates a public "covers" bucket for uploaded cover images.

insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

create policy "covers are public" on storage.objects for select
  using (bucket_id = 'covers');
create policy "librarians upload covers" on storage.objects for insert
  with check (bucket_id = 'covers' and public.is_librarian());
create policy "librarians update covers" on storage.objects for update
  using (bucket_id = 'covers' and public.is_librarian());
create policy "librarians delete covers" on storage.objects for delete
  using (bucket_id = 'covers' and public.is_librarian());
