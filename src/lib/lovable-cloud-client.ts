import { createClient } from '@supabase/supabase-js';

// Lovable Cloud Supabase credentials
// These would be different from the old Supabase in a real setup
// For now, using environment variables that can be configured later
const LOVABLE_CLOUD_URL = "https://lprwzdiczcoklwjjwhal.supabase.co";
const LOVABLE_CLOUD_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxwcnd6ZGljemNva2x3ampwaGFsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDkwNDYxNjksImV4cCI6MjA2NDYyMjE2OX0.placeholder";

export const lovableCloud = createClient(
  LOVABLE_CLOUD_URL,
  LOVABLE_CLOUD_KEY,
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    }
  }
);

// Upload PDF to Lovable Cloud storage
export async function uploadPdfToLovableCloud(file: File): Promise<string> {
  const fileName = `${Date.now()}-${file.name}`;
  
  const { data, error } = await lovableCloud.storage
    .from('exam-papers')
    .upload(fileName, file);

  if (error) throw error;

  const { data: { publicUrl } } = lovableCloud.storage
    .from('exam-papers')
    .getPublicUrl(fileName);

  return publicUrl;
}

// Upload PDF to old Supabase storage (using the imported client)
export async function uploadPdfToSupabase(
  supabaseClient: { storage: { from: (bucket: string) => { upload: (path: string, file: File) => Promise<{ data: any; error: any }>; getPublicUrl: (path: string) => { data: { publicUrl: string } } } } },
  file: File
): Promise<string> {
  const fileName = `${Date.now()}-${file.name}`;
  
  const { data, error } = await supabaseClient.storage
    .from('exam-papers')
    .upload(fileName, file);

  if (error) throw error;

  const { data: { publicUrl } } = supabaseClient.storage
    .from('exam-papers')
    .getPublicUrl(fileName);

  return publicUrl;
}

export type StorageProvider = 'supabase' | 'lovable_cloud';
