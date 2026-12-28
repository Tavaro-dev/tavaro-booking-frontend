import { cache } from "react";
import { getSettings } from "@tavaro/core/organizer";
import { settingsOf } from "./settings";

/** What the team set for every event. */
export const teamSettings = cache(async () => settingsOf(await getSettings()));
