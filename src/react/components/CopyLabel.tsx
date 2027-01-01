import type { ReactNode } from 'react';

import { CheckIcon } from './Icons';

/** Shows the success text over the usual label, which keeps the button's width and name. */
export function CopyLabel({ label, copiedLabel, isCopied }: {
  label: ReactNode;
  copiedLabel: string;
  isCopied: boolean;
}) {
  return (
    <span className="copy-label">
      <span className={isCopied ? 'copy-label__hidden' : undefined}>{label}</span>
      {isCopied && (
        <span className="copy-label__copied" aria-hidden="true">
          <CheckIcon />
          {copiedLabel}
        </span>
      )}
    </span>
  );
}
