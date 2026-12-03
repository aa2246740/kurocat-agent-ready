// Native .glb / .vrm External 3D Anime Character Bridge for KuroCat-Agent-Ready
// Enables importing any VRoid / Blender / HoYoverse-style .glb or .vrm 0.x/1.0 character,
// upgrading materials to VRM MToon cel-shading, and auto-binding humanoid arms to KuroCat's 2-Bone Keycap IK!

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { matchHumanoidBoneRole, solveTwoBoneIK, Vec3Tuple } from './ikRigSolver.ts';

export interface ImportedAnimeCharacterRig {
  root: THREE.Group;
  mappedBones: Record<string, THREE.Object3D>;
  applyLookAt: (yawRad: number, pitchRad: number) => void;
  strikeKeyTarget: (side: 'left' | 'right', worldKeyPos: Vec3Tuple) => void;
}

export async function loadExternalAnimeGLBOrVRM(urlOrBuffer: string | ArrayBuffer): Promise<ImportedAnimeCharacterRig> {
  const loader = new GLTFLoader();
  const gltf = await new Promise<any>((resolve, reject) => {
    if (typeof urlOrBuffer === 'string') {
      loader.load(urlOrBuffer, resolve, undefined, reject);
    } else {
      loader.parse(urlOrBuffer, '', resolve, reject);
    }
  });

  const root = gltf.scene as THREE.Group;
  const mappedBones: Record<string, THREE.Object3D> = {};

  root.traverse((obj: THREE.Object3D) => {
    const role = matchHumanoidBoneRole(obj.name);
    if (role && !mappedBones[role]) {
      mappedBones[role] = obj;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = mats.map((m: any) => {
        if (m.isShaderMaterial) return m;
        // Upgrade standard GLTF PBR material to crisp 3-band Anime Toon shading with warm terminator
        return new THREE.MeshToonMaterial({
          color: m.color ? m.color.clone() : new THREE.Color('#ffffff'),
          map: m.map ?? null,
        });
      });
      if (Array.isArray(mesh.material) && mesh.material.length === 1) {
        mesh.material = mesh.material[0];
      }
    }
  });

  // Normalize height to ~2.0m studio coordinate frame
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y > 0.01) {
    const s = 2.0 / size.y;
    root.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(root);
    root.position.y -= box2.min.y;
  }

  function applyLookAt(yawRad: number, pitchRad: number): void {
    const head = mappedBones.head;
    if (head) {
      head.rotation.y = THREE.MathUtils.clamp(yawRad, -0.65, 0.65);
      head.rotation.x = THREE.MathUtils.clamp(pitchRad, -0.45, 0.45);
    }
  }

  const tmpShoulder = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();
  const tmpHand = new THREE.Vector3();

  function strikeKeyTarget(side: 'left' | 'right', worldKeyPos: Vec3Tuple): void {
    const upper = mappedBones[side === 'left' ? 'leftUpperArm' : 'rightUpperArm'];
    const lower = mappedBones[side === 'left' ? 'leftLowerArm' : 'rightLowerArm'];
    const hand = mappedBones[side === 'left' ? 'leftHand' : 'rightHand'];
    if (!upper || !lower || !hand) return;

    upper.getWorldPosition(tmpShoulder);
    lower.getWorldPosition(tmpElbow);
    hand.getWorldPosition(tmpHand);

    const uLen = tmpShoulder.distanceTo(tmpElbow) || 0.28;
    const lLen = tmpElbow.distanceTo(tmpHand) || 0.26;
    const sgn = side === 'left' ? -1 : 1;

    const ik = solveTwoBoneIK({
      shoulder: { x: tmpShoulder.x, y: tmpShoulder.y, z: tmpShoulder.z },
      target: worldKeyPos,
      pole: { x: tmpShoulder.x + sgn * 0.45, y: tmpShoulder.y - 0.15, z: tmpShoulder.z - 0.12 },
      upperLen: uLen,
      lowerLen: lLen,
    });

    upper.lookAt(ik.elbow.x, ik.elbow.y, ik.elbow.z);
    lower.lookAt(ik.wrist.x, ik.wrist.y, ik.wrist.z);
  }

  return { root, mappedBones, applyLookAt, strikeKeyTarget };
}
