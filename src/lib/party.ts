import * as Y from "yjs";
import YProvider from "y-partyserver/provider";
import type * as monacoNS from "monaco-editor";
import { getTurnstileToken, takeRoomToken } from "./turnstile";
import { cleanName } from "./room-doc";

let PARTY_URL: string | undefined;

// Where the Worker is. In production it serves the site too, so it is the page's own origin (""). Only `next dev` runs
// the Worker separately (NEXT_PUBLIC_PARTYKIT_URL); a production build ignores that variable even if .env.local has it.
export const partyOrigin = () =>
  process.env.NODE_ENV === "development" ? process.env.NEXT_PUBLIC_PARTYKIT_URL ?? "" : "";

// Opens the room as soon as the page starts, without waiting for Monaco (a ~1 MB download): the code can be shown
// as plain text the moment it arrives, and bind() attaches the editor once it has loaded.
export function connect(
  roomId: string,
  user: { id: string; name: string; color: string },
  editorId: string = "main"
) {
  PARTY_URL ??= partyOrigin() || window.location.origin;

  const doc = new Y.Doc();
  const ytext = doc.getText("monaco");
  const stdin = doc.getText("stdin");
  const roomState = doc.getMap<string>("roomState");

  // Only a brand-new room needs a Turnstile token, on its first connection. The landing page solves one while the name
  // is typed and hands it over; joining or reconnecting never waits for one. A room that answers 4001 ("needs a token")
  // to no token or a stale one gets a fresh challenge (an invisible one takes ~2 s) and one retry.
  const handed = takeRoomToken(roomId);
  let token: Promise<string | null> | null = handed ? Promise.resolve(handed) : null;
  let retried = false;
  const provider = new YProvider(PARTY_URL, roomId, doc, {
    party: "main",
    connect: true,
    params: async (): Promise<Record<string, string>> => {
      const t = token && (await token); // resolved after the first retry, so later reconnects don't wait
      return t ? { cf: t } : {};
    },
  });
  let onRefused = () => {};
  provider.on("connection-close", (event: CloseEvent | null) => {
    if (event?.code !== 4001) return;
    if (!retried) { retried = true; token = getTurnstileToken(10_000); return; } // the provider reconnects; params waits for it
    provider.disconnect(); // refused even with a token (or none could be had): retrying can't help
    onRefused();
  });

  provider.awareness.setLocalStateField("user", {
    id: user.id,
    name: user.name || "Anonymous",
    color: user.color || "#5FD0A8"
  });

  // Inject per-client cursor styles (scoped to editor)
  const styleId = `flux-cursor-styles-${editorId}`;
  const renderCursorStyles = () => {
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    // Map clientId to user data (y-monaco uses clientId, not user.id)
    const clientStyles = new Map<number, { color: string; name: string }>();
    const localClientId = provider.awareness.clientID;
    
    provider.awareness.getStates().forEach((state: any, clientId: number) => {
      if (clientId !== localClientId && state.user) {
        clientStyles.set(clientId, {
          color: state.user.color || "#5FD0A8",
          name: state.user.name || "Anonymous"
        });
      }
    });

    const css = Array.from(clientStyles.entries()).map(([clientId, data], index) => {
      // Security: validate color format
      const color = /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : "#5FD0A8";
      // Security: the name goes inside a CSS string, so only safe characters pass
      const name = cleanName(data.name);
      // Contrast: pick text color based on background brightness
      const textColor = parseInt(color.slice(1), 16) > 0x7FFFFF ? "#000" : "#fff";
      
      return `.monaco-editor[data-editor="${editorId}"] .yRemoteSelection-${clientId} { background: ${color}33; }
.monaco-editor[data-editor="${editorId}"] .yRemoteSelectionHead-${clientId} { border-left: 2px solid ${color}; position: relative; }
.monaco-editor[data-editor="${editorId}"] .yRemoteSelectionHead-${clientId}::after { content: ""; position: absolute; top: -6px; left: -6px; right: -6px; bottom: -6px; }
.monaco-editor[data-editor="${editorId}"] .yRemoteSelectionHead-${clientId}::before { content: "${name}"; position: absolute; top: -14px; left: 8px; padding: 1px 5px; border-radius: 3px; font-size: 10px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 500; white-space: nowrap; color: ${textColor}; background: ${color}; opacity: 0; pointer-events: none; z-index: 1; transition: opacity 0.15s ease; }
.monaco-editor[data-editor="${editorId}"] .yRemoteSelectionHead-${clientId}:hover::before { opacity: 1; }`;
    }).join("\n");

    styleEl.textContent = css;
  };

  provider.on("sync", () => {
    renderCursorStyles();
  });

  provider.awareness.on("change", renderCursorStyles);

  let binding: any;
  let bound = false;
  let target: { editor: monacoNS.editor.IStandaloneCodeEditor; model: monacoNS.editor.ITextModel } | null = null;
  // Fetched while the socket connects; it shares the Monaco chunk the editor itself needs.
  const yMonaco = import("y-monaco");

  // Binds once both the room's state and the editor are in, whichever comes last. Once only: "sync" fires again on
  // every disconnect (false) and reconnect (true), and a second binding on the same model writes every edit twice.
  const tryBind = () => {
    if (!provider.synced || bound || !target || target.model.isDisposed()) return;
    bound = true;
    const { editor, model } = target;
    yMonaco.then(({ MonacoBinding }) => {
      if (model.isDisposed()) return;
      binding = new MonacoBinding(ytext, model, new Set([editor]), provider.awareness);
      // Monaco defaults to CRLF on Windows; the shared text must be LF everywhere or offsets differ between users.
      model.setEOL(0); // EndOfLineSequence.LF
    }).catch(err => console.error("Failed to load MonacoBinding:", err));
  };
  provider.on("sync", (synced: boolean) => { if (synced) tryBind(); });

  // Clean up awareness on pagehide to prevent ghosts
  const onUnload = () => provider.awareness.setLocalState(null);
  window.addEventListener("pagehide", onUnload);

  return [
    () => {
      window.removeEventListener("pagehide", onUnload);
      provider.awareness.setLocalState(null);
      binding?.destroy();
      provider.destroy();
    },
    // isSynced is still false while the server's saved state is being applied, so callers can tell history from live edits.
    {
      doc, code: ytext,
      bind: (editor: monacoNS.editor.IStandaloneCodeEditor, model: monacoNS.editor.ITextModel) => { target = { editor, model }; tryBind(); },
      getRoomState: () => roomState, getAwareness: () => provider.awareness, getStdin: () => stdin, isSynced: () => provider.synced,
      // A request to the room (run, runTests, language), sent as a y-partyserver custom message on the same websocket, after any edits.
      // false when not connected: sendMessage would drop it (or throw while connecting) without a word.
      refused: (cb: () => void) => { onRefused = cb; },
      send: (message: object) => {
        if (!provider.wsconnected) return false;
        provider.sendMessage(JSON.stringify(message));
        return true;
      }
    }
  ] as const;
}
