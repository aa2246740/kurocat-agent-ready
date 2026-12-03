// VRM 1.0 MToon 3-Band Cel-Shader + Studio Soft-SSS Vinyl Shader + GPU Skeletal/SpringBone Deformation
// Reference spec: VRMC_materials_mtoon-1.0 (@pixiv/three-vrm-materials-mtoon) & IMG_7646 studio vinyl lighting

import * as THREE from 'three';

export interface NaiwaV2Palette {
  id: string;
  name: string;
  crownYellow: [number, number, number]; // perceptual sRGB 0..1
  bodyYellow: [number, number, number];
  hipWarmYellow: [number, number, number];
  bellyCream: [number, number, number];
  blushCoral: [number, number, number];
  limbOliveMid: [number, number, number];
  limbOliveDark: [number, number, number];
  mouthLine: [number, number, number];
  irisOuter: [number, number, number];
  irisInner: [number, number, number];
  outlineInk: [number, number, number];
  shadowTint: [number, number, number];
}

export function hexSRGB(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const NAIWA_V2_PALETTES: Record<string, NaiwaV2Palette> = {
  'naiwa-classic': {
    id: 'naiwa-classic',
    name: '经典本尊大奶蛙 (IMG_7646 1:1)',
    crownYellow: hexSRGB('#fbd85d'),
    bodyYellow: hexSRGB('#f4be3b'),
    hipWarmYellow: hexSRGB('#e69d28'),
    bellyCream: hexSRGB('#e8cf96'),
    blushCoral: hexSRGB('#e28e54'),
    limbOliveMid: hexSRGB('#755b29'),
    limbOliveDark: hexSRGB('#483717'),
    mouthLine: hexSRGB('#3d2e16'),
    irisOuter: hexSRGB('#6c9b66'),
    irisInner: hexSRGB('#b2d8a6'),
    outlineInk: hexSRGB('#573e1b'),
    shadowTint: [0.92, 0.74, 0.46],
  },
  'milk-frog': {
    id: 'milk-frog',
    name: '亚马逊蓝趾牛奶蛙 (二游冰蓝款)',
    crownYellow: hexSRGB('#f2f9ff'),
    bodyYellow: hexSRGB('#dcedfc'),
    hipWarmYellow: hexSRGB('#bae0fa'),
    bellyCream: hexSRGB('#ffffff'),
    blushCoral: hexSRGB('#f472b6'),
    limbOliveMid: hexSRGB('#38bdf8'),
    limbOliveDark: hexSRGB('#0284c7'),
    mouthLine: hexSRGB('#334155'),
    irisOuter: hexSRGB('#b45309'),
    irisInner: hexSRGB('#fde047'),
    outlineInk: hexSRGB('#1e3a5f'),
    shadowTint: [0.77, 0.85, 0.96],
  },
  'sprout-pond': {
    id: 'sprout-pond',
    name: '荷塘抹茶嫩芽奶蛙',
    crownYellow: hexSRGB('#ecfccb'),
    bodyYellow: hexSRGB('#bef264'),
    hipWarmYellow: hexSRGB('#a3e635'),
    bellyCream: hexSRGB('#fefce8'),
    blushCoral: hexSRGB('#fb7185'),
    limbOliveMid: hexSRGB('#4d7c0f'),
    limbOliveDark: hexSRGB('#365314'),
    mouthLine: hexSRGB('#365314'),
    irisOuter: hexSRGB('#0f766e'),
    irisInner: hexSRGB('#5eead4'),
    outlineInk: hexSRGB('#2d4710'),
    shadowTint: [0.78, 0.89, 0.56],
  },
};

export interface AnimeDeformUniforms {
  uKeyDir: { value: THREE.Vector3 };
  uFillDir: { value: THREE.Vector3 };
  uRimDir: { value: THREE.Vector3 };
  uShadowTint: { value: THREE.Vector3 };
  uMouthLineCol: { value: THREE.Vector3 };
  uMouthOpen: { value: number };
  uMouthSmile: { value: number };
  uIsCel: { value: number };
  uHeadYaw: { value: number };
  uHeadPitch: { value: number };
  uBellyJiggle: { value: number };
  uBreathe: { value: number };
  uApplyBodyDeform: { value: number };
}

export const BODY_DEFORM_GLSL = /* glsl */ `
  uniform float uHeadYaw;
  uniform float uHeadPitch;
  uniform float uBellyJiggle;
  uniform float uBreathe;
  uniform float uApplyBodyDeform;

  vec3 deformNaiwaVertex(vec3 p, inout vec3 n) {
    if (uApplyBodyDeform < 0.5) return p;

    vec3 q = p;

    // 1. Pot-belly breathing & SpringBone jiggle (centered around y=1.02, z>0)
    float bellyWeight = exp(-pow((q.y - 1.02) / 0.42, 2.0)) * smoothstep(-0.08, 0.28, q.z);
    q.z += bellyWeight * (uBreathe * 0.018 + uBellyJiggle * 0.045);
    q.y += bellyWeight * uBellyJiggle * 0.032;
    q.x *= 1.0 + bellyWeight * (uBreathe * 0.014 - uBellyJiggle * 0.018);

    // 2. Smooth Neck/Head LookAt rotation (pivot at neck base y=1.52, z=0.02)
    float headWeight = smoothstep(1.36, 1.74, q.y);
    if (headWeight > 0.001) {
      vec3 pivot = vec3(0.0, 1.52, 0.02);
      vec3 rel = q - pivot;

      // Pitch around X
      float cp = cos(uHeadPitch * headWeight);
      float sp = sin(uHeadPitch * headWeight);
      rel = vec3(rel.x, rel.y * cp - rel.z * sp, rel.y * sp + rel.z * cp);
      n = vec3(n.x, n.y * cp - n.z * sp, n.y * sp + n.z * cp);

      // Yaw around Y
      float cy = cos(uHeadYaw * headWeight);
      float sy = sin(uHeadYaw * headWeight);
      rel = vec3(rel.x * cy + rel.z * sy, rel.y, -rel.x * sy + rel.z * cy);
      n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);

      q = pivot + rel;
    }

    return q;
  }
`;

export function createAnimeDeformUniforms(opts: {
  pal: NaiwaV2Palette;
  style: 'soft-sss' | 'anime-mtoon';
  applyBodyDeform?: boolean;
}): AnimeDeformUniforms {
  return {
    uKeyDir: { value: new THREE.Vector3(0.46, 0.68, 0.74).normalize() },
    uFillDir: { value: new THREE.Vector3(-0.68, 0.34, 0.48).normalize() },
    uRimDir: { value: new THREE.Vector3(-0.28, 0.56, -0.78).normalize() },
    uShadowTint: { value: new THREE.Vector3(...opts.pal.shadowTint) },
    uMouthLineCol: { value: new THREE.Vector3(...opts.pal.mouthLine) },
    uMouthOpen: { value: 0.0 },
    uMouthSmile: { value: 0.05 },
    uIsCel: { value: opts.style === 'anime-mtoon' ? 1.0 : 0.0 },
    uHeadYaw: { value: 0.0 },
    uHeadPitch: { value: 0.0 },
    uBellyJiggle: { value: 0.0 },
    uBreathe: { value: 0.0 },
    uApplyBodyDeform: { value: opts.applyBodyDeform !== false ? 1.0 : 0.0 },
  };
}

export function createNaiwaSkinMaterial(uniforms: AnimeDeformUniforms, drawMouth = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uDrawMouth: { value: drawMouth ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aAO;
      ${BODY_DEFORM_GLSL}

      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vRestPos;
      varying vec3 vColorSRGB;
      varying float vAO;

      void main() {
        vColorSRGB = color;
        vAO = aAO;
        vRestPos = position;
        vec3 n = normalize(normal);
        vec3 defPos = deformNaiwaVertex(position, n);
        vec4 worldPos = modelMatrix * vec4(defPos, 1.0);
        vPosW = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uKeyDir;
      uniform vec3 uFillDir;
      uniform vec3 uRimDir;
      uniform vec3 uShadowTint;
      uniform vec3 uMouthLineCol;
      uniform float uMouthOpen;
      uniform float uMouthSmile;
      uniform float uIsCel;
      uniform float uDrawMouth;

      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vRestPos;
      varying vec3 vColorSRGB;
      varying float vAO;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 baseCol = vColorSRGB;

        // Infinite-resolution screen-space anti-aliased frog mouth on snout (vRestPos stays locked to face!)
        if (uDrawMouth > 0.5 && vRestPos.z > 0.16 && abs(vRestPos.x) < 0.125) {
          float arch = uMouthSmile * 0.9 * (vRestPos.x * vRestPos.x);
          float curveY = 1.772 + arch;
          if (uMouthOpen < 0.04) {
            float dy = abs(vRestPos.y - curveY);
            float xTaper = 1.0 - smoothstep(0.088, 0.118, abs(vRestPos.x));
            float fw = max(fwidth(vRestPos.y), 0.0016);
            float lineAlpha = (1.0 - smoothstep(0.0015, 0.0015 + fw * 1.35, dy)) * xTaper;
            float lipShade = (1.0 - smoothstep(0.0, 0.015, abs(vRestPos.y - (curveY - 0.005)))) * xTaper * 0.14;
            baseCol *= (1.0 - lipShade);
            baseCol = mix(baseCol, uMouthLineCol, lineAlpha * 0.90);
          } else {
            // Expressive Anime D-Mouth with coral-pink tongue & subtle upper lip line
            float rx = vRestPos.x / (0.092 + 0.025 * uMouthOpen);
            float cy = curveY - 0.022 * uMouthOpen;
            float ry = (vRestPos.y - cy) / (0.044 * uMouthOpen + 0.004);
            // Flatten upper edge slightly for classic anime happy laugh mouth!
            float asym = ry > 0.0 ? ry * 1.45 : ry * 0.92;
            float dEll = sqrt(rx * rx + asym * asym);
            float fw = max(fwidth(dEll), 0.03);
            float inMouth = 1.0 - smoothstep(0.96 - fw, 0.96 + fw, dEll);
            float rimLine = (1.0 - smoothstep(0.92, 1.06, dEll)) * (1.0 - inMouth);
            float tongue = smoothstep(-0.10, -0.58, ry) * (1.0 - smoothstep(0.55, 0.85, abs(rx)));
            vec3 cavityCol = mix(vec3(0.56, 0.16, 0.19), vec3(0.95, 0.50, 0.55), tongue);
            baseCol = mix(baseCol, uMouthLineCol, rimLine * 0.65);
            baseCol = mix(baseCol, cavityCol, inMouth);
          }
        }

        float ndl = dot(N, uKeyDir);
        float fill = dot(N, uFillDir) * 0.5 + 0.5;
        vec3 shadeCol = baseCol * uShadowTint;

        vec3 outCol;
        if (uIsCel > 0.5) {
          // VRM 1.0 MToon Cel-Shading
          float shading = ndl + 0.14;
          float celFactor = smoothstep(-0.05, 0.07, shading * vAO);
          float sssEdge = smoothstep(-0.12, -0.02, shading) * (1.0 - smoothstep(0.0, 0.10, shading));
          outCol = mix(shadeCol, baseCol * 1.02, celFactor);
          outCol += baseCol * vec3(0.08, 0.02, -0.02) * sssEdge;

          float hiBand = smoothstep(0.68, 0.76, ndl);
          outCol = mix(outCol, min(baseCol * 1.06 + vec3(0.03), vec3(1.0)), hiBand * 0.50);

          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
          float rim = smoothstep(0.46, 0.62, fres * (0.42 + 0.58 * max(dot(N, uRimDir), 0.0)));
          outCol += vec3(0.11, 0.11, 0.07) * rim;
        } else {
          // Studio Soft-Box Subsurface Vinyl (IMG_7646 1:1)
          float wrap = clamp((ndl + 0.56) / 1.56, 0.0, 1.0);
          wrap = smoothstep(0.02, 0.98, wrap);
          outCol = mix(shadeCol, baseCol * 1.02, wrap);

          float sky = N.y * 0.5 + 0.5;
          outCol *= mix(0.94, 1.03, sky * 0.56 + fill * 0.44);

          vec3 H = normalize(uKeyDir + V);
          float spec = pow(max(dot(N, H), 0.0), 24.0);
          outCol += vec3(1.0, 0.99, 0.94) * spec * 0.055;

          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          outCol += vec3(1.0, 0.98, 0.90) * fres * 0.058;
        }

        outCol *= mix(uShadowTint * 0.90, vec3(1.0), vAO);
        gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
      }
    `,
  });
}

export function createNaiwaOutlineMaterial(
  uniforms: AnimeDeformUniforms,
  colorSRGB: [number, number, number],
  thickness = 0.0065
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    uniforms: {
      ...uniforms,
      uColor: { value: new THREE.Vector3(...colorSRGB) },
      uThickness: { value: thickness },
    },
    vertexShader: /* glsl */ `
      attribute float aOutlineW;
      uniform float uThickness;
      uniform float uIsCel;
      ${BODY_DEFORM_GLSL}

      varying float vAlpha;
      void main() {
        vec3 n = normalize(normal);
        vec3 defPos = deformNaiwaVertex(position, n);
        float w = uIsCel > 0.5 ? uThickness : 0.0;
        vec3 extruded = defPos + n * (w * aOutlineW);
        vAlpha = uIsCel > 0.5 ? 0.92 : 0.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        gl_FragColor = vec4(uColor, vAlpha);
      }
    `,
  });
}

export interface FrogEyeController {
  group: THREE.Group;
  uniforms: {
    uIrisOuter: { value: THREE.Vector3 };
    uIrisInner: { value: THREE.Vector3 };
    uLidColor: { value: THREE.Vector3 };
    uGazeOffset: { value: THREE.Vector2 };
    uStyleCel: { value: number };
    uUpperLid: { value: number }; // 0 = open, 0.48 = deadpan half-lid, 1.0 = full blink
    uHappyArc: { value: number }; // 0..1 happy squint
  };
}

export function createRefractedFrogEyeV2(opts: {
  side: number;
  pal: NaiwaV2Palette;
  style: 'soft-sss' | 'anime-mtoon';
}): FrogEyeController {
  const g = new THREE.Group();
  const radius = 0.073; // Larger, super expressive inset IMG_7646 proportion!
  const eyeGeo = new THREE.SphereGeometry(radius, 44, 44);

  const eyeUniforms = {
    uIrisOuter: { value: new THREE.Vector3(...opts.pal.irisOuter) },
    uIrisInner: { value: new THREE.Vector3(...opts.pal.irisInner) },
    uLidColor: { value: new THREE.Vector3(...opts.pal.crownYellow) },
    uGazeOffset: { value: new THREE.Vector2(-opts.side * 0.16, -0.03) },
    uStyleCel: { value: opts.style === 'anime-mtoon' ? 1.0 : 0.0 },
    uUpperLid: { value: 0.0 },
    uHappyArc: { value: 0.0 },
  };

  const eyeMat = new THREE.ShaderMaterial({
    uniforms: eyeUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uIrisOuter;
      uniform vec3 uIrisInner;
      uniform vec3 uLidColor;
      uniform vec2 uGazeOffset;
      uniform float uStyleCel;
      uniform float uUpperLid;
      uniform float uHappyArc;

      varying vec3 vLocalPos;

      void main() {
        vec2 uv = vLocalPos.xy;
        float rIris = length(uv);
        float rPupil = length(uv - uGazeOffset);

        // Luminous sage-celadon translucent iris matching IMG_7646
        float innerGlow = 1.0 - smoothstep(0.16, 0.86, rIris);
        vec3 irisCol = mix(uIrisOuter, uIrisInner, innerGlow * 0.90);
        // Soft orbital top-rim shading
        irisCol *= mix(0.83, 1.04, smoothstep(0.62, -0.22, uv.y));

        // Large deep glossy obsidian pupil
        float fw = max(fwidth(rPupil), 0.014);
        float pupilMask = 1.0 - smoothstep(0.47 - fw, 0.47 + fw, rPupil);
        vec3 col = mix(irisCol, vec3(0.045, 0.05, 0.045), pupilMask);

        // Corneal studio reflection + Anime secondary starlight catchlight
        vec2 hl1 = uv - (uGazeOffset * 0.35 + vec2(-0.18, 0.24));
        vec2 hl2 = uv - (uGazeOffset * 0.35 + vec2(0.18, -0.20));
        float c1 = (1.0 - smoothstep(0.055, 0.095, length(hl1))) * mix(0.36, 0.94, uStyleCel);
        float c2 = (1.0 - smoothstep(0.026, 0.046, length(hl2))) * uStyleCel * 0.82;
        col += vec3(1.0, 0.99, 0.96) * (c1 + c2);

        // Smooth eyelid sweep (deadpan half-lid or full blink)
        if (uUpperLid > 0.01) {
          float lidThreshold = mix(0.95, -0.95, uUpperLid);
          float lidMask = smoothstep(lidThreshold - 0.05, lidThreshold + 0.05, uv.y);
          float creaseLine = (1.0 - smoothstep(0.0, 0.045, abs(uv.y - lidThreshold))) * (1.0 - uUpperLid * 0.5);
          vec3 lidShade = mix(uLidColor * 0.96, vec3(0.32, 0.25, 0.12), creaseLine * 0.65);
          col = mix(col, lidShade, lidMask);
        }

        // Happy curved lower-lid squint during belly-laugh!
        if (uHappyArc > 0.01) {
          float arch = -0.35 + uHappyArc * 0.65 - 0.42 * (uv.x * uv.x);
          float lowMask = 1.0 - smoothstep(arch - 0.05, arch + 0.05, uv.y);
          col = mix(col, uLidColor * 0.96, lowMask * uHappyArc);
        }

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(eyeGeo, eyeMat);
  mesh.scale.set(1.0, 1.04, 0.80);
  g.add(mesh);

  return { group: g, uniforms: eyeUniforms };
}
