import { useEffect, useRef } from "react";
import { addEventListener, removeEventListener, callable, toaster } from "@decky/api";
import { acceptNotice, createSeen, toastContent, type Notice, type ToastContent } from "./notices";

const frontend = callable<[session: string, active?: boolean], unknown>("frontend");
const acknowledgement = callable<[session: string, id: string, stage: string], unknown>("acknowledgement");
const HEARTBEAT_MS = 2000;
const RENDER_TRIES = 120;
const PLATINUM = "#a7d9f5";
const BAR = "#67baf0";

interface BodyProps {
  id: string;
  content: ToastContent;
  rendered: () => void;
}

// Reports the popup once it is really on screen; the same body mounted in the history does not count.
function Body({ id, content, rendered }: BodyProps) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    let tries = 0;
    const check = () => {
      const element = node.current;
      const box = element?.getBoundingClientRect();
      let visible = Boolean(element?.closest(".DeckyGamepadUIPopupToast") && box && box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight);
      for (let parent: HTMLElement | null = element; visible && parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) <= 0.01) visible = false;
      }
      if (visible) rendered();
      else if (++tries < RENDER_TRIES) frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [id]);
  // Platinum keeps its own colour; a chosen accent marks the other toasts with the same border.
  const border = content.platinum ? PLATINUM : content.accent;
  return (
    <div ref={node} style={border ? { borderLeft: `3px solid ${border}`, paddingLeft: 8 } : undefined}>
      {content.lines.map((line, index) => (
        <div key={index} style={index === 0 ? undefined : { opacity: 0.85 }}>{line}</div>
      ))}
      {content.progress !== null && (
        <div style={{ height: 3, marginTop: 4, background: "rgba(255,255,255,.15)", borderRadius: 2 }}>
          <div style={{ width: `${content.progress}%`, height: "100%", background: border || BAR, borderRadius: 2 }} />
        </div>
      )}
      {content.meta && <div style={{ opacity: 0.7, fontSize: "0.9em" }}>{content.meta}</div>}
    </div>
  );
}

function show(notice: Notice, ack: (id: string, stage: string) => void) {
  const content = toastContent(notice);
  let rendered = false;
  try {
    toaster.toast({
      title: content.title,
      body: <Body id={notice.id} content={content} rendered={() => { if (!rendered) { rendered = true; ack(notice.id, "popup-rendered"); } }} />,
      logo: content.icon ? <img src={content.icon} style={{ width: 48, height: 48, objectFit: "contain" }} /> : undefined,
      duration: content.duration,
      expiration: 120000,
      playSound: content.playSound,
      onClick: () => ack(notice.id, "clicked"),
    });
    ack(notice.id, "submitted");
  } catch {
    ack(notice.id, "failed");
  }
}

// Holds the lease and shows what AW sends, whether or not the Quick Access panel is open.
export function startNotifications(): () => void {
  const session = crypto.randomUUID();
  const seen = createSeen();
  let stopped = false;
  let beating = false;
  const ack = (id: string, stage: string) => {
    if (!stopped) void acknowledgement(session, id, stage).catch(() => {});
  };
  const listener = addEventListener<[unknown]>("aw_notification", (raw) => {
    const notice = stopped ? null : acceptNotice(seen, raw, Date.now());
    if (notice) show(notice, ack);
  });
  const heartbeat = async () => {
    if (stopped || beating) return;
    beating = true;
    try {
      await frontend(session, true);
    } catch {
      // AW not running yet: the next beat tries again.
    } finally {
      beating = false;
    }
  };
  void heartbeat();
  const timer = setInterval(() => void heartbeat(), HEARTBEAT_MS);
  return () => {
    stopped = true;
    clearInterval(timer);
    removeEventListener("aw_notification", listener);
    void frontend(session, false).catch(() => {});
  };
}
