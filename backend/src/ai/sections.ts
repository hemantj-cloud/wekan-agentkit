import { clientDocuments, intakeLimits, type Client, type Project } from '@agentkit/domain';

type Source = { name: string; text: string; file: boolean };
export type Section = { notes: string; sources: Source[] };
const normal = (s: string) => s.trim().replace(/\.$/, '').replace(/\s+/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").toLowerCase();
export function sourceFor(section: Section, quote: string) {
  return section.sources.find(source => source.text.split(/(?<=[.!?])\s+|[\r\n]+/).some(line => normal(line) === normal(quote)));
}

/** Pack complete sentences into bounded calls. Retain original text for checking any split inside a long line. */
export function requirementSections(c: Client, p: Project) {
  const sources = [
    { name: 'Client notes', text: c.note, file: false },
    { name: 'Problem', text: p.problem ?? '', file: false },
    { name: 'Current process', text: p.process ?? '', file: false },
    ...clientDocuments(c).map(f => ({ name: f.name, text: f.text ?? '', file: true })),
  ];
  const sections: Section[] = [];
  const limit = intakeLimits.section;
  for (const source of sources) {
    let remaining = source.text.trim();
    while (remaining) {
      let end = limit;
      if (remaining.length > limit) {
        const boundary = [...remaining.slice(0, limit).matchAll(/(?<=[.!?])\s+|[\r\n]+/g)].at(-1);
        if (boundary) end = boundary.index! + boundary[0].length;
      }
      const part = remaining.slice(0, end).trim();
      remaining = remaining.slice(end).trimStart();
      const last = sections.at(-1);
      if (last && last.notes.length + part.length + 2 <= limit) {
        last.notes += '\n\n' + part;
        last.sources.push(source);
      } else sections.push({ notes: part, sources: [source] });
    }
  }
  return sections;
}
