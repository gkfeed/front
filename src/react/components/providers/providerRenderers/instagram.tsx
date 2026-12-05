import { useTranslation } from 'react-i18next';

import { InstagramIcon } from '../../Icons';
import { FeedItemMedia } from '../../previews/FeedItemMedia';
import { MediaError, MediaWarningIcon } from '../../previews/MediaError';
import type { FeedItemCardProviderRendererProps } from './common';

export function InstagramPreview(props: FeedItemCardProviderRendererProps) {
  const { facts, localizedPreview, displayHostname } = props;
  if (!localizedPreview) {
    return <InstagramMediaError url={facts.preview?.src ?? facts.item.link} />;
  }

  return (
    <FeedItemMedia
      href={facts.item.link}
      hostname={facts.item.title || displayHostname}
      preview={localizedPreview}
      isShortVideo
      isTikTok={false}
      hltvImageScore={facts.hltvImageScore}
      onPreviewError={facts.onPreviewError}
      overlay={<InstagramIdentity {...props} />}
    />
  );
}

function InstagramMediaError({ url }: { url: string }) {
  const { t } = useTranslation();

  return (
    <div className="reader-card__preview reader-card__preview--short-video reader-card__preview--instagram">
      <MediaError title={t('preview.mediaUnavailable')} description={t('preview.mediaError')} icon={<MediaWarningIcon />}>
        <a className="reader-card__media-error-url" href={url} target="_blank" rel="noreferrer">
          {url}
        </a>
      </MediaError>
    </div>
  );
}

export function InstagramIdentity({ facts }: FeedItemCardProviderRendererProps) {
  const username = facts.item.title.replace(/^inst:\s*/i, '').trim() || 'Instagram';
  return (
    <div className="reader-card__short-video-identity">
      <span className="reader-card__short-video-logo"><InstagramIcon /></span>
      <span>{username}</span>
    </div>
  );
}
