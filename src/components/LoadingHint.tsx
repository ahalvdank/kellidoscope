// A visible notice that is part of an island's server markup and disappears once the island mounts.
// If the island's script never runs (blocked, failed, slow), the reader is told why the controls are
// inert instead of facing a silent frame. Client and server first renders match, so there is no
// hydration mismatch: only the post-mount effect removes the text. The paragraph itself stays, with
// one line of height reserved, so removing the text does not shift the controls on wide screens.
import { useEffect, useState } from "react";

export const LOADING_HINT = "The interactive controls are loading. If they do not respond, the table shows the default view.";

/** A paragraph showing LOADING_HINT until the component has mounted in the browser, then empty. */
export default function LoadingHint(): JSX.Element {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <p data-loading-hint className="min-h-[1rem] text-xs text-slate-700">
      {mounted ? null : LOADING_HINT}
    </p>
  );
}
