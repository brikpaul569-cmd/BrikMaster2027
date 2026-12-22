/**
 * The cast of the interactive demo: one Brik per mastering preset, taken from
 * the brand's ghost style sheet. Preset ids match `PRESET_CHAINS` in the
 * backend; names, genres and descriptions come from `mastering.presets.*`.
 */

export type CharacterId =
  | "classic"
  | "angry"
  | "star"
  | "sheet"
  | "outline"
  | "asleep"
  | "devil"
  | "electric"
  | "smiling"
  | "angel"
  | "crossed";

export interface ShapeParams {
  /** How far the hem opens. */
  flare: number;
  fold: number;
  hem: number;
  /** 0 = round lobes, 1 = zigzag. */
  jag: number;
  width: number;
  height: number;
  dark: number;
  outline: number;
  horns: number;
  /** How much the body reacts to the music. */
  pulse: number;
  grain: number;
}

export const BASE_SHAPE: ShapeParams = {
  flare: 0.4,
  fold: 0.085,
  hem: 0.105,
  jag: 0,
  width: 1,
  height: 1,
  dark: 0,
  outline: 0,
  horns: 0,
  pulse: 1,
  grain: 0,
};

export const CHARACTER_SHAPES: Partial<Record<CharacterId, Partial<ShapeParams>>> = {
  angry: { dark: 1, jag: 1, hem: 0.17, fold: 0.05, flare: 0.3, pulse: 2.2 },
  star: { flare: 0.34, hem: 0.085, pulse: 0.9 },
  sheet: { flare: 0.6, fold: 0.15, hem: 0.05, height: 1.02, grain: 0.16 },
  outline: { outline: 1, dark: 1, pulse: 0.6 },
  asleep: { flare: 0.62, width: 1.12, height: 0.92, fold: 0.06, hem: 0.07, pulse: 0.7 },
  devil: { dark: 1, horns: 1, hem: 0.15, height: 1.04, pulse: 1.6 },
  electric: { dark: 1, width: 1.08, height: 0.95, pulse: 2 },
};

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
  character: CharacterId;
  /** Rim light of the character and accent of its row. */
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
  { id: "universal", character: "classic", light: "#6ee9e0", lufs: -14.0, truePeak: -1.1 },
  { id: "fuego", character: "angry", light: "#ff6c55", lufs: -12.0, truePeak: -1.1 },
  { id: "claridad", character: "star", light: "#bfeeff", lufs: -13.7, truePeak: -1.1 },
  { id: "cinta", character: "sheet", light: "#ffb25c", lufs: -12.0, truePeak: -3.2 },
  { id: "natural", character: "outline", light: "#efe2cd", lufs: -14.0, truePeak: -2.1 },
  { id: "espacial", character: "asleep", light: "#b79cff", lufs: -14.3, truePeak: -1.1 },
  { id: "cinematico", character: "devil", light: "#ff8a5c", lufs: -12.0, truePeak: -1.1 },
  { id: "empuje", character: "electric", light: "#ffd35c", lufs: -12.0, truePeak: -1.8 },
];

export const DEFAULT_LIGHT = "#ffc58a";
