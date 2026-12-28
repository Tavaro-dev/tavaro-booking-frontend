"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULTS, type Settings } from "@/lib/settings";

const Shared = createContext<Settings>(DEFAULTS);

/** Gives the page the settings its server read. Saving one draws the page again with the new ones. */
export const TeamSettings = ({ value, children }: { value: Settings; children: ReactNode }) => <Shared value={value}>{children}</Shared>;
export const useSettings = () => useContext(Shared);
