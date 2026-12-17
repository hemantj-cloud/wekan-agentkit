import type { SiteRead } from '@agentkit/domain';

/** Prefer complete descriptions and process steps. Restore reading order after selection. */
export function selectPassages(lines: string[], budget: number, seen = new Set<string>()) {
  const selected: string[] = [];
  const ranked = lines.map((text, i) => {
    const score = Number(text.length >= 45)
      + 2 * Number(/\b(step|first|then|next|after|before|once|how|customers?|clients?|staff|team|help|compare|choose|provide|submit|book|request|manage|support|offer|apply|pay|approve|contact)\b/i.test(text));
    return { text, i, score };
  }).sort((a, b) => b.score - a.score);
  for (const { text, i } of ranked) {
    const key = text.toLowerCase();
    if (!text || seen.has(key) || text.length > budget) continue;
    seen.add(key);
    selected[i] = text;
    budget -= text.length + 1;
  }
  return selected.filter(Boolean).join('\n');
}

/** Allocate space across pages, then group neighbouring lines for short, addressable citations. */
export function websitePassages(site: SiteRead) {
  const home = [site.title, site.description, site.excerpt, ...site.headings ?? [], ...site.links ?? []].filter(Boolean).join('\n');
  const pages = [{ url: site.url, text: home }, ...site.pages ?? []];
  let remaining = 30000;
  return pages.flatMap(({ url, text }, page) => {
    const budget = page ? Math.floor(remaining / (pages.length - page)) : 12000;
    const content = selectPassages(text.split('\n'), budget);
    remaining -= content.length;
    const blocks: string[] = [];
    for (const line of content.split('\n')) {
      const last = blocks.at(-1);
      if (last && last.length + line.length < 520) blocks[blocks.length - 1] += ' ' + line;
      else if (line) blocks.push(line);
    }
    return blocks.map((text, i) => ({ id: page + '-' + i, url, text }));
  });
}
