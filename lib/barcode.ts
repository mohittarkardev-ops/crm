import JsBarcode from "jsbarcode";

/**
 * Generates a scannable Code-128 PNG data URL on an offscreen canvas.
 * Returns null if called during SSR or if the input is empty.
 */
export function generateCode128DataUrl(
  value: string,
  options?: { width?: number; height?: number; displayValue?: boolean },
): string | null {
  if (typeof document === "undefined") return null;
  const clean = value.trim();
  if (!clean) return null;

  const canvas = document.createElement("canvas");
  try {
    JsBarcode(canvas, clean, {
      format: "CODE128",
      width: options?.width ?? 2,
      height: options?.height ?? 56,
      displayValue: options?.displayValue ?? false,
      margin: 4,
      background: "#ffffff",
      lineColor: "#0f172a",
    });
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/**
 * Subtle Web Audio confirmation beep for handheld / camera barcode scans.
 */
export function playScanBeep(kind: "ok" | "error" = "ok") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = kind === "ok" ? 1180 : 340;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === "ok" ? 0.09 : 0.18));
  } catch {
    /* ignore audio context restrictions */
  }
}
