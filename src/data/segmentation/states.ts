import oh from "./geo/oh.json";
import ga from "./geo/ga.json";
import pa from "./geo/pa.json";

export type StateId = string;

export interface StateGeo {
  stateId: StateId;
  viewBox: string;
  regions: { zip3: string; d: string }[];
}

const GEOS: StateGeo[] = [oh, ga, pa];

export const STATES: { id: StateId; name: string; viewBox: string }[] = [
  { id: "oh", name: "Ohio", viewBox: oh.viewBox },
  { id: "ga", name: "Georgia", viewBox: ga.viewBox },
  { id: "pa", name: "Pennsylvania", viewBox: pa.viewBox },
];

/** Returns the ZIP3 map shapes for a state; throws on an unknown id. */
export function getGeo(id: StateId): StateGeo {
  const geo = GEOS.find((g) => g.stateId === id);
  if (!geo) throw new Error(`No geometry for state "${id}"`);
  return geo;
}
