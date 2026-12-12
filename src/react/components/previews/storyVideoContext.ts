import { createContext } from 'react';
import type { TakeStoryVideo } from '../../services/storyVideoPrefetch';

export const StoryVideoContext = createContext<TakeStoryVideo | undefined>(undefined);
