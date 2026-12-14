/** Resolve the owner-selected publishing identity, never an AI-generated persona. */
export const TECH_AUTHOR_ID = '99b9e459-3b41-430f-a89f-62d9cf971199';

export async function resolveTechAuthor(supabase: any): Promise<{ author: string; author_id: string }> {
  const { data, error } = await supabase.from('profiles').select('id, full_name').eq('id', TECH_AUTHOR_ID).single();
  if (error || !data?.full_name?.trim()) throw new Error('Technology publishing author is missing. Restore the author profile before drafting.');
  return { author: data.full_name.trim(), author_id: data.id };
}