import { MASTER_PEAKS, ORIGINAL_PEAKS } from "./peaks";

/** Bars for the master side, dots for the original one. */
export function drawWave(canvas: HTMLCanvasElement, mix: number, progress: number) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const context = canvas.getContext("2d");
  if (!width || !context) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const css = getComputedStyle(canvas);
  const accent = css.getPropertyValue("--accent-primary").trim() || "#6ee9e0";
  const muted = css.getPropertyValue("--studio-muted").trim() || "#8d8272";
  const played = css.getPropertyValue("--text-primary").trim() || "#ffffff";
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const bars = Math.min(MASTER_PEAKS.length, Math.floor(width / 5));
  for (let i = 0; i < bars; i++) {
    const at = (i + 0.5) / bars;
    const isMaster = at < mix;
    const peaks = isMaster ? MASTER_PEAKS : ORIGINAL_PEAKS;
    const bar = Math.max(2, peaks[Math.floor(at * peaks.length)] * height * 0.96);
    context.fillStyle = at < progress ? played : isMaster ? accent : muted;
    if (isMaster) {
      context.fillRect(at * width - 1.5, (height - bar) / 2, 3, bar);
      continue;
    }
    for (let y = height / 2; y < (height + bar) / 2; y += 5) {
      context.fillRect(at * width - 1, y - 1, 2, 2);
      context.fillRect(at * width - 1, height - y - 1, 2, 2);
    }
  }
}
