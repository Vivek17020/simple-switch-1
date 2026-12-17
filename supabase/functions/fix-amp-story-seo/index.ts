import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.76.1';
import { corsHeaders } from '../_shared/cors.ts';

const BASE_URL = 'https://www.thebulletinbriefs.in';

// Title updates to remove clickbait patterns
const TITLE_UPDATES = [
  { slug: 'why-smart-contracts-are-exploding-in-web3', title: 'Smart Contracts 101: How $50B Got Locked in Code' },
  { slug: 'why-web3-data-is-unbreakable-the-secret-revealed', title: 'Blockchain Immutability: Why Data Cannot Be Deleted' },
  { slug: 'revealed-your-guide-to-ssc-mts-cut-off-2026', title: 'SSC MTS 2026 Cut-Off: Category-Wise Score Analysis' },
  { slug: 'shocking-first-3d-printed-windpipe-transplanted', title: 'World\'s First 3D-Printed Windpipe: 2024 Medical Milestone' },
  { slug: 'revealed-how-ai-crushes-maharashtra-s-cybercrime-wave', title: 'Maharashtra\'s AI-Powered Cybercrime Solution' },
  { slug: 'revealed-america-s-29-billion-tariff-mystery-solved', title: 'US-China Tariffs: The $29 Billion Trade Dispute Explained' },
  { slug: 'composability-in-crypto-unlocking-defi-s-building-blocks', title: 'DeFi Composability: How Protocols Work Together' },
  { slug: 'kohli-s-century-kuldeep-s-spin-seal-india-s-dominant-win', title: 'Kohli\'s 52nd ODI Century: India vs England Match Highlights' },
  { slug: 'jupiter-saturn-conjunction-2025-your-rashifal-guide', title: 'Jupiter-Saturn Conjunction November 2025: Zodiac Impact' },
  { slug: 'india-2025-record-harvests-digital-boom', title: 'India 2025 Economic Review: Agriculture & Digital Growth' },
];

// Duplicate stories to mark as draft
const DUPLICATES_TO_DRAFT = [
  'winter-immunity-boosters-ayurvedic-tips-for-november-2025', // Keep: winter-immunity-warriors
];

// Category fixes
const CATEGORY_FIXES = [
  { slug: 'decentralized-finance-explained-your-guide-to-defi', category: 'defi' },
  { slug: 'indias-blockchain-revolution-from-dollar028b-to-dollar43b-by-2025', category: 'blockchain-india' },
];

// Submit to IndexNow for quick re-indexing
async function submitToIndexNow(urls: string[]): Promise<boolean> {
  try {
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        host: 'thebulletinbriefs.in',
        key: 'e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0',
        keyLocation: `${BASE_URL}/e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0.txt`,
        urlList: urls
      })
    });
    console.log(`✅ IndexNow: ${response.ok ? 'Success' : 'Failed'} for ${urls.length} URLs`);
    return response.ok;
  } catch (error) {
    console.error('❌ IndexNow error:', error);
    return false;
  }
}

// Ping sitemaps
async function pingSitemaps(): Promise<void> {
  const sitemaps = [
    `${BASE_URL}/api/web-stories-sitemap.xml`,
    `${BASE_URL}/sitemap-index.xml`
  ];
  
  for (const sitemap of sitemaps) {
    try {
      await fetch(`https://www.google.com/ping?sitemap=${encodeURIComponent(sitemap)}`);
      await fetch(`https://www.bing.com/ping?sitemap=${encodeURIComponent(sitemap)}`);
      console.log(`✅ Pinged sitemap: ${sitemap}`);
    } catch (error) {
      console.error(`❌ Sitemap ping error: ${sitemap}`, error);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { dryRun = false } = await req.json().catch(() => ({}));
    
    console.log(`🚀 Starting AMP Story SEO fix - Dry run: ${dryRun}`);
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const results = {
      titlesUpdated: 0,
      duplicatesMarked: 0,
      categoriesFixed: 0,
      indexingTriggered: false,
      errors: [] as string[],
      urlsToReindex: [] as string[],
    };

    // Phase 1: Update clickbait titles
    console.log('📝 Phase 1: Updating clickbait titles...');
    for (const update of TITLE_UPDATES) {
      if (dryRun) {
        console.log(`  [DRY RUN] Would update: ${update.slug} -> ${update.title}`);
        results.titlesUpdated++;
        continue;
      }
      
      const { data, error } = await supabase
        .from('web_stories')
        .update({ title: update.title, updated_at: new Date().toISOString() })
        .eq('slug', update.slug)
        .select('slug, category')
        .single();

      if (error) {
        console.error(`  ❌ Failed to update ${update.slug}:`, error.message);
        results.errors.push(`Title update failed: ${update.slug}`);
      } else if (data) {
        console.log(`  ✅ Updated: ${update.slug}`);
        results.titlesUpdated++;
        results.urlsToReindex.push(`${BASE_URL}/amp-story/${data.category}/${data.slug}`);
      }
    }

    // Phase 2: Mark duplicates as draft
    console.log('📝 Phase 2: Marking duplicates as draft...');
    for (const slug of DUPLICATES_TO_DRAFT) {
      if (dryRun) {
        console.log(`  [DRY RUN] Would mark as draft: ${slug}`);
        results.duplicatesMarked++;
        continue;
      }
      
      const { error } = await supabase
        .from('web_stories')
        .update({ status: 'draft', updated_at: new Date().toISOString() })
        .eq('slug', slug);

      if (error) {
        console.error(`  ❌ Failed to mark as draft ${slug}:`, error.message);
        results.errors.push(`Draft status failed: ${slug}`);
      } else {
        console.log(`  ✅ Marked as draft: ${slug}`);
        results.duplicatesMarked++;
      }
    }

    // Phase 3: Fix category mismatches
    console.log('📝 Phase 3: Fixing category mismatches...');
    for (const fix of CATEGORY_FIXES) {
      if (dryRun) {
        console.log(`  [DRY RUN] Would update category: ${fix.slug} -> ${fix.category}`);
        results.categoriesFixed++;
        continue;
      }
      
      const { data, error } = await supabase
        .from('web_stories')
        .update({ category: fix.category, updated_at: new Date().toISOString() })
        .eq('slug', fix.slug)
        .select('slug, category')
        .single();

      if (error) {
        console.error(`  ❌ Failed to update category ${fix.slug}:`, error.message);
        results.errors.push(`Category update failed: ${fix.slug}`);
      } else if (data) {
        console.log(`  ✅ Updated category: ${fix.slug} -> ${fix.category}`);
        results.categoriesFixed++;
        results.urlsToReindex.push(`${BASE_URL}/amp-story/${data.category}/${data.slug}`);
      }
    }

    // Phase 4: Trigger re-indexing
    if (!dryRun && results.urlsToReindex.length > 0) {
      console.log('📝 Phase 4: Triggering re-indexing...');
      
      // Add sitemap URL
      results.urlsToReindex.push(`${BASE_URL}/api/web-stories-sitemap.xml`);
      results.urlsToReindex.push(`${BASE_URL}/web-stories`);
      
      results.indexingTriggered = await submitToIndexNow(results.urlsToReindex);
      await pingSitemaps();

      // Log the action
      await supabase.from('seo_automation_logs').insert({
        action_type: 'amp_story_seo_fix',
        service_name: 'fix-amp-story-seo',
        status: results.errors.length === 0 ? 'success' : 'partial',
        error_message: results.errors.length > 0 ? results.errors.join('; ') : null,
      });
    }

    console.log('✅ AMP Story SEO fix complete:', results);

    return new Response(
      JSON.stringify({
        success: true,
        dryRun,
        summary: {
          titlesUpdated: results.titlesUpdated,
          duplicatesMarked: results.duplicatesMarked,
          categoriesFixed: results.categoriesFixed,
          indexingTriggered: results.indexingTriggered,
          urlsToReindex: results.urlsToReindex.length,
        },
        errors: results.errors,
        urls: results.urlsToReindex,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('❌ AMP Story SEO fix error:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to apply SEO fixes', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
