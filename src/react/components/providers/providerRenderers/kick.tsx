import { getStreamTitle } from '../../../domain/streamTitle';
import { KickPreview } from '../../previews/KickPreview';
import type { ProviderRendererProps } from './common';

export function KickVideoPreview({ facts, localizedPreview }: ProviderRendererProps<'kick'>) {
  return <KickPreview channel={facts.channel} preview={localizedPreview} onPreviewError={facts.onPreviewError} />;
}

export function KickCopy({ facts }: ProviderRendererProps<'kick'>) {
  return (
    <div className="reader-card__copy reader-card__copy--player">
      <h2 className="reader-card__title">{getStreamTitle(facts.item.title, facts.channel)}</h2>
      <p className="reader-card__channel">{facts.channel}</p>
    </div>
  );
}
