import type { OpenGraphPreview } from './previewContracts.js';
import { isOpenGraphProviderData } from './providerData.js';
import { isNullableString, isRecord } from './valueGuards.js';

export function isOpenGraphPreview(value: unknown): value is OpenGraphPreview {
  if (!isRecord(value)) return false;
  const object = value;

  return typeof object.url === 'string'
    && [object.title, object.description, object.image, object.video, object.siteName, object.type]
      .every(isNullableString)
    && (object.releaseDate === undefined || isNullableString(object.releaseDate))
    && (object.spotifyTrackIds === undefined || (Array.isArray(object.spotifyTrackIds)
      && object.spotifyTrackIds.every(id => typeof id === 'string' && /^[A-Za-z0-9]{22}$/.test(id))))
    && isOpenGraphProviderData(object.providerData);
}
