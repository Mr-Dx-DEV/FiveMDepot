/** Read-only catalogue help. No CMS, view tracking or external media. */
export const resources = [
  {
    type: 'blog', path: '/blog', label: 'Blog', slug: 'catalogue-preview',
    title: 'What you can try in the catalogue preview',
    summary: 'Browse sample listings, compare packs and test the store filters.',
    body: 'Open the store to explore the sample catalogue. Choose a category or sort by newest, then open a product for its features and compatibility. Prices are illustrative. Purchases, downloads and customer reviews are unavailable in this preview.',
    href: '/store', action: 'Explore the store',
  },
  {
    type: 'tutorial', path: '/tutorials', label: 'Tutorials', slug: 'filter-products',
    title: 'Find products for your framework',
    summary: 'Combine category, search and framework filters to narrow the list.',
    body: 'Choose a category and open Filters on mobile. Select a framework, then enter a keyword in the search field. Selecting two frameworks matches either one. Selecting a tag from another group narrows the results further. If the list is empty, clear a filter and try again.',
    href: '/store', action: 'Try the filters',
  },
  {
    type: 'tool', path: '/tools', label: 'Tools', slug: 'compare-packs',
    title: 'Compare server packs',
    summary: 'Check the systems included in a server pack and compare available options.',
    body: 'Open Server Packs. When more than one pack is available, scroll to the comparison table. Read down a column for one pack or across a row to compare a feature. Open Details to check the listed requirements before choosing a pack.',
    href: '/server-packs', action: 'View server packs',
  },
  {
    type: 'doc', path: '/docs', label: 'Docs', slug: 'product-details',
    title: 'Read a product listing',
    summary: 'Check compatibility, features and setup notes before choosing a resource.',
    body: 'Open a product from the store. Check the version and compare the listed frameworks with your server. Review any installation notes for dependencies. If a requirement is missing, do not assume the product supports your setup.',
    href: '/store', action: 'Browse listings',
  },
] as const;

export const resourceHighlights = Object.fromEntries(resources.map(({ type, slug, title }) =>
  [type, { count: 1, top: [{ slug, title }] }]));
