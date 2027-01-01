import { useTranslation } from 'react-i18next';

import { useCopyFeedback } from '../hooks/useCopyFeedback';
import { CopyLabel } from './CopyLabel';
import { CheckIcon, LinkIcon } from './Icons';

export function CopyLinkButton({
  url,
  className,
  compact = false,
  tooltip = false,
}: {
  url: string;
  className: string;
  compact?: boolean;
  tooltip?: boolean;
}) {
  const { t } = useTranslation();
  const { copy, resultFor } = useCopyFeedback();
  const isCopied = resultFor(url) === 'copied';
  const label = t('comments.copyLink');
  const copiedLabel = t('comments.linkCopied');

  return (
    <>
      <button type="button" className={className} aria-label={compact ? label : undefined}
        title={tooltip ? label : undefined} data-copied={isCopied || undefined} onClick={() => void copy(url)}>
        {!compact
          ? <CopyLabel label={<><LinkIcon />{label}</>} copiedLabel={copiedLabel} isCopied={isCopied} />
          : isCopied ? <CheckIcon size={22} /> : <LinkIcon />}
      </button>
      <span className="sr-only" role="status">{isCopied && copiedLabel}</span>
    </>
  );
}
