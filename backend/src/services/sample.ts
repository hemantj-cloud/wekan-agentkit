import type { SiteRead } from '@agentkit/domain';

/**
 * The one sample business behind "Try a sample client" (Path B, Q-V4). Fictional, clearly labelled, defined only here and never
 * written to the database as a client. It is the prototype's illustrative medical-supply scenario under a fictional name on the
 * reserved `.example` domain, so no real company is named (M35-1).
 */
export const SAMPLE_HOST = 'sample-business.example';
export const SAMPLE_NAME = 'Sample business';
const source = 'Illustrative summary';

export const sampleRead = (): SiteRead => ({
  status: 'read', url: 'https://' + SAMPLE_HOST + '/', at: new Date().toISOString(),
  prepared: 'Illustrative sample business, prepared for this demo. Not a real company and not a live read.',
  siteName: SAMPLE_NAME, title: 'Sample business: medical-surgical supplies for care providers',
  description: 'Medical supplies, clinical programs and supply chain services for hospitals, health systems, physician offices and post-acute care.',
  headings: ['Shop medical-surgical products', 'Supply chain services', 'Contract pricing for health systems', 'Product catalogue and spec sheets', 'Careers'],
  excerpt: 'Browse the product catalogue by category, check stock levels and download product specifications. Account teams build quotes for health systems from their contract price lists. Purchase orders and approvals are managed through each customer account.',
  findings: [
    { icon: 'business', title: 'What the business does', text: 'Medical supplies, clinical programs and supply chain services for hospitals, health systems, physician offices and post-acute care.', source },
    { icon: 'catalogue', title: 'A large catalogue with stock to check', text: 'Customers browse products by category, check stock levels and download product specifications.', source },
    { icon: 'quote', title: 'Prices come from contracts', text: 'Account teams build quotes for health systems from their contract price lists.', source },
  ],
});
