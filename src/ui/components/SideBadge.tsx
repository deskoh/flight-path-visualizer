import type { Analysis } from '../../model/analysis';
import { approxHours } from '../../time/tz';

export function SideBadge({ analysis }: { analysis: Analysis }) {
  if (!analysis.best) return <span class="badge none">No side sun</span>;
  if (analysis.mixed)
    return (
      <span class="badge mixed">
        L {approxHours(analysis.minutes.left)} · R {approxHours(analysis.minutes.right)}
      </span>
    );
  return (
    <span class={`badge ${analysis.best}`}>
      {analysis.best === 'right' ? 'Right' : 'Left'} · {approxHours(analysis.bestMinutes)}
    </span>
  );
}
