import { describe, expect, it } from 'vitest';
import { getSceneMetrics } from './layoutMetrics';
import { PRESET_LAYOUTS } from './builtinLayouts';

describe('scene metrics stages', () => {
  it('keeps the hand-tuned 65% stage exact', () => {
    const m = getSceneMetrics(15, 5);
    expect(m.windowW).toBe(420);
    expect(m.windowH).toBe(440);
    expect(m.twoD.kbWidth).toBe(266);
    expect(m.twoD.kbHeight).toBe(74);
    expect(m.twoD.kbCenterX).toBe(214);
    expect(m.twoD.kbCenterY).toBe(353);
    expect(m.twoD.catCenterX).toBe(196);
    expect(m.twoD.catTopY).toBe(82);
    expect(m.twoD.catBaseY).toBe(308);
    expect(m.twoD.mouseBaseX).toBe(54);
    expect(m.twoD.bigFishKbCenterX).toBe(234);
    expect(m.threeD.unit).toBe(0.15);
    expect(m.threeD.capH).toBeCloseTo(0.056);
    expect(m.threeD.mouseX).toBeCloseTo(-1.16);
    expect(m.threeD.cameraDist).toBe(8.1);
    expect(m.threeD.cameraHalfW).toBe(1.56);
    expect(m.bigFish.charX).toBe(192);
    expect(m.bigFish.baseCharY).toBe(364);
    expect(m.bigFish.drawW).toBe(262);
    expect(m.silhouette.catCx).toBe(0.48);
    expect(m.silhouette.tailX1).toBe(0.96);
    expect(m.silhouette.tailY0).toBe(0.38);
    expect(m.silhouette.deskY1).toBe(0.94);
  });

  it('keeps the 108 stage exact', () => {
    const m = getSceneMetrics(22.7, 6.25);
    expect(m.windowW).toBe(540);
    expect(m.windowH).toBe(456);
    expect(m.twoD.kbWidth).toBe(398);
    expect(m.twoD.kbHeight).toBe(96);
    expect(m.twoD.kbCenterX).toBe(290);
    expect(m.twoD.kbCenterY).toBe(356);
    expect(m.twoD.catCenterX).toBe(278);
    expect(m.twoD.mouseBaseX).toBe(46);
    expect(m.twoD.bigFishKbCenterX).toBe(290);
    expect(m.threeD.unit).toBe(0.122);
    expect(m.threeD.capH).toBeCloseTo(0.048);
    expect(m.threeD.mouseX).toBeCloseTo(-1.46, 2);
    expect(m.threeD.cameraDist).toBeCloseTo(9.7, 2);
    expect(m.threeD.cameraHalfW).toBe(1.98);
    expect(m.bigFish.charX).toBe(268);
    expect(m.bigFish.baseCharY).toBe(366);
    expect(m.bigFish.drawW).toBe(268);
    expect(m.silhouette.catCx).toBe(0.51);
    expect(m.silhouette.tailX1).toBe(0.92);
    expect(m.silhouette.deskY1).toBe(0.95);
  });

  it('keeps the 98-key stage exact', () => {
    const m = getSceneMetrics(19.5, 6.25, PRESET_LAYOUTS['98'].stage);
    expect(m.windowW).toBe(480);
    expect(m.windowH).toBe(450);
    expect(m.twoD.kbWidth).toBe(342);
    expect(m.twoD.kbHeight).toBe(96);
    expect(m.twoD.kbCenterX).toBe(254);
    expect(m.twoD.bigFishKbCenterX).toBe(264);
    expect(m.twoD.mouseBaseX).toBe(50);
    expect(m.twoD.tabletBaseX).toBe(46);
    expect(m.threeD.unit).toBe(0.134);
    expect(m.threeD.capH).toBe(0.052);
    expect(m.threeD.mouseX).toBe(-1.32);
    expect(m.threeD.tabletX).toBe(-1.42);
    expect(m.threeD.cameraDist).toBe(8.95);
    expect(m.threeD.cameraHalfW).toBe(1.79);
    expect(m.bigFish.charX).toBe(232);
    expect(m.bigFish.baseCharY).toBe(365);
    expect(m.bigFish.shiftBaseMouse).toBe(-64);
    expect(m.bigFish.bodyShiftMouse).toBe(-84);
    expect(m.bigFish.maxMouseReach).toBe(92);
    expect(m.silhouette.catCx).toBe(0.495);
    expect(m.silhouette.tailX1).toBe(0.94);
  });

  it('keeps the MacBook stage on the compact stage with its own 3D keycaps', () => {
    const m = getSceneMetrics(15, 6, PRESET_LAYOUTS.macbook.stage);
    expect(m.windowW).toBe(420);
    expect(m.windowH).toBe(440);
    expect(m.twoD.kbHeight).toBe(88);
    expect(m.twoD.tabletBaseX).toBe(48);
    expect(m.threeD.unit).toBe(0.15);
    expect(m.threeD.capH).toBe(0.016);
    expect(m.threeD.boardH).toBe(0.042);
    expect(m.threeD.capRatio).toBe(0.92);
    expect(m.threeD.mouseX).toBe(-1.16);
    expect(m.threeD.tabletX).toBe(-1.26);
    expect(m.bigFish.charX).toBe(192);
  });

  it('keeps 24x8 boards inside the stage and click-through desk', () => {
    const wide = getSceneMetrics(24, 8);
    expect(wide.windowW).toBeGreaterThanOrEqual(Math.round(wide.twoD.kbWidth + 142));
    expect(wide.silhouette.deskY0).toBeLessThan(0.633);
    expect(wide.silhouette.deskY1).toBeGreaterThan(0.9);
  });

  it('derives custom boards from their own geometry and clamps smaller ones', () => {
    const mid = getSceneMetrics(20, 6);
    expect(mid.windowW).toBe(498);
    expect(mid.windowH).toBe(453);
    expect(mid.threeD.boardW).toBeGreaterThan(2.39);
    expect(mid.threeD.boardW).toBeLessThan(2.91);
    const small = getSceneMetrics(8, 3);
    expect(small.windowW).toBe(420);
    expect(small.windowH).toBe(440);
  });
});
