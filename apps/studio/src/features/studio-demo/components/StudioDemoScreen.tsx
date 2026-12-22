"use client";

import Link from "next/link";
import {
  useCallback, useEffect, useRef, useState, useSyncExternalStore,
  type CSSProperties, type PointerEvent,
} from "react";
import { useTranslation } from "@/i18n";
import { BASE_PATH } from "@/lib/basePath";
import LanguageSwitcher from "@/presentation/components/LanguageSwitcher";
import { DEMO_PRESETS } from "../engine/characters";
import { DemoSound } from "../engine/DemoSound";
import type { GhostScene, StageId } from "../engine/GhostScene";
import { CLIPS } from "../engine/peaks";
import { drawWave } from "../engine/drawWave";
import styles from "./StudioDemoScreen.module.css";

const AUDIO_URL = `${BASE_PATH}/audio/estudio`;
const INITIAL_MIX = 0.52;
/** Must match --studio-beige: WebGL draws the ownership band. */
const BAND_COLOR = "#d9bb94";
const BENEFITS = ["training", "rights", "repeatable"] as const;

function AudioClip({ index, sound, active }: { index: number; sound: DemoSound; active: boolean }) {
  const { t } = useTranslation();
  const { time, peaks } = CLIPS[index];
  return (
    <button
      type="button"
      data-clip
      hidden
      className={`${styles.clip} ${active ? styles.clipActive : ""}`}
      aria-pressed={active}
      aria-label={t("studioDemo.clip", { time })}
      onClick={() => void sound.toggleClip(index)}
    >
      <span>{time}</span>
      <svg viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true">
        {peaks.map((peak, i) => (
          <rect
            key={i}
            x={i * 4 + 0.7}
            y={15 - Math.max(1, peak * 14)}
            width={2.4}
            height={Math.max(2, peak * 28)}
            rx={1}
          />
        ))}
      </svg>
    </button>
  );
}

/**
 * Interactive demo of BrikMaster: Brik is the original/master comparator and
 * takes one character per preset. The 3D scene loads apart from the page, and
 * without WebGL the text, the audio and the controls keep working.
 */
export default function StudioDemoScreen() {
  const { t, locale } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const waveRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<GhostScene | null>(null);
  const mixRef = useRef(INITIAL_MIX);
  const [sound] = useState(() => new DemoSound(AUDIO_URL));
  const { status, clip } = useSyncExternalStore(sound.subscribe, sound.getSnapshot, sound.getSnapshot);
  const [presetIndex, setPresetIndex] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [stage, setStage] = useState<StageId>("hero");
  const [sceneReady, setSceneReady] = useState(false);

  const paintWave = useCallback(() => {
    if (waveRef.current) drawWave(waveRef.current, mixRef.current, sound.progress);
  }, [sound]);

  const showMix = useCallback(
    (mix: number) => {
      mixRef.current = mix;
      if (sliderRef.current) sliderRef.current.value = String(mix * 100);
      paintWave();
    },
    [paintWave],
  );

  const changeMix = (mix: number) => {
    const value = Math.min(1, Math.max(0, mix));
    if (sceneRef.current) {
      sceneRef.current.setMix(value);
    } else {
      showMix(value);
      sound.setMix(value);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void import("../engine/GhostScene")
      .then(({ GhostScene }) => {
        if (cancelled || !rootRef.current || !canvasRef.current) return;
        sceneRef.current = new GhostScene({
          root: rootRef.current,
          canvas: canvasRef.current,
          sound,
          reducedMotion,
          bandColor: BAND_COLOR,
          onMix: showMix,
          onStage: setStage,
          onFrame: () => {
            if (sound.playing) paintWave();
          },
        });
        setSceneReady(true);
      })
      .catch((error: unknown) => {
        console.warn("Studio demo without 3D", error);
      });
    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setSceneReady(false);
    };
  }, [paintWave, showMix, sound]);

  useEffect(() => {
    const wave = waveRef.current;
    if (!wave) return;
    const observer = new ResizeObserver(paintWave);
    observer.observe(wave);
    const onVisibility = () => {
      if (document.hidden) sound.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      sound.pause();
    };
  }, [paintWave, sound]);

  useEffect(() => {
    void sound.selectPreset(stage === "presets" && !comparing ? DEMO_PRESETS[presetIndex].id : null);
  }, [comparing, presetIndex, sound, stage]);

  const choosePreset = (index: number) => {
    setPresetIndex(index);
    setComparing(false);
    sceneRef.current?.setPreset(index);
    sound.stopClip();
    if (!sound.playing) void sound.toggle();
  };

  const toggleComparison = () => {
    setComparing((value) => !value);
    if (!sound.playing) void sound.toggle();
  };

  const dragBrik = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(rect.width, rect.height * 0.96) * 0.88;
    changeMix((event.clientX - (rect.left + rect.width / 2 - width / 2)) / width);
  };

  const playLabel = t(`studioDemo.player.${status}`);
  const preset = DEMO_PRESETS[presetIndex];
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const measured = (value: number) => number.format(value).replace("-", "−");
  const playButton = (
    <button
      type="button"
      data-avoid
      className={`${styles.button} ${styles.outline}`}
      aria-pressed={status === "playing"}
      disabled={status === "loading"}
      onClick={() => void sound.toggle()}
    >
      {playLabel}
    </button>
  );
  const enter = (
    <Link href="/upload" className={styles.button} data-avoid>
      {t("landing.nav.enterStudio")}
    </Link>
  );

  return (
    <div ref={rootRef} className={`${styles.root} ${sceneReady ? styles.ready : ""}`}>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />

      <header className={styles.header}>
        <nav className={styles.wrap} aria-label={t("landing.nav.mainNav")}>
          <Link href="/" className={styles.brand} data-avoid-text>
            {t("landing.nav.brand")}
          </Link>
          <a href="#como-funciona" className={styles.navLink} data-avoid-text>
            {t("studioDemo.nav.process")}
          </a>
          <a href="#presets" className={styles.navLink} data-avoid-text>
            {t("studioDemo.nav.presets")}
          </a>
          <LanguageSwitcher />
        </nav>
      </header>

      <main>
        <section className={`${styles.hero} ${styles.wrap}`} data-section="hero">
          <div className={styles.copy}>
            <h1 data-avoid-text>{t("studioDemo.hero.title")}</h1>
            <p data-avoid-text>{t("studioDemo.hero.body")}</p>
            {enter}
          </div>
          <div
            className={styles.heroStage}
            data-stage="hero"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragBrik(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons) dragBrik(event);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- swapped for WebGL right after load */}
            <img src={`${BASE_PATH}/brand/brik-arcilla.webp`} alt={t("studioDemo.hero.imageAlt")} />
          </div>
          <div className={styles.mixer}>
            {playButton}
            <div data-avoid>
              <div className={styles.ends}>
                <span>{t("studioDemo.mixer.master")}</span>
                <span>{t("studioDemo.mixer.original")}</span>
              </div>
              <div className={styles.fader}>
                <canvas ref={waveRef} aria-hidden="true" />
                <input
                  ref={sliderRef}
                  type="range"
                  min={0}
                  max={100}
                  defaultValue={INITIAL_MIX * 100}
                  aria-label={t("studioDemo.mixer.label")}
                  onChange={(event) => changeMix(Number(event.target.value) / 100)}
                />
              </div>
            </div>
            <p className={styles.note} data-avoid-text>
              {t("studioDemo.mixer.note")}
            </p>
          </div>
          <AudioClip index={0} sound={sound} active={clip === 0} />
        </section>

        <section id="como-funciona" className={`${styles.process} ${styles.wrap}`} data-section="process">
          <div className={styles.processStage} data-stage="process" />
          <div>
            <div className={styles.step}>
              <h2 data-avoid-text data-fade>{t("studioDemo.process.title")}</h2>
              <h3 data-avoid-text data-fade>{t("studioDemo.process.upload.title")}</h3>
              <p data-avoid-text data-fade>{t("studioDemo.process.upload.body")}</p>
            </div>
            <div className={styles.step}>
              <h3 data-avoid-text data-fade>{t("studioDemo.process.diagnosis.title")}</h3>
              <p data-avoid-text data-fade>{t("studioDemo.process.diagnosis.body")}</p>
              <blockquote data-avoid data-fade>{t("studioDemo.process.diagnosis.example")}</blockquote>
            </div>
            <div className={styles.step}>
              <h3 data-avoid-text data-fade>{t("studioDemo.process.approve.title")}</h3>
              <p data-avoid-text data-fade>{t("studioDemo.process.approve.body")}</p>
            </div>
          </div>
          <AudioClip index={1} sound={sound} active={clip === 1} />
        </section>

        <section id="presets" className={`${styles.presets} ${styles.wrap}`} data-section="presets">
          <div>
            <h2 data-avoid-text>{t("studioDemo.presets.title")}</h2>
            <div className={styles.list} data-avoid>
              {DEMO_PRESETS.map(({ id, light }, index) => (
                <button
                  key={id}
                  type="button"
                  style={{ "--light": light } as CSSProperties}
                  aria-pressed={index === presetIndex}
                  onClick={() => choosePreset(index)}
                  onPointerEnter={() => sound.prefetch(id)}
                >
                  <b>{t(`mastering.presets.${id}.name`)}</b>
                  <i>{t(`mastering.presets.${id}.genre`)}</i>
                </button>
              ))}
            </div>
            <div className={styles.controls}>
              {playButton}
              <button
                type="button"
                data-avoid
                className={`${styles.button} ${styles.quiet}`}
                aria-pressed={comparing}
                onClick={toggleComparison}
              >
                {comparing
                  ? t("studioDemo.presets.back", { name: t(`mastering.presets.${preset.id}.name`) })
                  : t("studioDemo.presets.compare")}
              </button>
            </div>
          </div>
          <div className={styles.presetColumn} style={{ "--light": preset.light } as CSSProperties}>
            <div className={styles.presetStage} data-stage="presets" />
            <div className={styles.card} data-avoid aria-live="polite">
              <p>{t(`mastering.presets.${preset.id}.description`)}</p>
              <dl>
                <div>
                  <dt>{t("studioDemo.presets.loudness")}</dt>
                  <dd>{measured(preset.lufs)} LUFS</dd>
                </div>
                <div>
                  <dt>{t("studioDemo.presets.truePeak")}</dt>
                  <dd>{measured(preset.truePeak)} dBTP</dd>
                </div>
              </dl>
              <p className={styles.note}>{t("studioDemo.presets.note")}</p>
            </div>
          </div>
          <AudioClip index={2} sound={sound} active={clip === 2} />
        </section>

        <section className={styles.ownership} data-section="ownership">
          <div className={styles.wrap}>
            <h2 data-avoid-text>{t("studioDemo.ownership.title")}</h2>
            <ul>
              {BENEFITS.map((key) => (
                <li key={key}>
                  <b data-avoid-text>{t(`studioDemo.ownership.${key}.title`)}</b>
                  <span data-avoid-text>{t(`studioDemo.ownership.${key}.body`)}</span>
                </li>
              ))}
            </ul>
          </div>
          <AudioClip index={3} sound={sound} active={clip === 3} />
        </section>

        <section className={`${styles.start} ${styles.wrap}`} data-section="start">
          <div className={styles.startStage} data-stage="start" />
          <h2 data-avoid-text>{t("studioDemo.start.title")}</h2>
          {enter}
          <AudioClip index={4} sound={sound} active={clip === 4} />
        </section>
      </main>
    </div>
  );
}
