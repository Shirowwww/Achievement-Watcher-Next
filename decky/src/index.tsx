import { useEffect, useMemo, useRef, useState } from "react";
import { DialogButton, Dropdown, Focusable, Router, TextField, staticClasses } from "@decky/ui";
import { callable, definePlugin } from "@decky/api";
import { FaTrophy, FaThumbtack, FaLock, FaCheck, FaSyncAlt, FaDesktop, FaExternalLinkAlt } from "react-icons/fa";
import { startNotifications } from "./notifications";
import { filterValues, getFilter, selectFilter, type AchievementFilter } from "./filters";

/*
  The Quick Access panel: the achievements of the game being played, or of one picked below, read
  from Achievement Watcher through the plugin's backend. Nothing here changes an achievement.
*/

const PAGE = 20;
const REFRESH_MS = 3000;
const CURRENT = "";

interface Row {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: number;
  pinned: boolean;
  rarity: number | null;
  progress: { current: number; max: number } | null;
  icon: string;
}

interface Snapshot {
  game: { id: string; name: string; unlocked: number; total: number } | null;
  selection: string;
  achievements: Row[];
  total: number;
  labels?: Record<string, unknown>;
}

interface GameChoice {
  id: string;
  name: string;
}

interface Reply {
  ok: boolean;
  error?: string;
  result?: unknown;
}

const request = callable<[method: string, params: Record<string, unknown>], Reply>("request");

// English until AW answers; each snapshot then carries the words in AW's language (watchdog/decky/panel.js).
const ENGLISH: Record<string, string> = {
  openApp: "Open AW Next",
  showOverlay: "Show overlay",
  refresh: "Refresh",
  search: "Search achievements",
  game: "Game",
  currentGame: "Current game",
  all: "All",
  locked: "Locked",
  unlocked: "Unlocked",
  pinned: "Pinned",
  pin: "Pin",
  unpin: "Unpin",
  previous: "Previous",
  next: "Next",
  loading: "Loading...",
  empty: "No achievement matches.",
  noGame: "No game is running. Pick one above.",
};

// Kept while Steam unmounts and reopens the panel, so a reopened panel starts in AW's language.
let labels: Record<string, string> = { ...ENGLISH };

// A string label AW sent replaces the English one; anything else is ignored.
function adoptLabels(sent: unknown): boolean {
  if (!sent || typeof sent !== "object") return false;
  const next = { ...ENGLISH };
  for (const key of Object.keys(ENGLISH)) {
    const value = (sent as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) next[key] = value.slice(0, 200);
  }
  const changed = Object.keys(next).some((key) => next[key] !== labels[key]);
  labels = next;
  return changed;
}

const css = `
.aw-decky{box-sizing:border-box;width:100%;padding:8px 12px 16px;font-size:13px;line-height:1.4}.aw-decky *{box-sizing:border-box}
.aw-decky .aw-title{font-size:16px;font-weight:650;overflow-wrap:anywhere}.aw-decky .aw-meta{font-size:11px;opacity:.75;display:flex;flex-wrap:wrap;gap:4px 9px;margin-top:3px}
.aw-decky .aw-actions,.aw-decky .aw-pages{display:flex;gap:6px;margin:8px 0;align-items:center}.aw-decky .aw-button{min-width:0!important;min-height:32px!important;height:auto!important;padding:5px 8px!important;font-size:12px!important;line-height:1.25!important;flex:1;margin:0!important}
.aw-decky .aw-button svg{vertical-align:-2px;margin-right:5px}.aw-decky .aw-icon-button{flex:0 0 34px}.aw-decky .aw-icon-button svg{margin:0}
.aw-decky .aw-controls{display:grid;gap:7px;margin-bottom:12px}.aw-decky .aw-list{display:flex;flex-direction:column;gap:7px}
.aw-decky .aw-group-title{display:flex;align-items:center;gap:6px;margin:6px 0 2px;font-size:12px;font-weight:650;color:#aebdcb}
.aw-decky .aw-row{padding:9px;border-radius:6px;background:rgba(255,255,255,.045);outline:2px solid transparent;outline-offset:-2px}.aw-decky .aw-focus{background:rgba(255,255,255,.09);outline-color:#67baf0}
.aw-decky .aw-pinned{border-left:3px solid #67baf0}.aw-decky .aw-row-top{display:flex;gap:9px;align-items:flex-start}.aw-decky .aw-fill{min-width:0;flex:1}
.aw-decky .aw-icon{width:40px;height:40px;border-radius:4px;object-fit:cover;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08)}.aw-decky .aw-gray{filter:grayscale(1);opacity:.8}
.aw-decky .aw-name{font-size:14px;font-weight:600;overflow-wrap:anywhere}.aw-decky .aw-description{font-size:12px;margin-top:4px;opacity:.75;overflow-wrap:anywhere}
.aw-decky .aw-pin{flex:0 0 27px!important;min-width:27px!important;width:27px!important;height:27px!important;margin:0!important;padding:3px!important;background:transparent}
.aw-decky .aw-bar{height:3px;background:rgba(255,255,255,.12);border-radius:3px;margin-top:7px;overflow:hidden}.aw-decky .aw-bar>div{height:100%;background:#67baf0}
.aw-decky .aw-error{font-size:12px;color:#edb4a8;margin-bottom:10px;overflow-wrap:anywhere}.aw-decky .aw-empty{opacity:.75;padding:12px 0}.aw-decky .aw-count{font-size:11px;opacity:.65;white-space:nowrap}
`;

const isPicture = (src: string) => /^(?:data:image\/(?:png|jpeg|gif|webp);base64,|https:\/\/)/.test(src);

function Picture({ src, gray }: { src: string; gray: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!src || !isPicture(src) || failed) return <span aria-hidden="true" className="aw-icon"><FaTrophy /></span>;
  return <img className={`aw-icon${gray ? " aw-gray" : ""}`} src={src} alt="" onError={() => setFailed(true)} />;
}

// What Steam runs, for a game this machine does not see running (a non-Steam shortcut, a Proton title).
function runningHint(): Record<string, unknown> | null {
  const app = Router.MainRunningApp;
  return app ? { steamAppId: String(app.appid), name: app.display_name } : null;
}

function rowMeta(row: Row) {
  const parts = [row.unlocked ? labels.unlocked : labels.locked];
  if (row.rarity !== null && Number.isFinite(row.rarity)) parts.push(`${row.rarity.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`);
  if (row.progress && !row.unlocked) parts.push(`${row.progress.current}/${row.progress.max}`);
  return parts.join(" · ");
}

interface RowProps {
  row: Row;
  busy: boolean;
  onPin: (row: Row) => void;
}

function AchievementRow({ row, busy, onPin }: RowProps) {
  const ratio = row.progress ? Math.max(0, Math.min(100, (row.progress.current / Math.max(1, row.progress.max)) * 100)) : 0;
  const pinLabel = row.pinned ? labels.unpin : labels.pin;
  return (
    <Focusable className={`aw-row${row.pinned ? " aw-pinned" : ""}`} focusClassName="aw-focus" flow-children="row"
      onSecondaryActionDescription={row.unlocked ? undefined : pinLabel} onSecondaryButton={() => !row.unlocked && onPin(row)}>
      <div className="aw-row-top">
        <Picture src={row.icon} gray={!row.unlocked} />
        <div className="aw-fill">
          <div className="aw-name">{row.title}</div>
          {row.description && <div className="aw-description">{row.description}</div>}
          <div className="aw-meta">{rowMeta(row)}</div>
          {row.progress && !row.unlocked && <div className="aw-bar"><div style={{ width: `${ratio}%` }} /></div>}
        </div>
        {!row.unlocked && (
          <DialogButton className="aw-pin" disabled={busy} onOKActionDescription={pinLabel} onClick={() => onPin(row)}>
            <FaThumbtack style={{ opacity: row.pinned ? 1 : 0.45 }} />
          </DialogButton>
        )}
      </div>
    </Focusable>
  );
}

function Content() {
  const [state, setState] = useState<Snapshot | null>(null);
  const [games, setGames] = useState<GameChoice[]>([]);
  const [chosen, setChosen] = useState(CURRENT);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AchievementFilter>(getFilter);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [labelsVersion, setLabelsVersion] = useState(0);
  const inFlight = useRef(false);
  const gameId = state?.game?.id;
  // The list follows AW: a panel opened before AW started would keep an empty one.
  const reachable = !!state && !error;

  useEffect(() => {
    if (!reachable) return;
    void request("games", {}).then((reply) => { if (reply.ok && Array.isArray(reply.result)) setGames(reply.result as GameChoice[]); }).catch(() => {});
  }, [revision, reachable]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      try {
        const reply = await request("snapshot", { game: chosen, running: runningHint(), search, filter, offset: page * PAGE, limit: PAGE });
        if (stopped) return;
        if (!reply.ok) throw new Error(reply.error || "Achievement Watcher is not reachable.");
        const next = reply.result as Snapshot;
        if (adoptLabels(next.labels)) setLabelsVersion((value) => value + 1);
        setState(next);
        if (page && page * PAGE >= next.total) setPage(Math.max(0, Math.ceil(next.total / PAGE) - 1));
        setError("");
      } catch (failure) {
        if (!stopped) setError(failure instanceof Error ? failure.message : String(failure));
      } finally {
        if (!stopped) timer = setTimeout(refresh, REFRESH_MS);
      }
    };
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [chosen, search, filter, page, revision]);

  const command = async (method: string, params: Record<string, unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const reply = await request(method, params);
      if (!reply.ok) throw new Error(reply.error || "Achievement Watcher is not reachable.");
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const gameOptions = useMemo(() => [{ data: CURRENT, label: labels.currentGame }, ...games.map((game) => ({ data: game.id, label: game.name }))], [games, labelsVersion]);
  const filterOptions = filterValues.map((value) => ({ data: value, label: labels[value] }));
  const rows = state?.achievements || [];
  const groups = [
    { key: "unlocked", rows: rows.filter((row) => row.unlocked) },
    { key: "locked", rows: rows.filter((row) => !row.unlocked) },
  ].filter((group) => group.rows.length > 0);
  const total = state?.total || 0;
  const pin = (row: Row) => { if (gameId && !busy) void command("pin", { appid: gameId, name: row.id, pinned: !row.pinned }); };

  return (
    <Focusable className="aw-decky" flow-children="column">
      <style>{css}</style>
      <div className="aw-title">{state?.game?.name || "Achievement Watcher"}</div>
      {state?.game && <div className="aw-meta"><span>{state.game.unlocked}/{state.game.total}</span></div>}
      <Focusable className="aw-actions" flow-children="row">
        <DialogButton className="aw-button" disabled={busy} onClick={() => void command("open-app", { appid: gameId || "" })}><FaExternalLinkAlt />{labels.openApp}</DialogButton>
        <DialogButton className="aw-button" disabled={busy || !!error} onClick={() => void command("open-overlay", { appid: gameId || "" })}><FaDesktop />{labels.showOverlay}</DialogButton>
        <DialogButton className="aw-button aw-icon-button" onOKActionDescription={labels.refresh} onClick={() => setRevision((value) => value + 1)}><FaSyncAlt /></DialogButton>
      </Focusable>
      {error && <div className="aw-error" role="status">{error}</div>}
      <div className="aw-controls">
        <Dropdown menuLabel={labels.game} strDefaultLabel={labels.currentGame} selectedOption={chosen} rgOptions={gameOptions}
          onChange={(option) => { setChosen(String(option.data)); setPage(0); }} />
        <TextField label={labels.search} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        <Dropdown menuLabel={labels[filter]} strDefaultLabel={labels[filter]} selectedOption={filter} rgOptions={filterOptions}
          onChange={(option) => { const next = selectFilter(option); if (next !== undefined) { setFilter(next); setPage(0); } }} />
      </div>
      {!state && !error && <div className="aw-empty">{labels.loading}</div>}
      {state && !state.game && <div className="aw-empty">{labels.noGame}</div>}
      {state?.game && (
        <>
          <Focusable className="aw-list" flow-children="column">
            {groups.map((group) => (
              <Focusable key={group.key} flow-children="column" className="aw-list" role="group" aria-label={labels[group.key]}>
                <div className="aw-group-title">{group.key === "unlocked" ? <FaCheck aria-hidden="true" /> : <FaLock aria-hidden="true" />}{labels[group.key]}</div>
                {group.rows.map((row) => <AchievementRow key={`${gameId}:${row.id}`} row={row} busy={busy} onPin={pin} />)}
              </Focusable>
            ))}
          </Focusable>
          {rows.length === 0 && <div className="aw-empty">{labels.empty}</div>}
          <Focusable className="aw-pages" flow-children="row">
            <DialogButton className="aw-button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>{labels.previous}</DialogButton>
            <span className="aw-count">{Math.min(page * PAGE + 1, total)}-{Math.min((page + 1) * PAGE, total)} / {total}</span>
            <DialogButton className="aw-button" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((value) => value + 1)}>{labels.next}</DialogButton>
          </Focusable>
        </>
      )}
    </Focusable>
  );
}

export default definePlugin(() => {
  const stopNotifications = startNotifications();
  return {
    name: "Achievement Watcher",
    titleView: <div className={staticClasses.Title}>Achievement Watcher</div>,
    content: <Content />,
    icon: <FaTrophy />,
    onDismount: stopNotifications,
  };
});
