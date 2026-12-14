# Confirm Supabase connection and isolate Edge Function deployment

## Verified state

- The app is bound to Supabase project ref `tadcyglvsjycpgsjkywj` in its configuration.
- A live read-only database query completed successfully against the connected Postgres database.
- Supabase Edge Runtime analytics are accessible and contain recent requests.

The Supabase project is connected successfully. No reconnection or secret rebinding is needed.

## Next steps

1. Keep the existing Supabase connection unchanged.
2. Treat the `ai-tutor-chat` 404 separately as a remote Edge Function registration/deployment-queue issue.
3. Do not provide a manual deployment prompt as a connection fix, because manually deploying unchanged code cannot repair the already-confirmed stuck function registry.
4. After Supabase/Lovable support clears the project’s deployment state, deploy `ai-tutor-chat` from `supabase/functions/ai-tutor-chat/index.ts` and verify that the endpoint returns any non-404 response.

## Scope

No application code, database schema, RLS policy, or Supabase binding will be changed.
