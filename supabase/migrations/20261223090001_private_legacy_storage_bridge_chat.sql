-- Legacy bucket "archivos" is no longer used by the current app.
-- Keep existing objects, make the bucket private, and reserve access for the active admin.
UPDATE storage.buckets SET public=false WHERE id='archivos';
DROP POLICY IF EXISTS archivos_borrar ON storage.objects;
DROP POLICY IF EXISTS archivos_leer ON storage.objects;
DROP POLICY IF EXISTS archivos_subir ON storage.objects;
DROP POLICY IF EXISTS leer_archivos ON storage.objects;
DROP POLICY IF EXISTS p_storage ON storage.objects;
DROP POLICY IF EXISTS storage_archivos_todo ON storage.objects;
DROP POLICY IF EXISTS subir_archivos ON storage.objects;
CREATE POLICY bridge_legacy_archivos_admin_all ON storage.objects
FOR ALL TO authenticated
USING (bucket_id='archivos' AND public.is_admin())
WITH CHECK (bucket_id='archivos' AND public.is_admin());

-- Retired legacy audio buckets are private and user-owned.
-- Current voice/file messages use bridge-chat-files and remain participant-only.
UPDATE storage.buckets SET public=false WHERE id IN ('bridge-audio','voice-notes');
DROP POLICY IF EXISTS "bridge-audio insert" ON storage.objects;
DROP POLICY IF EXISTS "bridge-audio read" ON storage.objects;
DROP POLICY IF EXISTS "lectura audios" ON storage.objects;
DROP POLICY IF EXISTS "subida propia" ON storage.objects;
DROP POLICY IF EXISTS "borrado propio" ON storage.objects;
CREATE POLICY bridge_legacy_voice_owner_read ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id IN ('bridge-audio','voice-notes') AND (storage.foldername(name))[1]=(auth.uid())::text);
CREATE POLICY bridge_legacy_voice_owner_upload ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id IN ('bridge-audio','voice-notes') AND (storage.foldername(name))[1]=(auth.uid())::text);
CREATE POLICY bridge_legacy_voice_owner_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id IN ('bridge-audio','voice-notes') AND (storage.foldername(name))[1]=(auth.uid())::text);
