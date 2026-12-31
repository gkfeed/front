/** A placeholder for a line of text. It is as tall as the line it stands for. */
export function SkeletonText({ width }: { width: string }) {
  return <span className="ui-skeleton ui-skeleton--text" style={{ width }}>&nbsp;</span>;
}
