/*
  Steam draws a locked achievement with a grey icon of its own. Many AW Next sources have none, so the
  colour icon would look unlocked. Such an icon gets a URL fragment, and one style rule per Steam
  document greys every image carrying it. A real grey icon is left alone (no double darkening).
*/

// Same text as LOCKED_MARKER in achievements.ts, which cannot be imported here without a file extension.
export const LOCKED_MARKER = '#aw-next-locked';
export const LOCKED_STYLE_ID = 'aw-next-locked-style';
const LOCKED_CSS = `img[src$="${LOCKED_MARKER}"]{filter:grayscale(1) brightness(.58)!important;}`;

/** Adds the rule once; true when this call added it. Cheap to repeat: one lookup by id. */
export function injectLockedStyle(doc: Document | null | undefined): boolean {
  try {
    if (!doc?.head || doc.getElementById(LOCKED_STYLE_ID)) return false;
    const style = doc.createElement('style');
    style.id = LOCKED_STYLE_ID;
    style.textContent = LOCKED_CSS;
    doc.head.appendChild(style);
    return true;
  } catch {
    return false;
  }
}

// A Steam popup as Millennium's hook and Steam's popup manager hand it over: the window sits in one of these.
function documentOf(popup: any): Document | undefined {
  return popup?.m_popup?.document ?? popup?.window?.document ?? popup?.m_popup?.window?.document ?? popup?.document;
}

/** The main document and every popup Steam's manager already holds (library window, Big Picture, ...). */
export function injectInOpenDocuments(): void {
  injectLockedStyle(Reflect.get(globalThis, 'document') as Document | undefined);
  try {
    const popups = (Reflect.get(globalThis, 'g_PopupManager') as any)?.m_mapPopups;
    if (popups && typeof popups.values === 'function') for (const popup of popups.values()) injectLockedStyle(documentOf(popup));
  } catch {
    // a popup mid-teardown: the next call sweeps again
  }
}

/** Covers the windows open now and the ones Millennium reports later. */
export function watchDocuments(log: (line: string) => void): void {
  injectInOpenDocuments();
  const millennium = Reflect.get(globalThis, 'Millennium') as { AddWindowCreateHook?: (callback: (context: object) => void) => void } | undefined;
  try {
    millennium?.AddWindowCreateHook?.((context) => {
      injectLockedStyle(documentOf(context));
    });
  } catch (err) {
    log(`window hook for locked icons failed: ${err}`);
  }
}
