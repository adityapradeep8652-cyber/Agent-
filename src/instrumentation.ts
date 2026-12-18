/**
 * Starts the in-process automation scheduler when the server boots.
 * Ticks every 10s: due rules generate pins, due scheduled pins publish,
 * tokens refresh, analytics sync. Set PINPILOT_WORKER=0 to run the web
 * app without the scheduler (e.g. when using an external cron hitting
 * /api/worker/tick, or a separate worker process in production).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.PINPILOT_WORKER === "0") return;
  const g = globalThis as unknown as { __pinpilotTimer?: ReturnType<typeof setInterval> };
  if (g.__pinpilotTimer) return;
  try {
    const { hasStrongEncryptionKey } = await import("./lib/crypto");
    const { pinterestMode } = await import("./lib/pinterest");
    if ((process.env.AUTH_MODE || "off").toLowerCase() !== "password") {
      console.warn("[pinpilot] AUTH_MODE is not 'password' — the whole workspace is open. Set AUTH_MODE=password + PINPILOT_PASSWORD before exposing this app publicly.");
    }
    if (pinterestMode() !== "mock" && !hasStrongEncryptionKey()) {
      console.warn("[pinpilot] Pinterest live/sandbox mode without TOKEN_ENCRYPTION_KEY — real tokens would be encrypted with the dev fallback key. Set a strong TOKEN_ENCRYPTION_KEY.");
    }
  } catch { /* warnings are best-effort */ }
  const { runAutomationTick } = await import("./lib/automation");
  const tick = () => {
    runAutomationTick("interval").catch((e) => console.error("[pinpilot] tick failed", e));
  };
  g.__pinpilotTimer = setInterval(tick, 10_000);
  setTimeout(tick, 3_000);
}
