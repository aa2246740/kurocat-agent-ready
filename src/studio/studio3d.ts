import * as THREE from 'three';
import { resolveCustomSkin, type CatSkinConfig } from '../catSkins.ts';
import {
  getArchetypeAnatomy,
  normalizeSpeciesArchetype,
  type SpeciesArchetype,
} from './characterArchetypes.ts';
import {
  computeSpriteBreathDeform,
  selectSpriteFrame,
  type SpriteFrameInputState,
  type SpritePackConfig,
} from './spritePackRenderer.ts';
import {
  ACCESSORY_SLOTS,
  isCharacterBoundSlot,
  resolveAccessoryAnchor3D,
  type AccessoryDef,
  type EquippedAccessoriesMap,
} from './accessories.ts';
import type { DuoPoseFrame } from './duoInteraction.ts';
import {
  KeyboardVfxEngine,
  MAX_RIPPLE_WAVES,
  MAX_VFX_PARTICLES,
} from './keyboardStudio.ts';

export interface ArchetypeHeadPalette3D {
  fur: string;
  secondary: string;
  accent: string;
  nose: string;
  eyeTop?: string;
  pupil?: string;
  mouth?: string;
  eyelid?: string;
  mask?: string;
}

export interface FrogHeadRig3D {
  lidL: THREE.Mesh;
  lidR: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  cheekL: THREE.Mesh;
  cheekR: THREE.Mesh;
  smileArc: THREE.Mesh;
  laughMouth: THREE.Group;
}

export function buildArchetypeHeadExtras3D(
  species: SpeciesArchetype,
  palette: ArchetypeHeadPalette3D,
): THREE.Group | null {
  if (species === 'cat') return null;
  const g = new THREE.Group();
  g.name = `archetype-head-${species}`;

  if (species === 'bear' || species === 'shiba') {
    const snout = new THREE.Mesh(
      new THREE.SphereGeometry(species === 'bear' ? 0.19 : 0.155, 16, 12),
      new THREE.MeshBasicMaterial({ color: palette.secondary || '#f5efe4' }),
    );
    snout.scale.set(1.18, 0.84, 0.92);
    snout.position.set(0, -0.08, 0.48);
    g.add(snout);
  } else if (species === 'penguin') {
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.115, 0.22, 14),
      new THREE.MeshBasicMaterial({ color: '#ff9f1c' }),
    );
    beak.rotation.x = Math.PI * 0.52;
    beak.scale.set(1.25, 1.0, 0.72);
    beak.position.set(0, -0.05, 0.56);
    g.add(beak);
  } else if (species === 'frog') {
    const eyeFill = palette.eyeTop || '#52e024';
    const pupilFill = palette.pupil || '#111827';
    const mouthFill = palette.mouth || '#6b3410';

    let lidL!: THREE.Mesh;
    let lidR!: THREE.Mesh;
    let pupilL!: THREE.Mesh;
    let pupilR!: THREE.Mesh;

    // Optional cocoa dorsal saddle band on crown for patterned frogs (Amazon Milk Frog)
    if (palette.mask) {
      const crownBand = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 18, 12),
        new THREE.MeshBasicMaterial({ color: palette.mask }),
      );
      crownBand.scale.set(1.42, 0.34, 0.92);
      crownBand.position.set(0, 0.36, 0.08);
      g.add(crownBand);
    }

    // 1) Iconic Naiwa bulging goggle eye domes perched proudly atop the wide frog crown
    const lidColor = palette.eyelid || palette.fur;
    for (const s of [-1, 1] as const) {
      const socketGroup = new THREE.Group();
      socketGroup.position.set(s * 0.295, 0.43, 0.23);

      // Fleshy yellow/milk frog eye dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.238, 22, 18),
        new THREE.MeshBasicMaterial({ color: palette.fur }),
      );
      dome.scale.set(1.05, 1.04, 0.94);
      socketGroup.add(dome);

      // Vivid emerald-green / golden bulging frog eyeball protruding forward
      const eyeball = new THREE.Mesh(
        new THREE.SphereGeometry(0.192, 22, 18),
        new THREE.MeshBasicMaterial({ color: eyeFill }),
      );
      eyeball.position.set(-s * 0.012, 0.0, 0.095);
      socketGroup.add(eyeball);

      // Subtle dark cartoon eye rim framing the bulging frog iris
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.188, 0.014, 10, 28),
        new THREE.MeshBasicMaterial({ color: pupilFill }),
      );
      rim.position.set(-s * 0.012, 0.0, 0.160);
      socketGroup.add(rim);

      // Dark expressive round pupil + dual crisp specular catchlights
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.092, 16, 12),
        new THREE.MeshBasicMaterial({ color: pupilFill }),
      );
      pupil.scale.set(1.0, 1.0, 0.45);
      pupil.position.set(-s * 0.016, 0.0, 0.268);
      socketGroup.add(pupil);

      const catchMain = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      catchMain.position.set(-s * 0.016 + 0.050, 0.046, 0.302);
      const catchSub = new THREE.Mesh(
        new THREE.SphereGeometry(0.017, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      catchSub.position.set(-s * 0.016 - 0.040, -0.040, 0.298);
      socketGroup.add(catchMain, catchSub);

      // Dynamic hemispherical upper eyelid: tucked cleanly behind crown when open (-1.22 rad),
      // sweeps down horizontally across half the green eyeball (-0.12 rad) during deadpan stare ("死鱼眼")!
      const lidGeo = new THREE.SphereGeometry(0.202, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
      const lid = new THREE.Mesh(
        lidGeo,
        new THREE.MeshBasicMaterial({ color: lidColor, side: THREE.DoubleSide }),
      );
      lid.position.set(-s * 0.012, 0.0, 0.095);
      lid.rotation.x = -1.22;
      socketGroup.add(lid);

      if (s < 0) {
        lidL = lid;
        pupilL = pupil;
      } else {
        lidR = lid;
        pupilR = pupil;
      }
      g.add(socketGroup);
    }

    // 2) Plump inflatable vocal-sac frog cheeks on left & right sides
    const cheekGeo = new THREE.SphereGeometry(0.165, 16, 12);
    const cheekMat = new THREE.MeshBasicMaterial({ color: palette.fur });
    const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
    cheekL.scale.set(1.18, 0.88, 0.92);
    cheekL.position.set(-0.48, -0.05, 0.25);
    const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
    cheekR.scale.set(1.18, 0.88, 0.92);
    cheekR.position.set(0.48, -0.05, 0.25);
    g.add(cheekL, cheekR);

    // 3) Wide frog grin arc + dynamic belly-laugh open mouth cavity
    const smileArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.020, 10, 28, Math.PI * 0.78),
      new THREE.MeshBasicMaterial({ color: mouthFill }),
    );
    smileArc.position.set(0, 0.07, 0.535);
    smileArc.rotation.set(0.16, 0, Math.PI + (Math.PI - Math.PI * 0.78) * 0.5);
    g.add(smileArc);

    const laughMouth = new THREE.Group();
    laughMouth.position.set(0, 0.01, 0.530);
    laughMouth.visible = false;
    const cavity = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 14),
      new THREE.MeshBasicMaterial({ color: '#be123c' }),
    );
    cavity.scale.set(1.38, 0.68, 0.32);
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#fb7185' }),
    );
    tongue.scale.set(1.25, 0.45, 0.35);
    tongue.position.set(0, -0.045, 0.04);
    laughMouth.add(cavity, tongue);
    g.add(laughMouth);

    const rig: FrogHeadRig3D = {
      lidL,
      lidR,
      pupilL,
      pupilR,
      cheekL,
      cheekR,
      smileArc,
      laughMouth,
    };
    g.userData.frogRig = rig;
  } else if (species === 'robot') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.30, 0.12),
      new THREE.MeshBasicMaterial({ color: '#111827', transparent: true, opacity: 0.86 }),
    );
    visor.position.set(0, 0.04, 0.47);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.26, 10),
      new THREE.MeshBasicMaterial({ color: '#94a3b8' }),
    );
    stem.position.set(0, 0.56, 0.02);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 12, 10),
      new THREE.MeshBasicMaterial({ color: palette.accent || '#38bdf8' }),
    );
    orb.position.set(0, 0.71, 0.02);
    g.add(visor, stem, orb);
  }
  return g.children.length > 0 ? g : null;
}

export function updateArchetypeHeadExtras3D(
  group: THREE.Group | null | undefined,
  state: {
    squint: number;
    laughOpen: number;
    cheekPuff: number;
    gazeX?: number;
    gazeY?: number;
  },
): void {
  if (!group) return;
  const rig = group.userData.frogRig as FrogHeadRig3D | undefined;
  if (!rig) return;

  const sq = Math.max(0, Math.min(1, state.squint));
  const laugh = Math.max(0, Math.min(1, state.laughOpen));
  const puff = Math.max(0, Math.min(1, state.cheekPuff));
  const gx = Math.max(-0.045, Math.min(0.045, (state.gazeX ?? 0) * 0.045));
  const gy = Math.max(-0.035, Math.min(0.035, (state.gazeY ?? 0) * 0.035));

  const lidAngle = Math.min(0.18, -1.22 + sq * 1.48);
  rig.lidL.rotation.x = lidAngle;
  rig.lidR.rotation.x = lidAngle;

  rig.pupilL.position.set(0.016 + gx, gy, 0.268);
  rig.pupilR.position.set(-0.016 + gx, gy, 0.268);

  const cheekMul = 1.0 + puff * 0.24 + laugh * 0.16;
  rig.cheekL.scale.set(1.18 * cheekMul, 0.88 * cheekMul, 0.92 * cheekMul);
  rig.cheekR.scale.set(1.18 * cheekMul, 0.88 * cheekMul, 0.92 * cheekMul);

  if (laugh > 0.16) {
    rig.laughMouth.visible = true;
    rig.smileArc.visible = false;
    rig.laughMouth.scale.set(1.0 + laugh * 0.20, 0.55 + laugh * 0.75, 1.0);
  } else {
    rig.laughMouth.visible = false;
    rig.smileArc.visible = true;
    // Flatten mouth into a deadpan line during intense deadpan stare
    rig.smileArc.scale.set(1.0, sq > 0.48 ? 0.18 : 1.0, 1.0);
    rig.smileArc.position.y = sq > 0.48 ? 0.00 : 0.07;
  }
}

export class SpritePackRenderer3D {
  public readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly texCache = new Map<string, THREE.Texture>();
  private activeSrc = '';

  constructor() {
    const geo = new THREE.PlaneGeometry(1.75, 1.75);
    geo.translate(0, 0.82, 0);
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 18;
    this.group.add(this.mesh);
    this.group.visible = false;
  }

  private getOrLoadTexture(src: string): THREE.Texture | null {
    const hit = this.texCache.get(src);
    if (hit) return hit;
    if (typeof Image === 'undefined') return null;
    if (this.texCache.size >= 24) {
      const oldest = this.texCache.keys().next().value;
      if (oldest) {
        this.texCache.get(oldest)?.dispose();
        this.texCache.delete(oldest);
      }
    }
    const img = new Image();
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    img.onload = () => {
      tex.needsUpdate = true;
    };
    img.src = src;
    this.texCache.set(src, tex);
    return tex;
  }

  public update(
    pack: SpritePackConfig | undefined | null,
    state: SpriteFrameInputState,
    elapsedSec: number,
  ): boolean {
    if (!pack) {
      this.group.visible = false;
      return false;
    }
    const { src } = selectSpriteFrame(pack, state);
    const tex = this.getOrLoadTexture(src);
    if (!tex) {
      this.group.visible = false;
      return false;
    }
    if (src !== this.activeSrc) {
      this.activeSrc = src;
      this.mesh.material.map = tex;
      this.mesh.material.needsUpdate = true;
    }
    const pawEnergy = (state.leftDown ? 0.5 : 0) + (state.rightDown ? 0.5 : 0);
    const deform = computeSpriteBreathDeform(elapsedSec, pawEnergy, state.sleeping);
    this.mesh.scale.set(deform.scaleX, deform.scaleY, 1);
    this.mesh.rotation.z = deform.tiltRad;
    this.mesh.position.set(0, 0.04 - deform.offsetY * 0.25, 0.32);
    this.group.visible = true;
    return true;
  }

  public dispose(): void {
    for (const tex of this.texCache.values()) {
      tex.dispose();
    }
    this.texCache.clear();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export function buildAccessoryGroup3D(def: AccessoryDef): THREE.Group {
  const group = new THREE.Group();
  group.name = `studio-acc-${def.id}`;
  for (const prim of def.primitives) {
    let geo: THREE.BufferGeometry;
    switch (prim.kind) {
      case 'cylinder':
        geo = new THREE.CylinderGeometry(1, 1, 1, 16);
        break;
      case 'sphere':
        geo = new THREE.SphereGeometry(1, 16, 12);
        break;
      case 'cone':
        geo = new THREE.ConeGeometry(1, 1, 16);
        break;
      case 'torus':
        geo = new THREE.TorusGeometry(1, 0.28, 10, 20);
        break;
      case 'box':
      default:
        geo = new THREE.BoxGeometry(1, 1, 1);
        break;
    }
    const mat = new THREE.MeshBasicMaterial({
      color: prim.color,
      transparent: prim.opacity !== undefined && prim.opacity < 1,
      opacity: prim.opacity ?? 1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(prim.pos[0], prim.pos[1], prim.pos[2]);
    if (prim.rot) {
      mesh.rotation.set(prim.rot[0], prim.rot[1], prim.rot[2]);
    }
    mesh.scale.set(prim.scale[0], prim.scale[1], prim.scale[2]);
    group.add(mesh);
  }
  return group;
}

export function disposeAccessoryGroup3D(group: THREE.Group | null | undefined): void {
  if (!group) return;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) m.dispose();
    } else if (mat) {
      mat.dispose();
    }
  });
}

export class ProceduralPartner3D {
  public readonly root = new THREE.Group();
  private readonly avatarGroup = new THREE.Group();
  private readonly bodyMesh: THREE.Mesh;
  private readonly bellyMesh: THREE.Mesh;
  private readonly headMesh: THREE.Mesh;
  private readonly headGroup = new THREE.Group();
  private readonly eyeL: THREE.Mesh;
  private readonly eyeR: THREE.Mesh;
  private readonly earL = new THREE.Group();
  private readonly earR = new THREE.Group();
  private readonly pawL: THREE.Mesh;
  private readonly pawR: THREE.Mesh;
  private readonly bodyMat = new THREE.MeshBasicMaterial({ color: '#141314' });
  private readonly bellyMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });
  private readonly earMat = new THREE.MeshBasicMaterial({ color: '#141314' });
  private readonly eyeMat = new THREE.MeshBasicMaterial({ color: '#d4f044' });
  private readonly pawMat = new THREE.MeshBasicMaterial({ color: '#141314' });
  private readonly sprite3d = new SpritePackRenderer3D();
  private headExtras: THREE.Group | null = null;
  private spotGroup: THREE.Group | null = null;
  private accessoryGroups: THREE.Group[] = [];
  private activeSkinKey = '';
  private activeSpecies: SpeciesArchetype = 'cat';

  constructor() {
    this.root.visible = false;
    this.bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 18), this.bodyMat);
    this.bodyMesh.scale.set(1.06, 1.15, 0.94);
    this.bodyMesh.position.set(0, 0.56, 0);

    this.bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), this.bellyMat);
    this.bellyMesh.scale.set(1.04, 1.02, 0.42);
    this.bellyMesh.position.set(0, 0.50, 0.34);
    this.bellyMesh.visible = false;

    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 18), this.bodyMat);
    this.headGroup.position.set(0, 1.18, 0.06);
    this.headGroup.add(this.headMesh);

    const eyeGeo = new THREE.SphereGeometry(0.068, 12, 10);
    this.eyeL = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeL.position.set(-0.16, 0.02, 0.38);
    this.eyeR = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeR.position.set(0.16, 0.02, 0.38);
    this.headGroup.add(this.eyeL, this.eyeR);

    const earGeo = new THREE.ConeGeometry(0.13, 0.28, 12);
    const eMeshL = new THREE.Mesh(earGeo, this.earMat);
    eMeshL.position.y = 0.12;
    this.earL.position.set(-0.24, 0.34, 0);
    this.earL.add(eMeshL);

    const eMeshR = new THREE.Mesh(earGeo, this.earMat);
    eMeshR.position.y = 0.12;
    this.earR.position.set(0.24, 0.34, 0);
    this.earR.add(eMeshR);
    this.headGroup.add(this.earL, this.earR);

    const pawGeo = new THREE.SphereGeometry(0.11, 14, 10);
    this.pawL = new THREE.Mesh(pawGeo, this.pawMat);
    this.pawL.scale.set(1.08, 0.78, 1.12);
    this.pawL.position.set(-0.24, 0.24, 0.40);
    this.pawR = new THREE.Mesh(pawGeo, this.pawMat);
    this.pawR.scale.set(1.08, 0.78, 1.12);
    this.pawR.position.set(0.24, 0.24, 0.40);

    this.avatarGroup.add(this.bodyMesh, this.bellyMesh, this.headGroup, this.pawL, this.pawR);
    this.root.add(this.avatarGroup, this.sprite3d.group);
  }

  public syncAppearance(
    skin: CatSkinConfig,
    equipped?: EquippedAccessoriesMap | null,
    catalog?: ReadonlyMap<string, AccessoryDef>,
  ): void {
    const accSig = equipped ? JSON.stringify(equipped) : '';
    const key = `${skin.id}|${skin.furColor}|${skin.eyeColorTop}|${skin.pawColor ?? ''}|${skin.speciesArchetype ?? 'cat'}|${skin.spritePack?.idle ?? ''}|${accSig}`;
    if (key === this.activeSkinKey) return;
    this.activeSkinKey = key;

    const resolved = resolveCustomSkin(skin);
    const species = normalizeSpeciesArchetype(skin.speciesArchetype);
    this.activeSpecies = species;
    const spec = getArchetypeAnatomy(species);

    this.bodyMat.color.set(resolved.furColor);
    this.earMat.color.set(resolved.earOuterColor);
    this.eyeMat.color.set(resolved.eyeColorTop);
    this.pawMat.color.set(resolved.pawColor);

    if (species === 'frog') {
      // Pear-shaped chubby frog torso + wide frog head
      this.bodyMesh.scale.set(1.22, 1.14, 1.04);
      this.headMesh.scale.set(1.26, 0.90, 1.02);
      this.eyeL.visible = false;
      this.eyeR.visible = false;
    } else {
      this.bodyMesh.scale.set(1.02, 1.15, 0.92);
      this.headMesh.scale.set(spec.headWidth, 1.0, 0.96);
      this.eyeL.visible = true;
      this.eyeR.visible = true;
    }

    if (resolved.bellyBibColor) {
      this.bellyMat.color.set(resolved.bellyBibColor);
      this.bellyMesh.visible = true;
    } else {
      this.bellyMesh.visible = false;
    }

    if (this.spotGroup) {
      this.avatarGroup.remove(this.spotGroup);
      disposeAccessoryGroup3D(this.spotGroup);
      this.spotGroup = null;
    }
    if (resolved.spots.length > 0 && resolved.maskColor) {
      // Subtle cocoa/calico dorsal bands for patterned companions such as Amazon Milk Frog
      const sg = new THREE.Group();
      for (const sgn of [-1, 1] as const) {
        const patch = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 12, 10),
          new THREE.MeshBasicMaterial({ color: resolved.maskColor }),
        );
        patch.scale.set(1.15, 0.45, 0.85);
        patch.position.set(sgn * 0.34, 0.72, 0.16);
        patch.rotation.z = sgn * -0.35;
        sg.add(patch);
      }
      this.spotGroup = sg;
      this.avatarGroup.add(sg);
    }

    this.earL.visible = spec.earStyle === 'ears';
    this.earR.visible = spec.earStyle === 'ears';
    this.earL.scale.set(spec.earScale, spec.earScale * spec.earLengthMul, spec.earScale);
    this.earR.scale.set(spec.earScale, spec.earScale * spec.earLengthMul, spec.earScale);

    if (this.headExtras) {
      this.headGroup.remove(this.headExtras);
      disposeAccessoryGroup3D(this.headExtras);
      this.headExtras = null;
    }
    this.headExtras = buildArchetypeHeadExtras3D(species, {
      fur: resolved.furColor,
      secondary: resolved.furSecondaryColor,
      accent: resolved.accentColor,
      nose: resolved.noseColor || '#ee8e9e',
      eyeTop: resolved.eyeColorTop,
      pupil: resolved.pupilColor,
      mouth: resolved.mouthColor || '#6b3410',
      eyelid: resolved.furSecondaryColor || resolved.furColor,
      mask: resolved.maskColor || undefined,
    });
    if (this.headExtras) {
      this.headGroup.add(this.headExtras);
    }

    for (const g of this.accessoryGroups) {
      g.parent?.remove(g);
      disposeAccessoryGroup3D(g);
    }
    this.accessoryGroups = [];
    if (equipped && catalog) {
      for (const slot of ACCESSORY_SLOTS) {
        if (!isCharacterBoundSlot(slot)) continue;
        const accId = equipped[slot];
        const def = accId ? catalog.get(accId) : undefined;
        if (!def) continue;
        const anchor = resolveAccessoryAnchor3D(slot, species);
        const grp = buildAccessoryGroup3D(def);
        grp.scale.setScalar(anchor.scale);
        if (slot === 'neck') {
          grp.position.set(anchor.pos[0], anchor.pos[1], anchor.pos[2]);
          this.avatarGroup.add(grp);
        } else {
          grp.position.set(anchor.pos[0], anchor.pos[1], anchor.pos[2]);
          this.headGroup.add(grp);
        }
        this.accessoryGroups.push(grp);
      }
    }
  }

  public updatePose(
    skin: CatSkinConfig | null,
    frame: DuoPoseFrame,
    homePos: THREE.Vector3,
    wUnitWorld: number,
    elapsedSec: number,
    equipped?: EquippedAccessoriesMap | null,
    catalog?: ReadonlyMap<string, AccessoryDef>,
  ): void {
    if (!skin || !frame.active || frame.partnerAlpha <= 0.02) {
      this.root.visible = false;
      return;
    }
    this.syncAppearance(skin, equipped, catalog);
    this.root.visible = true;
    this.root.position.set(
      homePos.x + frame.partnerXW * wUnitWorld,
      homePos.y + frame.partnerJumpW * wUnitWorld,
      homePos.z - 0.06,
    );
    this.root.rotation.set(0, -0.18, frame.partnerLeanRad);
    const scaleMul = skin.id === 'mini-naiwa' ? 0.72 : 0.86;
    this.root.scale.setScalar(scaleMul);

    if (skin.spritePack) {
      const shown = this.sprite3d.update(
        skin.spritePack,
        {
          leftDown: frame.partnerPawRaise > 0.35,
          rightDown: frame.partnerPawRaise > 0.65,
          blinking: Math.sin(elapsedSec * 2.1) > 0.97,
          happy: frame.mode === 'high-five' || frame.mode === 'sync-dance',
          sleeping: false,
        },
        elapsedSec,
      );
      this.avatarGroup.visible = !shown;
    } else {
      this.sprite3d.group.visible = false;
      this.avatarGroup.visible = true;
      this.earL.rotation.z = 0.15 + frame.partnerEarFlatten * 0.55;
      this.earR.rotation.z = -0.15 - frame.partnerEarFlatten * 0.55;
      this.pawL.position.y = 0.24 + frame.partnerPawRaise * 0.42;
      this.pawR.position.y = 0.24 + frame.partnerPawRaise * 0.26;
      if (this.activeSpecies === 'frog' && this.headExtras) {
        updateArchetypeHeadExtras3D(this.headExtras, {
          squint: frame.mode === 'confrontation' ? 0.54 : Math.sin(elapsedSec * 2.1) > 0.97 ? 0.9 : 0,
          laughOpen:
            frame.mode === 'high-five' || frame.mode === 'sync-dance'
              ? 0.55 + 0.35 * Math.abs(Math.sin(elapsedSec * 7.5))
              : 0,
          cheekPuff: 0.25 + frame.partnerPawRaise * 0.55,
          gazeX: frame.mode === 'confrontation' ? -0.8 : 0,
        });
      }
    }
  }

  public dispose(): void {
    this.sprite3d.dispose();
    if (this.headExtras) disposeAccessoryGroup3D(this.headExtras);
    if (this.spotGroup) disposeAccessoryGroup3D(this.spotGroup);
    for (const g of this.accessoryGroups) disposeAccessoryGroup3D(g);
    this.avatarGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.bodyMat.dispose();
    this.bellyMat.dispose();
    this.earMat.dispose();
    this.eyeMat.dispose();
    this.pawMat.dispose();
  }
}

export class KeyboardVfxLayer3D {
  public readonly group = new THREE.Group();
  private readonly rippleMeshes: Array<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>> = [];
  private readonly sparkleInst: THREE.InstancedMesh;
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpCol = new THREE.Color();

  constructor() {
    const ringGeo = new THREE.RingGeometry(0.70, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RIPPLE_WAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 26;
      this.rippleMeshes.push(mesh);
      this.group.add(mesh);
    }

    const starGeo = new THREE.PlaneGeometry(0.056, 0.056);
    starGeo.rotateX(-Math.PI / 2);
    const starMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.sparkleInst = new THREE.InstancedMesh(starGeo, starMat, MAX_VFX_PARTICLES);
    this.sparkleInst.count = 0;
    this.sparkleInst.frustumCulled = false;
    this.sparkleInst.renderOrder = 27;
    this.group.add(this.sparkleInst);
  }

  public sync(engine: KeyboardVfxEngine, surfaceY: number, accentHex: string): void {
    for (let i = 0; i < MAX_RIPPLE_WAVES; i++) {
      const r = engine.ripples[i];
      const mesh = this.rippleMeshes[i];
      if (!r.active) {
        mesh.visible = false;
        continue;
      }
      const u = Math.min(1, r.age / Math.max(0.05, r.duration));
      const rad = Math.max(0.05, r.maxRadius * (0.20 + 0.90 * u));
      mesh.visible = true;
      mesh.position.set(r.x, surfaceY, r.y);
      mesh.scale.setScalar(rad);
      mesh.material.color.set(accentHex);
      mesh.material.opacity = (1 - u) * 0.88;
    }

    let liveCount = 0;
    for (let i = 0; i < MAX_VFX_PARTICLES; i++) {
      const p = engine.particles[i];
      if (!p.active) continue;
      const u = Math.min(1, p.age / Math.max(0.05, p.life));
      const lift = Math.sin(u * Math.PI) * 0.13;
      this.tmpPos.set(p.x, surfaceY + 0.012 + lift, p.y);
      this.tmpScale.setScalar(p.size * 1.25 * (1 - u * 0.65));
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.sparkleInst.setMatrixAt(liveCount, this.tmpMat);
      this.tmpCol.setHSL(0.14 + p.hue * 0.35, 0.96, 0.66);
      this.sparkleInst.setColorAt(liveCount, this.tmpCol);
      liveCount++;
    }
    this.sparkleInst.count = liveCount;
    if (liveCount > 0) {
      this.sparkleInst.instanceMatrix.needsUpdate = true;
      if (this.sparkleInst.instanceColor) {
        this.sparkleInst.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    const sharedGeo = this.rippleMeshes[0]?.geometry;
    sharedGeo?.dispose();
    for (const m of this.rippleMeshes) {
      m.material.dispose();
    }
    this.sparkleInst.geometry.dispose();
    (this.sparkleInst.material as THREE.Material).dispose();
  }
}

export { NaiwaV4Stage, type NaiwaVisualStyle, type KeyRuntimeEntryV4 } from './naiwaV4Stage.ts';
export {
  solveChordLimbAssignment,
  evalCrossLeggedFootBezier,
  segmentsProperlyIntersect2D,
  getEffectorBadgeMeta,
  type LimbEffectorId,
  type ChordKeyTarget,
  type ChordAssignmentResult,
} from './chordLimbAllocator.ts';
