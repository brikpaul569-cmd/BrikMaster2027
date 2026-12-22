"use client";

import Link from "next/link";
import {
  useCallback, useEffect, useRef, useState, useSyncExternalStore,
  type CSSProperties, type PointerEvent,
} from "react";
import { useTranslation } from "@/i18n";
import { BASE_PATH } from "@/lib/basePath";
import LanguageSwitcher from "@/presentation/components/LanguageSwitcher";
import { DemoSound } from "../engine/DemoSound";
import { DemoStage, HERO_MIX, type StageId } from "../engine/DemoStage";
import { CLIPS } from "../engine/peaks";
import { DEMO_PRESETS } from "../engine/presets";
import { drawWave } from "../engine/drawWave";
import ClassicGhost from "./ClassicGhost";
import styles from "./StudioDemoScreen.module.css";

const AUDIO_URL = `${BASE_PATH}/audio/estudio`;
const BENEFITS = ["training", "rights", "repeatable"] as const;

function AudioClip({ index, sound, active }: { index: number; sound: DemoSound; active: boolean }) {
  const { t } = useTranslation();
  const { time, peaks } = CLIPS[index];
  return (
    <button
      type="button"
      data-float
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

/** Small ghosts and notes around the content; `arrangeFloats` places them. */
function Floats({ items }: { items: readonly ("ghost" | "note")[] }) {
  return items.map((item, index) => (
    <span
      key={index}
      data-float
      hidden
      aria-hidden="true"
      className={`${styles.float} ${item === "ghost" ? styles.spirit : styles.musical}`}
      style={{ "--delay": `${index * -1.9}s` } as CSSProperties}
    >
      {item === "ghost" ? (
        <ClassicGhost />
      ) : (
        <svg viewBox="0 0 24 24">
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      )}
    </span>
  ));
}

/**
 * Interactive demo of BrikMaster: Brik is the original/master comparator, and
 * each preset lights him with its own color.
 */
export default function StudioDemoScreen() {
  const { t, locale } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<DemoStage | null>(null);
  const mixRef = useRef(HERO_MIX);
  const [sound] = useState(() => new DemoSound(AUDIO_URL));
  const { status, clip } = useSyncExternalStore(sound.subscribe, sound.getSnapshot, sound.getSnapshot);
  const [presetIndex, setPresetIndex] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [stage, setStage] = useState<StageId>("hero");

  const paintWave = useCallback(() => {
    if (waveRef.current) drawWave(waveRef.current, mixRef.current, sound.progress);
  }, [sound]);

  const showMix = useCallback(
    (mix: number) => {
      mixRef.current = mix;
      if (sliderRef.current) sliderRef.current.value = String(mix * 100);
      heroRef.current?.style.setProperty("--mix", mix.toFixed(3));
      paintWave();
    },
    [paintWave],
  );

  const changeMix = (mix: number) => stageRef.current?.setMix(mix);

  useEffect(() => {
    if (!rootRef.current) return;
    const demo = new DemoStage({
      root: rootRef.current,
      sound,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onMix: showMix,
      onStage: setStage,
      onFrame: () => {
        if (sound.playing) paintWave();
      },
    });
    stageRef.current = demo;
    return () => {
      demo.dispose();
      stageRef.current = null;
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
    sound.stopClip();
    if (!sound.playing) void sound.toggle();
  };

  const toggleComparison = () => {
    setComparing((value) => !value);
    if (!sound.playing) void sound.toggle();
  };

  const dragBrik = (event: PointerEvent<HTMLDivElement>) => {
    const brik = event.currentTarget.firstElementChild?.getBoundingClientRect();
    if (brik?.width) changeMix((event.clientX - brik.left) / brik.width);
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
    <div ref={rootRef} className={styles.root}>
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
            ref={heroRef}
            className={`${styles.stage} ${styles.heroStage}`}
            data-stage="hero"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragBrik(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons) dragBrik(event);
            }}
          >
            <ClassicGhost split label={t("studioDemo.hero.imageAlt")} className={styles.brik} />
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
                  defaultValue={HERO_MIX * 100}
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
          <Floats items={["note", "ghost", "note"]} />
        </section>

        <section id="como-funciona" className={`${styles.process} ${styles.wrap}`} data-section="process">
          <div className={`${styles.stage} ${styles.processStage}`} data-stage="process">
            <ClassicGhost split className={styles.brik} />
            <i className={styles.scan} aria-hidden="true" />
          </div>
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
          <Floats items={["ghost", "note", "note", "ghost", "note"]} />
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
            <div
              className={`${styles.stage} ${styles.presetStage}`}
              data-stage="presets"
              style={{ "--mix": comparing ? 0 : 1 } as CSSProperties}
            >
              <ClassicGhost key={preset.id} split className={`${styles.brik} ${styles.pop}`} />
            </div>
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
          <Floats items={["note", "ghost", "note"]} />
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
          <Floats items={["ghost", "note", "ghost", "note"]} />
        </section>

        <section className={`${styles.start} ${styles.wrap}`} data-section="start">
          <div className={`${styles.stage} ${styles.startStage}`} data-stage="start">
            <ClassicGhost className={styles.brik} />
          </div>
          <h2 data-avoid-text>{t("studioDemo.start.title")}</h2>
          {enter}
          <AudioClip index={4} sound={sound} active={clip === 4} />
          <Floats items={["ghost", "note", "ghost", "note", "ghost", "ghost"]} />
        </section>
      </main>
    </div>
  );
}
