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
  const { runAutomationTick } = await import("./lib/automation");
  const tick = () => {
    runAutomationTick("interval").catch((e) => console.error("[pinpilot] tick failed", e));
  };
  g.__pinpilotTimer = setInterval(tick, 10_000);
  setTimeout(tick, 3_000);
}
