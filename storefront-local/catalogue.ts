import { z } from 'zod';

export const sections = [
  ['scripts', 'Scripts'], ['props', 'Props'], ['vehicles', 'Vehicles'], ['mlos-maps', 'Maps & MLOs'],
  ['clothing', 'Clothing'], ['server-packs', 'Server packs'], ['free-assets', 'Free resources'],
] as const;

// Only public copy and opaque references to separately held, signed-off evidence.
// No discovery, API credentials, query parameters, redirects or fallback store.
const reference = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/);
const slug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const category = slug.refine(s => sections.some(([key]) => s === key));
const item = z.strictObject({
  slug, category: category.refine(s => s !== 'free-assets'),
  title: z.string().trim().min(2).max(100), description: z.string().trim().min(10).max(1200),
  packageId: z.string().regex(/^[1-9][0-9]{0,15}$/), url: z.string(),
  priceCents:z.number().int().positive(), currency:z.literal('USD'), compatibility:z.string().trim().min(2).max(500),
  rightsReview: reference, packageReview: reference, deliveryReview: reference,
});
export type Listing = z.infer<typeof item>;
const release = z.strictObject({
  host: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.tebex\.io$/),
  ownerReview: reference, sellerReview: reference, policyReview: reference,
  products: z.array(item).min(1),
});

// This checks the shape and exact destination only. Verification of ownership,
// rights, the final destination and the approvals happens outside this program.
export function reviewed(input: unknown, verifiedHost: string | null): Listing[] {
  const result = release.safeParse(input);
  if (!result.success) return [];
  const {host, products} = result.data;
  if (host !== verifiedHost) return [];
  if (new Set(products.map(p => p.packageId)).size !== products.length ||
      new Set(products.map(p => p.slug)).size !== products.length) return [];
  return products.every(p => p.url === 'https://' + host + '/package/' + p.packageId) ? products : [];
}

// Intentionally empty. Only change in a separately reviewed candidate, with
// approved contact and policy pages in place. No environment or HTTP overrides.
export const listings = reviewed(null, null);

// Inventory is an offline observation, never a release record. Unknowns are explicit.
const note = z.string().trim().min(1).max(500);
const observation = item.pick({packageId:true}).extend({
  url: z.string().regex(/^https:\/\/n3x\.tebex\.io\/package\/[1-9][0-9]{0,15}$/).nullable(),
  title: item.shape.title.nullable(), description: item.shape.description.nullable(),
  priceCents: item.shape.priceCents.nullable(), currency: item.shape.currency.nullable(),
  compatibility: note.nullable(), issue: note.optional(),
  images: z.array(z.string().regex(/^https:\/\/dunb17ur4ymx4\.cloudfront\.net\/(?:packages\/images|wysiwyg\/[0-9]+)\/[a-f0-9]{40}\.(?:png|jpg|jpeg|webp)$/)),
  rights: z.literal('pending-owner-verification'),
});
const inventory = z.strictObject({
  store:z.literal('https://n3x.tebex.io/'), observed:z.iso.date(), scope:note,
  categories:z.array(z.strictObject({
    name:note, key:item.shape.category, source:z.string().regex(/^https:\/\/n3x\.tebex\.io\/category\/[a-z0-9-]+$/),
    products:z.array(observation),
  })).min(1),
});

// Called by the loopback harness only. Strip all external URLs before bundling.
export function drafts(input:unknown) {
  const result = inventory.safeParse(input);
  if (!result.success) throw Error('Invalid N3X inventory at '+result.error.issues[0]?.path.join('.'));
  const seen = new Set<string>();
  const sources = new Set<string>();
  return result.data.categories.flatMap(group => {
    if (sources.has(group.source)) throw Error('Duplicate category source');
    sources.add(group.source);
    return group.products.map(p => {
      if (seen.has(p.packageId) || (p.url && p.url.split('/').pop() !== p.packageId))
        throw Error('Duplicate or mismatched package ID');
      seen.add(p.packageId);
      const missing = ['title','description','url','compatibility','priceCents','currency'] as const;
      const gaps:string[] = missing.filter(k=>p[k]===null);
      if (!p.images.length) gaps.push('images');
      const price = p.priceCents===null || !p.currency ? 'Price pending' :
        p.currency+' '+(p.priceCents/100).toFixed(2);
      return {
        category:group.key, slug:'n3x-'+p.packageId, title:p.title ?? 'Package '+p.packageId,
        description:p.description ?? 'Description pending owner verification.',
        compatibility:p.compatibility ?? 'Pending owner verification', price,
        observed:result.data.observed, imageCount:p.images.length, gaps, issue:p.issue,
      };
    });
  });
}
export type Draft = ReturnType<typeof drafts>[number];
