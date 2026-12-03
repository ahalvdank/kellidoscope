import { useCallback, useEffect, useRef, useState } from "react";
import { loadStateGeo, type StateShapes } from "../../data/segmentation/states";

export type GeoStatus = "idle" | "loading" | "ready" | "error";

export interface StateGeoResult {
  /** The shapes of the state asked for, only when status is "ready"; never another state's. */
  geo: StateShapes | null;
  status: GeoStatus;
  /** Loads the current state again (after an error). */
  retry(): void;
}

/** The outcome of one load, tagged with the state and the request it answers. */
interface Outcome {
  st: string;
  request: number;
  attempt: number;
  geo: StateShapes | null;
}

/**
 * Loads one state's ZIP3 and county shapes on demand. Every load is numbered, and only the outcome of
 * the latest load for the current state is shown, so a late response for a state the user has left (or
 * for an earlier attempt, or an earlier visit to the same state) never replaces the current one.
 * @param st Lowercase USPS code, or null when no state's shapes are needed (the US level).
 * @returns The shapes, the load status and a retry function (stable across renders).
 */
export function useStateGeo(st: string | null): StateGeoResult {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    // Every run takes a new number, the US level included, so no earlier outcome is shown again.
    const request = ++latest.current;
    if (st === null) return;
    let current = true;
    loadStateGeo(st).then(
      (geo) => {
        if (current) setOutcome({ st, request, attempt, geo });
      },
      (error: unknown) => {
        console.warn(`Could not load the map shapes for "${st}":`, error);
        if (current) setOutcome({ st, request, attempt, geo: null });
      },
    );
    return () => {
      current = false;
    };
  }, [st, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  if (st === null) return { geo: null, status: "idle", retry };
  // This render's effect has not run yet, so `latest` may still name the previous load: the state
  // and attempt checks cover a change of state and a retry.
  if (outcome === null || outcome.st !== st || outcome.request !== latest.current || outcome.attempt !== attempt) {
    return { geo: null, status: "loading", retry };
  }
  if (outcome.geo === null) return { geo: null, status: "error", retry };
  return { geo: outcome.geo, status: "ready", retry };
}
