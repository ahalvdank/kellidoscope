// The map's values as a real table, inside a collapsed <details>, so keyboard and screen-reader users
// can read every ZIP3's value (the map itself only exposes them in hover titles).

interface Props {
  /** One entry per ZIP3; null means no data. Shown sorted by ZIP3. */
  values: { zip3: string; value: number | null }[];
  /** Formats a value exactly as the map legend does. */
  format: (value: number) => string;
  /** What the values are, as in the legend title, for example "Revenue". */
  valueLabel: string;
  /** Table caption: what, where and when. */
  caption: string;
}

/** Collapsed "Map values by ZIP3" table: one row per region, "no data" for nulls. */
export default function ZipValuesTable({ values, format, valueLabel, caption }: Props): JSX.Element {
  const rows = [...values].sort((a, b) => a.zip3.localeCompare(b.zip3));
  return (
    <details className="rounded border border-slate-200 p-2">
      <summary className="cursor-pointer text-xs font-medium text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">
        Map values by ZIP3
      </summary>
      <div className="mt-2 max-h-80 max-w-full overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="mb-1 text-left text-xs text-slate-700">{caption}</caption>
          <thead>
            <tr className="border-b border-slate-300 text-slate-700">
              <th scope="col" className="px-2 py-1 font-medium">
                ZIP3
              </th>
              <th scope="col" className="px-2 py-1 font-medium">
                {valueLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ zip3, value }) => (
              <tr key={zip3} className="border-b border-slate-100">
                <th scope="row" className="px-2 py-0.5 font-mono font-normal">
                  {zip3}
                </th>
                <td className="px-2 py-0.5 font-mono">{value === null ? "no data" : format(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
