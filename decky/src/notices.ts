/*
  Notices from AW's bridge, checked before Steam is asked to show them. Pure: no Decky import, so
  the app's test suite loads this file as it is.
*/

export const STALE_MS = 15000;
export const MAX_SEEN = 512;
const IMAGE = /^(?:data:image\/(?:png|jpeg|gif|webp);base64,|https:\/\/)/;
const COLOUR = /^#[0-9a-f]{6}$/i;

export type NoticeKind = "achievement" | "progress" | "playtime" | "platinum";

export interface Notice {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  game: string;
  icon: string;
  progress: { percent: number; label: string } | null;
  rarity: number | null;
  platinum: boolean;
  steamSound: boolean;
  duration: number;
  eventAt: number;
  // Sent by AW from its Decky toast settings; an older AW sends none and the defaults apply.
  accent?: string;
  showRarity?: boolean;
  showProgress?: boolean;
}

export interface ToastContent {
  title: string;
  // Steam's two-line toast: the description, then everything short, the game last since the end is cut.
  description: string;
  details: string;
  icon: string | null;
  progress: number | null;
  platinum: boolean;
  accent: string | null;
  playSound: boolean;
  duration: number;
}

// Ids already shown, oldest first; one Steam toast per notice even if the backend sends it twice.
export function createSeen(): Map<string, number> {
  return new Map<string, number>();
}

export function acceptNotice(seen: Map<string, number>, raw: unknown, now: number): Notice | null {
  if (!raw || typeof raw !== "object") return null;
  const notice = raw as Notice;
  if (typeof notice.id !== "string" || !notice.id || typeof notice.title !== "string") return null;
  if (!Number.isFinite(notice.eventAt) || now - notice.eventAt > STALE_MS) return null;
  if (seen.has(notice.id)) return null;
  seen.set(notice.id, now);
  while (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value as string);
  return notice;
}

function rarityText(rarity: number | null): string {
  if (rarity === null || !Number.isFinite(rarity)) return "";
  return `${rarity.toLocaleString(undefined, { maximumFractionDigits: rarity < 1 ? 2 : 1 })}%`;
}

export function toastContent(notice: Notice): ToastContent {
  const [description = "", ...rest] = String(notice.body || "").split("\n").filter(Boolean);
  const count = notice.progress ? notice.progress.label : "";
  const rarity = notice.showRarity === false ? "" : rarityText(notice.rarity);
  const game = description === notice.game || rest.includes(notice.game) ? "" : notice.game;
  const percent = notice.progress && notice.showProgress !== false ? Number(notice.progress.percent) : NaN;
  return {
    title: notice.title,
    description,
    details: [count, rarity, ...rest, game].filter(Boolean).join(" · "),
    icon: typeof notice.icon === "string" && IMAGE.test(notice.icon) ? notice.icon : null,
    progress: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null,
    platinum: notice.platinum === true,
    accent: typeof notice.accent === "string" && COLOUR.test(notice.accent) ? notice.accent : null,
    playSound: notice.steamSound === true,
    duration: Math.max(1000, Math.min(60000, Number(notice.duration) || 5000)),
  };
}
