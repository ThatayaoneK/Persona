import type { PropsWithChildren } from "react";

/** Only browsers have tabs. See TabGate.web.tsx. */
export function TabGate({ children }: PropsWithChildren) { return children; }
