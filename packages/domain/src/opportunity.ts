import { isOn, type Template } from './catalogue';
import type { Evidence } from './discovery';

/** Use only the selected opportunity's evidence to choose examples. Never repeat raw client notes or file excerpts. */
export function opportunityDescription(name: string, t: Template, caps: string[], reasons: Evidence[]) {
  const mentions = (pattern: RegExp) => reasons.some(r => pattern.test(r.quote));
  const enabled = (id: string) => isOn(t, caps, id);
  const prefix = `For ${name}, `;
  switch (t.id) {
    case 'servicing-desk': {
      const policy = mentions(/\bhome(?:owners)? insurance\b/i) ? 'home insurance policy'
        : mentions(/\bauto insurance\b/i) ? 'auto insurance policy' : 'policy';
      const task = enabled('renewals') && mentions(/\brenewals?\b/i) ? 'check for a premium increase at renewal'
        : enabled('documents') && mentions(/\b(certificates? of insurance|id cards?)\b/i) ? 'retrieve the requested policy documents'
        : 'prepare the endorsement';
      const reply = enabled('messages');
      return prefix + `staff can find the customer’s ${policy}${reply ? ', ' : ' and '}${task}${reply ? ' and draft a reply' : ''}. A licensed agent must approve any policy change${reply ? ' or outgoing reply' : ''}.`;
    }
    case 'operations-desk':
      if (enabled('stock') && mentions(/\b(inventory|stock|wholesale|bulk orders?)\b/i))
        return prefix + 'staff can check stock by location alongside a customer’s orders before confirming availability.';
      return prefix + 'staff can look up a customer, check order status and find the related invoices in one place.';
    case 'quote-desk': {
      const request = mentions(/\b(bulk|volume|tiered) pricing\b/i) ? 'a volume quote' : 'a quote';
      return prefix + `salespeople can build ${request} from the price book and check discounts against policy. A manager approves discounts above the limit.`;
    }
    case 'legal-intake': {
      const area = mentions(/\bimmigration\b/i) ? 'immigration' : mentions(/\bfamily law\b/i) ? 'family law' : mentions(/\bpersonal injury\b/i) ? 'personal injury' : '';
      const enquiry = area ? `an enquiry about ${area}` : 'a new enquiry';
      return prefix + `staff can classify ${enquiry} and identify missing facts${enabled('conflicts') ? ' and potential conflicts' : ''}. A lawyer reviews the case before anything goes out.`;
    }
    case 'database-connector': {
      const records = mentions(/\bservice tickets?\b/i) ? 'service tickets' : mentions(/\bwork orders?\b/i) ? 'work orders' : 'records';
      return prefix + `staff can search for ${records} in plain language and see only the data their role allows.`;
    }
    case 'api-connector': {
      const item = mentions(/\b(shipments?|freight|logistics|tracking)\b/i) ? 'a shipment' : mentions(/\bfield (service|teams?|engineers?)\b/i) ? 'a work order' : 'a record';
      return prefix + `staff can look up ${item} through the connected API and see a clear explanation if the system is unavailable.`;
    }
    case 'approved-actions': {
      const change = mentions(/\bpurchase orders?\b/i) ? 'a purchase order change' : 'a requested change';
      return prefix + `staff can preview ${change} before a person approves it. The assistant applies it once and records it in the audit log.`;
    }
    case 'saas-app': {
      const signIn = mentions(/\boauth\b/i) ? 'with OAuth' : 'with their existing account';
      return prefix + `customers can sign in ${signIn} and ${enabled('write') ? 'find and update' : 'look up'} product records inside ChatGPT or Claude.`;
    }
    case 'saas-readonly': {
      const task = mentions(/\b(posts?|publishing|content calendar)\b/i) ? 'find scheduled posts' : mentions(/\bproject (status|timeline)\b/i) ? 'check project status' : 'look up items';
      return prefix + `customers can ${task} in ChatGPT or Claude without changing anything in their account.`;
    }
    case 'carrier-pack': {
      const task = mentions(/\b(compare|several|many|multiple)\b/i) ? 'compare policy details across supported carriers' : 'look up policy details from a supported carrier';
      return prefix + `staff can ${task} in one format.${enabled('endorse') ? ' Endorsements require approval before submission.' : ''}`;
    }
    default:
      return prefix + t.outcome.charAt(0).toLowerCase() + t.outcome.slice(1);
  }
}
