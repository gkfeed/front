import { useTranslation } from 'react-i18next';

import { useCopyFeedback } from '../hooks/useCopyFeedback';
import { CheckIcon, LinkIcon } from './Icons';

export function CopyLinkButton({
  url,
  className,
  tooltip = false,
}: {
  url: string;
  className: string;
  tooltip?: boolean;
}) {
  const { t } = useTranslation();
  const { copy, resultFor } = useCopyFeedback();
  const isCopied = resultFor(url) === 'copied';
  const label = t('comments.copyLink');

  return (
    <>
      <button type="button" className={className} aria-label={label}
        title={tooltip ? label : undefined} data-copied={isCopied || undefined} onClick={() => void copy(url)}>
        {isCopied ? <CheckIcon size={22} /> : <LinkIcon />}
      </button>
      <span className="sr-only" role="status">{isCopied && t('comments.linkCopied')}</span>
    </>
  );
}
