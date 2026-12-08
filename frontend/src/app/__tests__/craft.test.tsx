// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Hl, SuccessMark, useReadToEnd } from '../../screens/Craft';

/* v34 shared craft (M32b): the success mark, the highlight and the read-to-the-end gate. */
afterEach(cleanup);

describe('v34 craft primitives', () => {
  test('the success mark is decorative unless it carries a label', () => {
    const { container } = render(<><SuccessMark/><SuccessMark label="Approved"/></>);
    const [plain, named] = container.querySelectorAll('svg.sm34');
    expect(plain.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'Approved' })).toBe(named);
    // Two marks on one page never share gradient ids.
    expect(plain.querySelector('linearGradient')!.id).not.toBe(named.querySelector('linearGradient')!.id);
  });
  test('the highlight is a mark element', () => {
    render(<p>Saves <Hl>four hours a week</Hl>.</p>);
    expect(screen.getByText('four hours a week').tagName).toBe('MARK');
  });
  test('without IntersectionObserver the review counts as read at once', () => {
    function Gate() { const { end, reached } = useReadToEnd('v1'); return <div>{end}<button aria-disabled={!reached}>Confirm scope</button></div>; }
    render(<Gate/>);
    expect(screen.getByRole('button', { name: 'Confirm scope' }).getAttribute('aria-disabled')).toBe('false');
  });
});
