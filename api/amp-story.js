export default async function handler(req, res) {
  let { slug, category } = req.query;

  if (!slug) {
    res.status(400).send('Missing slug parameter');
    return;
  }

  // Rule 1: Timestamp Cleanup Redirect
  // If slug ends with a 13-digit timestamp (e.g., -1764239561604), redirect to clean URL
  const timestampPattern = /-\d{13}$/;
  if (timestampPattern.test(slug)) {
    const cleanSlug = slug.replace(timestampPattern, '');
    const cleanUrl = category 
      ? `/amp-story/${category}/${cleanSlug}`
      : `/amp-story/${cleanSlug}`;
    
    res.setHeader('Location', cleanUrl);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache redirect for 1 year
    res.status(301).end();
    return;
  }

  // Rule 2: Apostrophe Pattern Normalization
  // Convert "-s-" patterns (from regex slug) to "s-" patterns (from slugify)
  // Example: "india-s-historic" → "indias-historic"
  // This handles possessives like "India's" being slugified differently
  const apostrophePattern = /-s-/g;
  const normalizedSlug = slug.replace(apostrophePattern, 's-');
  
  if (normalizedSlug !== slug) {
    const cleanUrl = category 
      ? `/amp-story/${category}/${normalizedSlug}`
      : `/amp-story/${normalizedSlug}`;
    
    console.log(`🔄 Apostrophe redirect: ${slug} → ${normalizedSlug}`);
    res.setHeader('Location', cleanUrl);
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    res.status(301).end();
    return;
  }

  // Rule 3: Dynamic Category Correction
  // Query database by slug only, redirect if URL category doesn't match database category
  if (category) {
    try {
      const lookupUrl = `https://tadcyglvsjycpgsjkywj.supabase.co/rest/v1/web_stories?slug=eq.${encodeURIComponent(slug)}&status=eq.published&select=category`;
      const lookupResponse = await fetch(lookupUrl, {
        headers: {
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ1MjM1NzYsImV4cCI6MjA1MDA5OTU3Nn0.s61APghrBPdT3MpsQf68N6pxXyNxDrL0F2m0MOKfKto',
          'Accept': 'application/json'
        }
      });
      
      if (lookupResponse.ok) {
        const stories = await lookupResponse.json();
        if (stories.length > 0) {
          const dbCategory = stories[0].category;
          // Case-insensitive comparison - redirect if mismatch
          if (dbCategory && dbCategory.toLowerCase() !== category.toLowerCase()) {
            const correctUrl = `/amp-story/${encodeURIComponent(dbCategory)}/${slug}`;
            console.log(`🔄 Category correction: ${category} → ${dbCategory} for slug: ${slug}`);
            res.setHeader('Location', correctUrl);
            res.setHeader('Cache-Control', 'public, max-age=31536000');
            res.status(301).end();
            return;
          }
        }
      }
    } catch (lookupError) {
      console.error('Category lookup failed:', lookupError);
      // Continue to serve the story even if lookup fails
    }
  }

  try {
    // Build the Supabase edge function URL with slug (category is optional)
    let supabaseUrl = `https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/web-story-amp?slug=${encodeURIComponent(slug)}`;
    
    // Add category if provided (for logging/debugging purposes on the edge function)
    if (category) {
      supabaseUrl += `&category=${encodeURIComponent(category)}`;
    }
    
    const response = await fetch(supabaseUrl, {
      method: 'GET',
      headers: {
        'Accept': 'text/html',
      },
    });

    const html = await response.text();

    // Set proper headers for AMP HTML
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=7200');
    res.setHeader('Access-Control-Allow-Origin', '*');
    
    res.status(response.status).send(html);
  } catch (error) {
    console.error('Error fetching AMP story:', error);
    res.status(500).send('Error fetching AMP story');
  }
}
