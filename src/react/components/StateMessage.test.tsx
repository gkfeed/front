// @vitest-environment jsdom

import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { StateMessage } from './StateMessage';

afterEach(cleanup);

function Retryable() {
  const [status, setStatus] = useState<'error' | 'loading' | 'success'>('error');
  return (
    <>
      {status === 'error'
        ? <StateMessage kind="error" title="Failed" message="Try later"><button onClick={() => setStatus('loading')}>Retry</button></StateMessage>
        : status}
      <button onClick={() => setStatus('error')}>Fail again</button>
      <button onClick={() => setStatus('success')}>Succeed</button>
    </>
  );
}

function retry() {
  const button = screen.getByRole('button', { name: 'Retry' });
  button.focus();
  fireEvent.click(button);
}

describe('StateMessage', () => {
  it('keeps the focus on the page during a retry and returns it to the button after another failure', () => {
    render(<main tabIndex={-1}><Retryable /></main>);
    expect(document.activeElement).toBe(document.body);
    retry();
    expect(document.activeElement).toBe(screen.getByRole('main'));
    fireEvent.click(screen.getByRole('button', { name: 'Fail again' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
    retry();
    fireEvent.click(screen.getByRole('button', { name: 'Succeed' }));
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('shows a finished queue without an announcement and leaves the focus on the page', () => {
    const done = <StateMessage kind="done" title="All done" message="Nothing new."><button>Start over</button></StateMessage>;
    const failed = <StateMessage kind="error" title="Failed" message="Try later."><button>Retry</button></StateMessage>;
    const { rerender } = render(<main tabIndex={-1}>{failed}</main>);
    screen.getByRole('button', { name: 'Retry' }).focus();
    rerender(<main tabIndex={-1}>Loading</main>);
    rerender(<main tabIndex={-1}>{done}</main>);
    expect(screen.getByRole('heading', { name: 'All done', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('does not take the focus back once the user has moved it', () => {
    render(<main tabIndex={-1}><Retryable /></main>);
    retry();
    screen.getByRole('button', { name: 'Succeed' }).focus();
    screen.getByRole('main').focus();
    fireEvent.click(screen.getByRole('button', { name: 'Fail again' }));
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('uses the heading of a collapsible block as the nearest focus target', () => {
    render(<main tabIndex={-1}><details open><summary>Keys</summary><Retryable /></details></main>);
    retry();
    expect(document.activeElement).toBe(screen.getByText('Keys'));
  });
});
