import { readStored, writeStored } from '../platform/storage';
import { randomId } from './randomId';

const subjects = new Map<string, string>();

export function getRecommendationSubjectId(username: string): string {
  let subjectId = subjects.get(username);
  if (!subjectId) {
    const key = `gkfeed.recommendation-subject.v1:${encodeURIComponent(username)}`;
    subjectId = readStored(key) || randomId();
    writeStored(key, subjectId);
    subjects.set(username, subjectId);
  }
  return subjectId;
}
