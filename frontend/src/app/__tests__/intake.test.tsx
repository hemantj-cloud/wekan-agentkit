// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { blankClient, type Client } from '@agentkit/domain';
import { strToU8, zipSync } from 'fflate';
import { ContextInput, contextKey } from '../../v34/Context';
import { projectAi } from '../../api/ai';
import { readDocument } from '../../v34/readDocument';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../api/client', () => ({ api }));
afterEach(() => { cleanup(); api.mockReset(); });

function Editor({ editor = true }: { editor?: boolean }) {
  const [client, set] = useState<Client>(blankClient());
  const [busy, setBusy] = useState(false);
  return <><ContextInput client={client} editor={editor} initial="note" update={patch => set(c => ({ ...c, ...patch }))} onBusy={setBusy}/>
    <button disabled={busy}>Save</button></>;
}
const file = (name: string, text: string) => Object.assign(new File([text], name), { text: async () => text });
const choose = (...files: File[]) => fireEvent.change(screen.getByLabelText('Choose files'), { target: { files } });

test.each([true, false])('waits for all files and previews more than five in a batch (editor %s)', async editor => {
  render(<Editor editor={editor}/>);
  let finish!: (value: string) => void;
  const pending = new Promise<string>(resolve => { finish = resolve; });
  choose(Object.assign(file('first.txt', 'first'), { text: () => pending }), ...Array.from({ length: 5 }, (_, i) => file(i + '.md', 'line')));
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(true);
  finish('test '.repeat(2000));
  await screen.findByText(/4.md · Ready/);
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(false);
  expect(document.querySelector('pre')?.textContent?.length).toBe(9999);
  choose(...Array.from({ length: 5 }, (_, i) => file(i + '.csv', 'another item')));
  expect(screen.getByRole('alert').textContent).toContain('10 files');
  expect(document.querySelectorAll('summary').length).toBe(6);
});

test('an invalid replacement preserves the original and private notes block saving', async () => {
  render(<Editor/>);
  choose(file('terms.txt', 'Review orders.'));
  await screen.findByText('Review orders.');
  choose(file('terms.txt', 'Password: sample-value'));
  expect((await screen.findByRole('alert')).textContent).toContain('private information');
  expect(screen.getByText('Review orders.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Notes about/), { target: { value: 'Password: sample-value' } });
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(true);
});

test('new content changes the AI key even for an identical name and length', () => {
  const key = (text: string) => contextKey({ ...blankClient(), files: [{ name: 'terms.txt', text, size: 5, type: 'text/plain' }] });
  expect(key('first')).not.toEqual(key('later'));
});

test('reads an explicit public link and removes its text with the link', async () => {
  api.mockResolvedValueOnce({ text: 'Purchase orders are reviewed.' });
  render(<Editor/>);
  fireEvent.click(screen.getByLabelText('Include a link'));
  fireEvent.change(screen.getByLabelText('Public page address'), { target: { value: 'store.example/orders' } });
  fireEvent.click(screen.getByText('Read page'));
  await screen.findByText('Purchase orders are reviewed.');
  expect(api).toHaveBeenCalledWith('/context/page', expect.objectContaining({ body: { url: 'https://store.example/orders' } }));
  fireEvent.click(screen.getByLabelText('Remove https://store.example/orders'));
  expect(screen.queryByText('Purchase orders are reviewed.')).toBeNull();
});

test('reads Word paragraphs and multiple spreadsheet sheets', async () => {
  const archive = (name: string, parts: Record<string, string>) => Object.assign(new File(['test'], name), {
    arrayBuffer: async () => zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)]))).buffer,
  });
  const doc = archive('example.docx', { 'word/document.xml': '<w:document xmlns:w="urn:w"><w:p><w:t>Require </w:t><w:t>approval.</w:t></w:p></w:document>' });
  expect((await readDocument(doc)).text).toBe('Require approval.');
  const sheet = archive('example.xlsx', {
    'xl/sharedStrings.xml': '<sst><si><t>Review</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<sheet><row><c t="s"><v>0</v></c></row></sheet>',
    'xl/worksheets/sheet2.xml': '<sheet><row><c t="inlineStr"><is><t>Invoices</t></is></c></row></sheet>',
  });
  expect((await readDocument(sheet)).text).toContain('Review\n\nInvoices');
});

test('keeps unique requirements from subsequent sections and reports partial results', async () => {
  api.mockResolvedValueOnce({ source: 'model', requirements: [{ text: 'First line' }], sections: 3 })
    .mockResolvedValueOnce({ source: 'fallback', reason: 'invalid', requirements: [] })
    .mockResolvedValueOnce({ source: 'model', requirements: [{ text: 'First line' }, { text: 'Last line' }] });
  const result = await projectAi('project', 'requirements');
  expect(result.requirements.map(r => r.text)).toEqual(['First line', 'Last line']);
  expect(result.incomplete).toBe(true);
  expect(api.mock.calls[2][1].body).toEqual({ section: 2 });
});
