import { STATE_LIST } from "../../data/segmentation/states";
import { countyName, parent, type Place } from "../../lib/segmentation/places";

interface Props {
  /** The current place; the trail runs from the United States down to it. */
  place: Place;
  /** Called with an ancestor place when its crumb is chosen. */
  onSelect: (place: Place) => void;
}

const STATE_NAMES = new Map(STATE_LIST.map((s) => [s.st, s.name]));

/** The short name of one level, for a crumb: "United States", "Texas", "ZIP3 750", "Travis County". */
export function crumbName(place: Place): string {
  switch (place.level) {
    case "us":
      return "United States";
    case "state":
      return STATE_NAMES.get(place.st) ?? place.st;
    case "zip3":
      return `ZIP3 ${place.zip3}`;
    case "county":
      return countyName(place.county);
  }
}

const crumbKey = (place: Place): string => {
  switch (place.level) {
    case "us":
      return "us";
    case "state":
      return place.st;
    case "zip3":
      return `${place.st}-${place.zip3}`;
    case "county":
      return `${place.st}-${place.county}`;
  }
};

/** The way back up the map: each ancestor is a button; the current place is plain text. */
export default function Breadcrumb({ place, onSelect }: Props): JSX.Element {
  const trail: Place[] = [];
  for (let p: Place | null = place; p !== null; p = parent(p)) trail.unshift(p);
  return (
    <nav aria-label="Map level" className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1">
        {trail.map((p, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={crumbKey(p)} className="flex items-center gap-1">
              {last ? (
                <span aria-current="location" className="font-medium text-slate-900">
                  {crumbName(p)}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSelect(p)}
                    className="rounded text-green-800 underline underline-offset-2 hover:text-green-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700"
                  >
                    {crumbName(p)}
                  </button>
                  <span aria-hidden="true" className="text-slate-400">
                    ›
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
