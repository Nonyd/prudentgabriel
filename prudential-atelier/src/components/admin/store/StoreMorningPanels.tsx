import { formatQty } from "@/lib/store/qty";
import { LOW_COVER_DAYS, type IssuedChart, type LowItem } from "@/lib/store/morning-stats";

const num = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 1 });

export function IssuedBars({ chart }: { chart: IssuedChart }) {
  const title = `${chart.isFabric ? "Fabric issued" : "Issued"}, last ${chart.days.length} days (${chart.unitLabel})`;
  const max = Math.max(...chart.days.map((d) => d.qty), 0);
  const empty = max <= 0;

  return (
    <section className="calm-ops-card min-w-0" aria-labelledby="store-issued">
      <h2 id="store-issued" className="calm-ops-h2">
        {title}
      </h2>
      {empty ? (
        <p className="calm-bars-empty">
          {chart.isFabric ? "No fabric has" : "Nothing has"} left the store in these {chart.days.length} days. Issues
          recorded in the issue book show here.
        </p>
      ) : (
        <>
          <div className="calm-bars-scroll" tabIndex={0} role="region" aria-label={`${title}, chart`}>
            <div className="calm-bars-plot" aria-hidden="true">
              {chart.days.map((d, i) => (
                <div
                  key={d.key}
                  className="calm-bars-col"
                  title={`${d.weekday} ${d.label}: ${num(d.qty)} ${chart.unitLabel}`}
                >
                  <span className="calm-bars-value">{num(d.qty)}</span>
                  <span
                    className="calm-bars-bar"
                    data-zero={d.qty === 0 ? "" : undefined}
                    style={{ "--calm-bar": d.qty / max, animationDelay: `${i * 0.03}s` } as React.CSSProperties}
                  />
                  <span className="calm-bars-day">
                    {d.weekday}
                    <br />
                    {Number(d.key.slice(8))}
                  </span>
                </div>
              ))}
            </div>
            {/* Wrapped: a table ignores the 1px height and would make the chart scroll. */}
            <div className="sr-only">
              <table>
                <caption>{title}</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Issued ({chart.unitLabel})</th>
                  </tr>
                </thead>
                <tbody>
                  {chart.days.map((d) => (
                    <tr key={d.key}>
                      <th scope="row">
                        {d.weekday} {d.label}
                      </th>
                      <td>{num(d.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 font-sans text-13px text-text-mid">
            {num(chart.total)} {chart.unitLabel} in all. Returns are not taken off.
            {chart.otherUnitIssues > 0
              ? ` ${chart.otherUnitIssues} ${chart.otherUnitIssues === 1 ? "issue" : "issues"} in other units not counted.`
              : ""}
          </p>
        </>
      )}
    </section>
  );
}

function daysText(days: number): string {
  if (days <= 0) return "None left";
  if (days < 1) return "Less than a day left";
  const n = Math.floor(days);
  return `About ${n} ${n === 1 ? "day" : "days"} left`;
}

export function RunningLow({ items }: { items: LowItem[] }) {
  return (
    <section className="calm-ops-card min-w-0" aria-labelledby="store-low">
      <h2 id="store-low" className="calm-ops-h2">
        Running low
      </h2>
      <p className="mt-1 font-sans text-13px text-text-mid">
        Issued in the last 30 days, with less than {LOW_COVER_DAYS} days left on the shelf at that rate.
      </p>
      {items.length === 0 ? (
        <p className="calm-bars-empty">Nothing in use is running low.</p>
      ) : (
        <ul className="calm-bars-low">
          {items.map((i) => (
            <li key={i.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm text-ink">
                <span className="min-w-0 break-words">{i.name}</span>
                <span className="shrink-0 font-medium tabular-nums">{formatQty(i.onHand, i.unit)}</span>
              </div>
              <div className="calm-ops-meter mt-1.5" data-tone={i.daysLeft <= 0 ? "wine" : "gold"} aria-hidden="true">
                <span style={{ width: `${Math.max(2, (i.daysLeft / LOW_COVER_DAYS) * 100)}%` }} />
              </div>
              <p className="mt-1 text-13px text-text-mid">
                {daysText(i.daysLeft)}. {formatQty(i.issued, i.unit)} issued in 30 days
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
