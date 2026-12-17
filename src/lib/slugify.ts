/**
 * Simple slugify utility to replace the slugify npm package.
 * Converts a string into a URL-friendly slug.
 */
export default function slugify(
  input: string,
  options?: { lower?: boolean; strict?: boolean; replacement?: string; trim?: boolean; remove?: RegExp; locale?: string } | string
): string {
  const opts = typeof options === 'string'
    ? { replacement: options, lower: true, strict: true, trim: true }
    : { replacement: '-', lower: true, strict: false, trim: true, ...options };

  let slug = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (opts.remove) slug = slug.replace(opts.remove, '');

  slug = slug
    .replace(/[^\w\s-]/g, opts.strict ? '' : '')
    .replace(/[\s_]+/g, opts.replacement ?? '-')
    .replace(/[\s_]+/g, opts.replacement ?? '-') // Replace spaces/underscores
    .replace(new RegExp(`[${(opts.replacement ?? '-').replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}]+`, 'g'), opts.replacement ?? '-'); // Collapse repeated replacements

  if (opts.lower) slug = slug.toLowerCase();
  if (opts.trim) slug = slug.replace(new RegExp(`^${(opts.replacement ?? '-').replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}+|${(opts.replacement ?? '-').replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}+$`, 'g'), '');

  return slug;
}
