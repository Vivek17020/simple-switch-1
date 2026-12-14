import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export function serviceClient() {
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Verifies the caller's JWT and that they are an admin. Throws 401/403 otherwise.
 *
 * One internal exception: a caller presenting the service-role key is the
 * platform itself (the scheduled knowledge-automation worker). The key never
 * leaves the server, so this is a trusted server-to-server call; it gets no
 * user id, so anything it writes is attributed to no human.
 */
export async function requireAdmin(req: Request): Promise<{ userId: string | null; internal?: boolean }> {
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) throw new HttpError(401, "Sign in required");

  const token = authHeader.slice("Bearer ".length).trim();
  if (SERVICE_KEY && token === SERVICE_KEY) return { userId: null, internal: true };


  const scoped = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });

  const { data: userData, error: userError } = await scoped.auth.getUser();
  if (userError || !userData?.user) throw new HttpError(401, "Sign in required");

  const { data: isAdmin, error } = await scoped.rpc("is_admin");
  if (error) throw new HttpError(403, "Could not verify admin access");
  if (isAdmin !== true) throw new HttpError(403, "Admin access required");

  return { userId: userData.user.id };
}
