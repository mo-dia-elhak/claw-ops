import type { ToolDefinition } from '../src/types/index.js';

interface CatalogItem {
  sku: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  stock: number;
}

const SAMPLE_CATALOG: CatalogItem[] = [
  { sku: 'CLW-101', name: 'Ergonomic Mechanical Keyboard', category: 'Hardware', price: 129, currency: 'USD', stock: 34 },
  { sku: 'CLW-102', name: 'USB-C 4K Docking Station', category: 'Hardware', price: 189, currency: 'USD', stock: 12 },
  { sku: 'CLW-201', name: 'Team Knowledge Base Pro (Annual)', category: 'Software', price: 499, currency: 'USD', stock: 999 },
  { sku: 'CLW-305', name: 'Noise-Canceling Conference Mic', category: 'Audio', price: 79, currency: 'USD', stock: 5 },
];

const catalogLookupTool: ToolDefinition = {
  name: 'catalog_lookup',
  description: 'Search the e-commerce product catalog by SKU, keyword, or category and check stock.',
  category: 'plugin',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'SKU, product name keyword, or category.',
      },
    },
  },
  async execute(args) {
    const query = String(args.query ?? '').trim().toLowerCase();
    const matches = query
      ? SAMPLE_CATALOG.filter(
          (item) =>
            item.sku.toLowerCase().includes(query) ||
            item.name.toLowerCase().includes(query) ||
            item.category.toLowerCase().includes(query)
        )
      : SAMPLE_CATALOG;

    return {
      ok: true,
      data: { matches, count: matches.length },
      summary: `Catalog lookup returned ${matches.length} product(s)${query ? ` for "${query}"` : ''}.`,
    };
  },
};

export default catalogLookupTool;
