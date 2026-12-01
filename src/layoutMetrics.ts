/**
 * Single source of truth for every layout-dependent dimension.
 *
 * The stage is a function of a layout's own geometry: units grow horizontally
 * and rows vertically from the compact stage envelope. Built-in presets may
 * attach sparse hand-tuned overrides (a `StageProfile`); user layouts derive
 * everything from their bounds. Rust mirrors the window-size half of this file
 * in `src-tauri/src/layouts.rs`; both sides are pinned by golden fixtures.
 */

export interface LayoutMetrics2D {
  logicalW: number;
  logicalH: number;
  kbWidth: number;
  kbHeight: number;
  kbCenterX: number;
  kbCenterY: number;
  catCenterX: number;
  catTopY: number;
  catBaseY: number;
  kbTiltRad: number;
  mouseBaseX: number;
  mouseBaseY: number;
  bigFishMouseBaseX: number;
  bigFishMouseBaseY: number;
  bigFishKbCenterX: number;
  keyGap: number;
  fontScale: number;
  legendFontWide: number;
  legendFont2: number;
  legendFont1: number;
  handSplitCatU: number;
  handSplitViewerU: number;
  leanAmp: number;
  tailEdgeFrac: number;
  bubbleMinX: number;
  bubbleLeftBound: number;
  /** 2D tablet center X; the 98-key preset tucks it one pixel further left. */
  tabletBaseX: number;
}

export interface LayoutMetrics3D {
  unit: number;
  capH: number;
  boardW: number;
  boardD: number;
  boardX: number;
  boardY: number;
  boardZ: number;
  boardH: number;
  /** Cap height as a fraction of the key pitch (MacBook caps sit lower). */
  capRatio: number;
  mouseX: number;
  mouseZ: number;
  tabletX: number;
  cameraDist: number;
  cameraHalfW: number;
}

export interface BigFishMetrics {
  charX: number;
  baseCharY: number;
  drawW: number;
  /** Right-hand offset while the mouse is held. */
  shiftBaseMouse: number;
  /** Horizontal body sway while typing. */
  bodyShiftTyping: number;
  /** Body shift while the mouse is held. */
  bodyShiftMouse: number;
  maxMouseReach: number;
}

export interface SilhouetteMetrics {
  catCx: number;
  catRx: number;
  catCy: number;
  catRy: number;
  tailX0: number;
  tailX1: number;
  tailY0: number;
  tailY1: number;
  deskX0: number;
  deskX1: number;
  deskY0: number;
  deskY1: number;
}

export interface SceneMetrics {
  units: number;
  rows: number;
  windowW: number;
  windowH: number;
  twoD: LayoutMetrics2D;
  threeD: LayoutMetrics3D;
  bigFish: BigFishMetrics;
  silhouette: SilhouetteMetrics;
}

/** Sparse hand-tuned stage data carried by built-in layout specs only. */
export interface StageProfile {
  /** Overrides the geometry-derived stage axes (MacBook draws 6 rows on the 65 stage). */
  axis?: { tu: number; tr: number };
  twoD?: Partial<LayoutMetrics2D>;
  threeD?: Partial<LayoutMetrics3D>;
  bigFish?: Partial<BigFishMetrics>;
  silhouette?: Partial<SilhouetteMetrics>;
}

// The stage envelope: geometry expands from this compact board to the widest
// calibrated one. These are stage-model constants, not preset-owned values.
const STAGE_MIN_UNITS = 15;
const STAGE_MIN_ROWS = 5;
const UNITS_PER_STAGE = 22.7 - 15;
const ROWS_PER_STAGE = 6.25 - 5;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function layoutAxisFactors(totalUnits: number, totalRows: number): { tu: number; tr: number } {
  // Boards below the compact envelope keep that stage and simply draw a shorter keyboard.
  const tu = Math.max(0, (totalUnits - STAGE_MIN_UNITS) / UNITS_PER_STAGE);
  const tr = Math.max(0, (totalRows - STAGE_MIN_ROWS) / ROWS_PER_STAGE);
  return { tu, tr };
}

/**
 * Stage metrics for any layout geometry. Sparse `stage` data is applied after
 * derivation, exactly like the old preset overrides, so pinned preset values
 * never move. Keep the window size and silhouette in lockstep with
 * `src-tauri/src/layouts.rs`.
 */
export function getSceneMetrics(
  totalUnits: number,
  totalRows: number,
  stage?: StageProfile,
): SceneMetrics {
  const units = clamp(Number.isFinite(totalUnits) ? totalUnits : 15, 1, 24);
  const rows = clamp(Number.isFinite(totalRows) ? totalRows : 5, 1, 8);
  const derived = layoutAxisFactors(units, rows);
  const { tu, tr } = stage?.axis ?? derived;

  const kbWidth = lerp(266, 398, tu);
  const kbHeight = lerp(74, 96, tr);
  const logicalW = Math.round(Math.max(lerp(420, 540, tu), kbWidth + 142));
  const logicalH = Math.round(lerp(440, 456, tr));

  // 3D key pitch: never let the board grow past the original 108-key envelope.
  const unit = Math.min(lerp(0.15, 0.122, tu), 2.9 / units, 0.78 / rows);
  const capH = clamp(lerp(0.056, 0.048, tu), 0.03, 0.062);
  const boardW = units * unit + 0.14;
  const boardD = rows * unit + 0.14;
  const boardX = 0.24;
  const boardZ = 1.08;
  const mouseX = boardX - boardW * 0.5 - lerp(0.205, 0.245, tu);

  const kbCenterX = lerp(214, 290, tu);
  const kbCenterY = lerp(353, 356, tr);
  const splitCat = units <= STAGE_MIN_UNITS ? units * 0.5 : lerp(7.5, 12.2, tu);
  const splitViewer = units <= STAGE_MIN_UNITS ? units * 0.5 : lerp(7.5, 8.4, tu);

  const bigFishCharX = kbCenterX - 22;

  const metrics: SceneMetrics = {
    units,
    rows,
    windowW: logicalW,
    windowH: logicalH,
    twoD: {
      logicalW,
      logicalH,
      kbWidth,
      kbHeight,
      kbCenterX,
      kbCenterY,
      catCenterX: lerp(196, 278, tu),
      catTopY: lerp(82, 66, tr),
      catBaseY: lerp(308, 292, tr),
      kbTiltRad: (lerp(3.4, 2.4, tu) * Math.PI) / 180,
      mouseBaseX: lerp(54, 46, tu),
      mouseBaseY: lerp(334, 342, tr),
      bigFishMouseBaseX: lerp(72, 54, tu),
      bigFishMouseBaseY: lerp(322, 332, tr),
      bigFishKbCenterX: lerp(234, 290, tu),
      keyGap: lerp(0.9, 0.85, tu),
      fontScale: lerp(1, 0.89, tu),
      legendFontWide: lerp(5.6, 5.0, tu),
      legendFont2: lerp(6.4, 5.8, tu),
      legendFont1: lerp(7.8, 7.2, tu),
      handSplitCatU: splitCat,
      handSplitViewerU: splitViewer,
      leanAmp: lerp(46, 76, tu),
      tailEdgeFrac: lerp(0.34, 0.22, tu),
      bubbleMinX: lerp(125, 145, tu),
      bubbleLeftBound: lerp(126, 140, tu),
      tabletBaseX: 48,
    },
    threeD: {
      unit,
      capH,
      boardW,
      boardD,
      boardX,
      boardY: 0.015,
      boardZ,
      boardH: 0.112,
      capRatio: 0.87,
      mouseX,
      mouseZ: 0.96,
      tabletX: mouseX - 0.1,
      cameraDist: Math.max(8.1, 8.1 + (boardW - 2.39) * 3.08),
      cameraHalfW: Math.max(lerp(1.56, 1.98, tu), boardW * 0.5 + 0.36),
    },
    bigFish: {
      charX: bigFishCharX,
      baseCharY: kbCenterY + lerp(11, 10, tr),
      drawW: lerp(262, 268, tu),
      shiftBaseMouse: lerp(-38, -88, tu),
      bodyShiftTyping: lerp(13, 22, tu),
      bodyShiftMouse: lerp(-38, -125, tu),
      maxMouseReach: lerp(88, 96, tu),
    },
    silhouette: {
      catCx: lerp(0.48, 0.51, tu),
      catRx: lerp(0.25, 0.21, tu),
      catCy: 0.49,
      catRy: 0.27,
      tailX0: 0.6,
      tailX1: lerp(0.96, 0.92, tu),
      tailY0: 0.38,
      tailY1: 0.75,
      deskX0: lerp(0.06, 0.04, tu),
      deskX1: lerp(0.95, 0.96, tu),
      deskY0: Math.min(0.65, (kbCenterY - kbHeight * 0.5) / logicalH - 0.02),
      deskY1: lerp(0.94, 0.95, tr),
    },
  };

  applyStageProfile(metrics, stage);
  return metrics;
}

function applyStageProfile(metrics: SceneMetrics, stage?: StageProfile): void {
  if (!stage) return;
  if (stage.twoD) Object.assign(metrics.twoD, stage.twoD);
  if (stage.threeD) Object.assign(metrics.threeD, stage.threeD);
  if (stage.bigFish) Object.assign(metrics.bigFish, stage.bigFish);
  if (stage.silhouette) Object.assign(metrics.silhouette, stage.silhouette);
  // The window follows the final 2D stage, matching the old preset overrides.
  metrics.windowW = metrics.twoD.logicalW;
  metrics.windowH = metrics.twoD.logicalH;
}
