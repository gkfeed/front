// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReviewDecisionButtons } from './ReaderReviewActions';

afterEach(cleanup);

describe('ReviewDecisionButtons', () => {
  it.each([
    { compact: true, size: '26', strokeWidth: '2.3', keep: 'Keep item', remove: 'Delete item' },
    { compact: false, size: '19', strokeWidth: '2', keep: 'Keep', remove: 'Delete' },
  ])('draws $size px icons that activate their button when compact is $compact', ({ compact, size, strokeWidth, keep, remove }) => {
    const onKeep = vi.fn();
    const onDelete = vi.fn();
    render(<ReviewDecisionButtons compact={compact} isDeleting={false} onKeep={onKeep} onDelete={onDelete} />);

    for (const [name, handler] of [[keep, onKeep], [remove, onDelete]] as const) {
      const button = screen.getByRole('button', { name });
      const icon = button.querySelector('svg')!;
      expect(icon.getAttribute('width')).toBe(size);
      expect(icon.getAttribute('height')).toBe(size);
      expect(icon.getAttribute('stroke-width')).toBe(strokeWidth);
      expect(icon.getAttribute('stroke')).toBe('currentColor');
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(button.textContent).toBe(compact ? '' : name);
      fireEvent.click(icon);
      expect(handler).toHaveBeenCalledOnce();
    }
  });

  it('keeps compact labels and icons while deletion is pending', () => {
    render(<ReviewDecisionButtons compact isDeleting onKeep={vi.fn()} onDelete={vi.fn()} />);

    const buttons = screen.getAllByRole<HTMLButtonElement>('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Keep item', 'Deleting item']);
    expect(buttons.every((button) => button.disabled && button.querySelector('svg'))).toBe(true);
  });
});
