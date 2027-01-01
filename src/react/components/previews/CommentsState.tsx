import { useTranslation } from 'react-i18next';

import { CommentsShape, ExternalLinkMark } from '../Icons';
import { StateMessage } from '../StateMessage';
import '../../../styles/comments-state.css';

export function CommentsError({ id, onRetry }: { id?: string; onRetry: () => void }) {
  const { t } = useTranslation();

  return (
    <div id={id} className="comments-state">
      <StateMessage kind="error" compact headingLevel={3} title={t('comments.loadError')} message={t('app.loadErrorHint')}>
        <button type="button" className="ui-button--secondary" onClick={onRetry}>{t('live.tryAgain')}</button>
      </StateMessage>
    </div>
  );
}

export function CommentsEmpty({ as: Element = 'div', id, link, linkLabel }: {
  as?: 'div' | 'li';
  id?: string;
  link: string;
  linkLabel: string;
}) {
  const { t } = useTranslation();

  return (
    <Element id={id} className="comments-state">
      <StateMessage kind="empty" compact headingLevel={3} title={t('comments.none')} message={t('comments.noneHint')}
        icon={<CommentsShape />}>
        <a className="comments-state__link" href={link} target="_blank" rel="noreferrer">
          {linkLabel}<ExternalLinkMark />
        </a>
      </StateMessage>
    </Element>
  );
}
