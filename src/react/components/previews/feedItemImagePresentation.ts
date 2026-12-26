import type { CSSProperties } from 'react';

import { isLikelyVkFeedPlaceholder } from './vkFeedPlaceholder';

export type ImagePresentationProfile = 'standard' | 'vk';
export type ImageOrientation = 'portrait' | 'landscape' | 'square';

export type ImagePresentationMetrics = {
  src: string;
  aspectRatio: number;
  orientation: ImageOrientation;
};

export type ImagePresentationFacts = {
  orientation: ImageOrientation | undefined;
  isPlaceholder: boolean;
  style: CSSProperties;
  usesImageSurface: boolean;
};

const radius = 'var(--reader-image-radius, 22px)';
const opposite = `calc(100% - ${radius})`;
const center = `calc(100% - 2 * ${radius})`;
const edge = `#000 calc(${radius} - 0.5px), transparent ${radius}`;
const roundedImageMask = [
  `linear-gradient(#000 0 0) center / 100% ${center} no-repeat`,
  `linear-gradient(#000 0 0) center / ${center} 100% no-repeat`,
  `radial-gradient(circle at ${radius} ${radius}, ${edge}) top left / 50% 50% no-repeat`,
  `radial-gradient(circle at ${opposite} ${radius}, ${edge}) top right / 50% 50% no-repeat`,
  `radial-gradient(circle at ${radius} ${opposite}, ${edge}) bottom left / 50% 50% no-repeat`,
  `radial-gradient(circle at ${opposite} ${opposite}, ${edge}) bottom right / 50% 50% no-repeat`,
].join(', ');

export const imageClippingStyle: CSSProperties = {
  overflow: 'hidden',
  borderRadius: radius,
  clipPath: `inset(0 round ${radius})`,
  WebkitMask: roundedImageMask,
  mask: roundedImageMask,
  contain: 'paint',
};

export function readImagePresentationMetrics(
  image: Pick<HTMLImageElement, 'naturalHeight' | 'naturalWidth'>,
  src: string,
): ImagePresentationMetrics | null {
  const { naturalHeight, naturalWidth } = image;
  if (naturalHeight <= 0 || naturalWidth <= 0) return null;

  return {
    src,
    aspectRatio: naturalWidth / naturalHeight,
    orientation: naturalWidth === naturalHeight
      ? 'square'
      : naturalWidth > naturalHeight ? 'landscape' : 'portrait',
  };
}

export function createImagePresentationFacts(
  profile: ImagePresentationProfile,
  metrics: ImagePresentationMetrics | null,
): ImagePresentationFacts {
  return {
    orientation: metrics?.orientation,
    isPlaceholder: profile === 'vk'
      && metrics !== null
      && isLikelyVkFeedPlaceholder(metrics.aspectRatio),
    usesImageSurface: profile === 'vk',
    style: {
      ...imageClippingStyle,
      ...(metrics ? {
        '--reader-media-aspect-ratio': metrics.aspectRatio,
      } as CSSProperties : {}),
    },
  };
}
