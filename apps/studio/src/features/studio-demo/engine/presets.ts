/**
 * The mastering presets of the interactive demo. Ids match `PRESET_CHAINS` in
 * the backend; names, genres and descriptions come from `mastering.presets.*`.
 */

export type DemoPresetId =
  | "universal"
  | "fuego"
  | "claridad"
  | "cinta"
  | "natural"
  | "espacial"
  | "cinematico"
  | "empuje";

export interface DemoPreset {
  id: DemoPresetId;
  /** Glow behind Brik and accent of its row. */
  light: string;
  /** Measured by the AudioMind engine on the demo excerpt. */
  lufs: number;
  truePeak: number;
}

/**
 * Audio in `public/audio/estudio/<id>.mp3`: the 22.5 s demo excerpt rendered by
 * AudioMind (`process_audio`) with the same parameters the Studio sends for
 * each preset. Re-render the files and update the readings together.
 */
export const DEMO_PRESETS: readonly DemoPreset[] = [
  { id: "universal", light: "#6ee9e0", lufs: -14.0, truePeak: -1.1 },
  { id: "fuego", light: "#ff6c55", lufs: -12.0, truePeak: -1.1 },
  { id: "claridad", light: "#bfeeff", lufs: -13.7, truePeak: -1.1 },
  { id: "cinta", light: "#ffb25c", lufs: -12.0, truePeak: -3.2 },
  { id: "natural", light: "#efe2cd", lufs: -14.0, truePeak: -2.1 },
  { id: "espacial", light: "#b79cff", lufs: -14.3, truePeak: -1.1 },
  { id: "cinematico", light: "#ff8a5c", lufs: -12.0, truePeak: -1.1 },
  { id: "empuje", light: "#ffd35c", lufs: -12.0, truePeak: -1.8 },
];
