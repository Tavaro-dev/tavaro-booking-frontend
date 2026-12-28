"use client";

import { createContext, useContext, type ReactNode } from "react";
import { FEE, type FeeRate } from "@tavaro/core/offer";
import type { Power } from "@tavaro/core/rules";

type Me = { admin?: boolean; blocked?: Power[]; fee?: FeeRate };
const Shared = createContext<Me>({});

/** Who is signed in, for what a page shows them. The booking system checks again. */
export const MeProvider = ({ value, children }: { value: Me; children: ReactNode }) => <Shared value={value}>{children}</Shared>;
export const useCan = (power: Power) => !useContext(Shared).blocked?.includes(power);
export const useAdmin = () => !!useContext(Shared).admin;
export const useFee = () => useContext(Shared).fee ?? FEE;
