type Box = [left: number, top: number, right: number, bottom: number];

/** Deterministic, so a resize does not reshuffle the page. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** On a phone only the first floating elements of a section are shown. */
const PHONE_LIMIT = 4;

/**
 * Finds a free spot for every `[data-float]` (audio clips, small ghosts and
 * notes) of each section, so they never sit on top of the content. What does
 * not fit stays hidden.
 */
export function arrangeFloats(root: HTMLElement) {
  const phone = window.innerWidth < 700;
  const width = root.clientWidth;
  for (const section of root.querySelectorAll<HTMLElement>("[data-section]")) {
    const id = section.dataset.section ?? "";
    const bounds = section.getBoundingClientRect();
    const random = seeded(id.length * 97 + 13);
    const taken: Box[] = [];
    const block = (r: { left: number; top: number; right: number; bottom: number }) =>
      taken.push([r.left, r.top, r.right, r.bottom]);

    const texts = [...section.querySelectorAll<HTMLElement>("[data-avoid-text]")];
    if (id === "hero") texts.push(...root.querySelectorAll<HTMLElement>("header [data-avoid-text]"));
    for (const element of texts) {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const rect of range.getClientRects()) if (rect.width > 2) block(rect);
    }
    section.querySelectorAll<HTMLElement>("[data-avoid]").forEach((e) => block(e.getBoundingClientRect()));

    const stage = section.querySelector<HTMLElement>("[data-stage]");
    if (stage && !(phone && id === "process")) {
      const rect = stage.getBoundingClientRect();
      const half = Math.min(rect.width, rect.height * 0.62) / 2;
      const center = rect.left + rect.width / 2;
      // The stage of "process" is sticky: it owns its whole column.
      const column = id === "process" ? bounds : rect;
      block({ left: center - half, right: center + half, top: column.top, bottom: column.bottom });
    }

    const inset = id === "hero" ? 70 : 10;
    const gap = phone ? 9 : 16;
    section.querySelectorAll<HTMLElement>("[data-float]").forEach((element, order) => {
      element.hidden = phone && order >= PHONE_LIMIT;
      if (element.hidden) return;
      const w = element.offsetWidth + 4;
      const h = element.offsetHeight + 4;
      let best: { x: number; y: number } | null = null;
      let bestScore = -1;
      for (let k = 0; k < 500; k++) {
        const x = w / 2 + 8 + random() * (width - w - 16);
        const y = bounds.top + h / 2 + inset + random() * (bounds.height - h - inset - 10);
        let distance = Infinity;
        for (const [left, top, right, bottom] of taken) {
          const dx = Math.max(left - x - w / 2, x - w / 2 - right, 0);
          const dy = Math.max(top - y - h / 2, y - h / 2 - bottom, 0);
          distance = Math.min(distance, Math.hypot(dx, dy));
          if (distance < gap) break;
        }
        if (distance < gap) continue;
        const score = Math.min(distance, 130) + random() * 70;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
      element.hidden = best === null;
      if (!best) return;
      taken.push([best.x - w / 2, best.y - h / 2, best.x + w / 2, best.y + h / 2]);
      element.style.left = `${best.x - bounds.left - w / 2 + 2}px`;
      element.style.top = `${best.y - bounds.top - h / 2 + 2}px`;
    });
  }
}
