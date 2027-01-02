/** Parsers title a stream "channel: title"; cards show the channel separately. */
export function getStreamTitle(title: string, channel: string): string {
  const normalizedTitle = title.trim();
  const prefix = new RegExp(`^${escapeRegExp(channel)}\\s*:\\s*`, 'i');
  return normalizedTitle.replace(prefix, '').trim() || normalizedTitle;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
