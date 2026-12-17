-- The external Supabase project never receives Lovable secret updates, so the
-- Bulletin bot token (@TheBulletinBriefsbot) and the admin Telegram allow-list
-- are synced into Vault through telegram-webhook?sync=connectors, like the
-- other bot keys. This migration allows those two names in the vault helpers.

CREATE OR REPLACE FUNCTION public.store_connector_secret(_name text, _value text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'vault'
AS $function$
DECLARE _id uuid;
BEGIN
  IF _name NOT IN ('conn_lovable_api_key','conn_telegram_api_key','conn_bulletin_bot_token','conn_admin_telegram_ids','conn_gsc_api_key','conn_semrush_api_key','conn_firecrawl_api_key') THEN
    RAISE EXCEPTION 'secret name not allowed';
  END IF;
  IF _value IS NULL OR length(_value) < 10 THEN RAISE EXCEPTION 'invalid value'; END IF;
  SELECT id INTO _id FROM vault.secrets WHERE name = _name;
  IF _id IS NULL THEN PERFORM vault.create_secret(_value, _name);
  ELSE PERFORM vault.update_secret(_id, _value); END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.get_connector_secrets()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'vault'
AS $function$
  SELECT coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  FROM vault.decrypted_secrets
  WHERE name IN ('conn_lovable_api_key','conn_telegram_api_key','conn_bulletin_bot_token','conn_admin_telegram_ids','conn_gsc_api_key','conn_semrush_api_key','conn_firecrawl_api_key');
$function$;

REVOKE ALL ON FUNCTION public.store_connector_secret(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_connector_secrets() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_connector_secret(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_connector_secrets() TO service_role;