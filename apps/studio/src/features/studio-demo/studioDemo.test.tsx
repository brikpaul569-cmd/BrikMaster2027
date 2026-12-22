/**
 * The public demo (/estudio) must stay in step with the product: the same
 * preset ids as the Studio, one shipped master per preset, and every text in
 * both languages. Without WebGL the page still renders and is usable.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/i18n/locales/en.json";
import es from "@/i18n/locales/es.json";
import { PRESETS } from "@/presentation/components/ModulePanel";
import LandingNavigation from "@/presentation/components/landing/LandingNavigation";
import StudioDemoScreen from "./components/StudioDemoScreen";
import { DEMO_PRESETS } from "./engine/characters";
import { DemoSound } from "./engine/DemoSound";
import { CLIPS } from "./engine/peaks";

vi.mock("./engine/GhostScene", () => ({
  GhostScene: class {
    constructor() {
      throw new Error("no WebGL");
    }
  },
}));
vi.mock("@/features/auth", () => ({ UserMenu: () => null, useAuth: () => ({ user: null }) }));

const AUDIO = join(__dirname, "../../../public/audio/estudio");

function keys(node: unknown, path = ""): string[] {
  if (typeof node !== "object" || node === null) return [path];
  return Object.entries(node).flatMap(([key, value]) => keys(value, `${path}.${key}`));
}

describe("studio demo data", () => {
  it("shows exactly the presets of the Studio", () => {
    expect(DEMO_PRESETS.map((p) => p.id)).toEqual(PRESETS.map((p) => p.id));
  });

  it("ships the audio it plays", () => {
    const files = ["original", ...DEMO_PRESETS.map((p) => p.id), ...CLIPS.map((_, i) => `clip-${i + 1}`)];
    expect(files.filter((file) => !existsSync(join(AUDIO, `${file}.mp3`)))).toEqual([]);
  });

  it("has every text in both languages", () => {
    expect(keys(en.studioDemo)).toEqual(keys(es.studioDemo));
  });
});

describe("StudioDemoScreen", () => {
  let toggle: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    const observer = class { observe() {} unobserve() {} disconnect() {} };
    vi.stubGlobal("ResizeObserver", observer);
    vi.stubGlobal("IntersectionObserver", observer);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    toggle = vi.spyOn(DemoSound.prototype, "toggle").mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders without WebGL and plays the preset that is clicked", () => {
    render(<StudioDemoScreen />);
    const vintage = screen.getByRole("button", { name: /Vintage/ });
    fireEvent.click(vintage);
    expect(vintage.getAttribute("aria-pressed")).toBe("true");
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it("is linked from the landing menu", () => {
    render(<LandingNavigation />);
    const link = screen.getByRole("link", { name: es.landing.nav.studioDemo });
    expect(link.getAttribute("href")).toBe("/estudio");
  });
});
