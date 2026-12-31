// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { PageErrorBoundary } from './PageErrorBoundary';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Page({ broken }: { broken: boolean }) {
  if (broken) throw new Error('broken page');
  return <p>Page</p>;
}

it('shows the fallback until the user opens another page', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const page = (pathname: string, broken: boolean) => (
    <PageErrorBoundary pathname={pathname} fallback={<p>Failed</p>}><Page broken={broken} /></PageErrorBoundary>
  );
  const { rerender } = render(page('/live', true));
  expect(screen.getByText('Failed')).toBeTruthy();
  rerender(page('/live', false));
  expect(screen.getByText('Failed')).toBeTruthy();
  rerender(page('/settings', false));
  expect(screen.getByText('Page')).toBeTruthy();
});
