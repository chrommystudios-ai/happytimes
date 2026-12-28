-- Private bucket for reference photos: images only, 5 MB. Files live under <user id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reference-photos', 'reference-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

create policy ref_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'reference-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy ref_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'reference-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy ref_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'reference-photos' and (storage.foldername(name))[1] = auth.uid()::text);
