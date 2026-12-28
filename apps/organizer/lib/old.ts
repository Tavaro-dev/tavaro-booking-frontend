import * as org from "@tavaro/core/organizer";
import { OrderError } from "@tavaro/core/orders";
import { openDraft } from "./draft";
import { newProfile, settingsOf } from "./settings";

const parsed = (text: string) => { try { return text ? JSON.parse(text) : null; } catch { return null; } };

/** Stores what a browser kept from before. What the team has stored already wins. */
export async function moveOld(admin: boolean, settingsText: string, draftText: string) {
  const old = parsed(settingsText);
  const draft = parsed(draftText);
  const stored = await org.getSettings();
  if (old) {
    const mine = settingsOf(old);
    const have = settingsOf(stored).profiles;
    if (!stored && admin) await org.changeSettings({ org: mine.org, refunds: mine.refunds, coverFee: mine.coverFee, tax: { ...mine.tax, ...(!old.tax && draft?.options?.tax) }, readySeen: mine.readySeen });
    for (const p of mine.profiles) {
      if (stored && have.some((x) => x.id === p.id || x.name.toLowerCase() === p.name.toLowerCase())) continue;
      await org.changeSettings({ saveProfile: { ...newProfile(), ...p } }).catch((e) => { if (!(e instanceof OrderError)) throw e; });
    }
    if (!stored) await org.changeSettings({ main: mine.main });
  }
  if (draft && (draft.title?.trim() || draft.startDate || draft.dates?.length)) {
    const { cover, ...data } = openDraft(draft);
    if (!data.pub.site || !(await org.getDraft({ event: data.pub.site }))) await org.saveDraft({ data: JSON.stringify(data), cover });
  }
}
