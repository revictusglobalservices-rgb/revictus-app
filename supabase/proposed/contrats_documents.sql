-- Bucket privé : seuls les administrateurs actifs de l’entreprise du contrat peuvent accéder aux fichiers.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('contrats-documents','contrats-documents',false,15728640,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.oasis.opendocument.text','image/png','image/jpeg','image/webp']);
create policy contrat_documents_select on storage.objects for select to authenticated using (
 bucket_id='contrats-documents' and array_length(storage.foldername(name),1)=2 and exists (
 select 1 from public.finance_contrats c where c.entreprise_id::text=(storage.foldername(name))[1] and c.id::text=(storage.foldername(name))[2] and revictus_private.commercial_admin(c.entreprise_id)
 )
);
create policy contrat_documents_insert on storage.objects for insert to authenticated with check (
 bucket_id='contrats-documents' and array_length(storage.foldername(name),1)=2 and exists (
 select 1 from public.finance_contrats c where c.entreprise_id::text=(storage.foldername(name))[1] and c.id::text=(storage.foldername(name))[2] and revictus_private.commercial_admin(c.entreprise_id)
 )
);
-- Pas de lecture publique, remplacement ni suppression. Les versions antérieures restent disponibles.
