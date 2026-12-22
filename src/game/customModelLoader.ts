import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import soldierGlbUrl from '../assets/models/Soldier.glb?url';
import type { CharacterRig } from './models';
import type { WorldTextures } from './textures';

export interface CustomModelLoadOptions {
  scaleMultiplier?: number;
  flip180?: boolean;
  isTeammate?: boolean;
}

type ClipKey = 'idle' | 'walk' | 'run' | 'jump' | 'crouch' | 'prone';

function makeDummyGroup(name: string): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  return g;
}

function normalizeBoneName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^mixamorig[:_\d]*/i, '')
    .replace(/^(bip001|bip01|jbip|armature|skeleton|rig|chr|root|valvebiped)[:_|\s-]*/i, '')
    .replace(/[^a-z0-9]/g, '');
}

function findBone(nodes: THREE.Object3D[], patterns: RegExp[]): THREE.Object3D | null {
  for (const pat of patterns) {
    const match = nodes.find((n) => pat.test(normalizeBoneName(n.name)));
    if (match) return match;
  }
  return null;
}

function classifyClips(
  mixer: THREE.AnimationMixer,
  clips: THREE.AnimationClip[]
): Partial<Record<ClipKey, THREE.AnimationAction>> {
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  if (clips.length === 0) return actions;

  const findClip = (regex: RegExp) => clips.find((c) => regex.test(c.name));

  const idleClip = findClip(/idle|stand|breath|wait|aim/i) || clips[0];
  const walkClip = findClip(/walk|jog|move|locomotion/i);
  const runClip = findClip(/run|sprint|dash/i) || walkClip;
  const jumpClip = findClip(/jump|air|fall/i);
  const crouchClip = findClip(/crouch|sneak|duck/i);
  const proneClip = findClip(/prone|crawl/i);

  if (idleClip) actions.idle = mixer.clipAction(idleClip);
  if (walkClip) actions.walk = mixer.clipAction(walkClip);
  if (runClip) actions.run = mixer.clipAction(runClip);
  if (jumpClip) actions.jump = mixer.clipAction(jumpClip);
  if (crouchClip) actions.crouch = mixer.clipAction(crouchClip);
  if (proneClip) actions.prone = mixer.clipAction(proneClip);

  return actions;
}

async function parseModelBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.fbx')) {
    const fbxLoader = new FBXLoader();
    const obj = fbxLoader.parse(buffer, '');
    return {
      scene: obj,
      animations: obj.animations || [],
    };
  }

  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  gltfLoader.setDRACOLoader(dracoLoader);

  try {
    const gltf = await gltfLoader.parseAsync(buffer, '');
    return {
      scene: gltf.scene || gltf.scenes[0],
      animations: gltf.animations || [],
    };
  } finally {
    dracoLoader.dispose();
  }
}

export async function createCustomCharacterRigFromBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  options: CustomModelLoadOptions = {},
  textures?: WorldTextures
): Promise<CharacterRig> {
  const parsed = await parseModelBuffer(buffer, fileName);
  const rawRoot = parsed.scene;
  if (!rawRoot) {
    throw new Error('Could not find a 3D character scene inside this file.');
  }

  let meshCount = 0;
  const allNodes: THREE.Object3D[] = [];

  rawRoot.traverse((obj) => {
    allNodes.push(obj);
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      meshCount++;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Avoid skinned-mesh bounding culling glitches while running/jumping
      mesh.frustumCulled = false;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.needsUpdate = true;
        }
        if (typeof std.envMapIntensity === 'number') {
          std.envMapIntensity = Math.max(0.85, std.envMapIntensity);
        }
        std.needsUpdate = true;
      }
    }
  });

  if (meshCount === 0) {
    throw new Error('This file has no visible 3D meshes.');
  }

  rawRoot.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(rawRoot);
  const initialSize = initialBox.getSize(new THREE.Vector3());
  if (!Number.isFinite(initialSize.y) || initialSize.y <= 0.0001) {
    throw new Error('Uploaded 3D model has invalid dimensions.');
  }

  // Normalize character height to 1.78m to match world doorways, camera, and hitboxes
  const targetHeight = 1.78;
  const normScale = targetHeight / initialSize.y;

  const modelHolder = new THREE.Group();
  rawRoot.scale.multiplyScalar(normScale);
  modelHolder.add(rawRoot);
  modelHolder.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(modelHolder);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  rawRoot.position.x -= scaledCenter.x;
  rawRoot.position.z -= scaledCenter.z;
  rawRoot.position.y -= scaledBox.min.y;

  const modelPivot = new THREE.Group();
  modelPivot.add(modelHolder);
  const userScale = Math.min(1.5, Math.max(0.65, options.scaleMultiplier ?? 1.0));
  modelPivot.scale.setScalar(userScale);
  modelPivot.rotation.y = options.flip180 ? Math.PI : 0;

  // Build engine-compatible CharacterRig shell
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const torso = new THREE.Group();
  torso.position.y = 0.88;
  bodyPivot.add(torso);

  const chest = new THREE.Group();
  chest.position.y = 0.08;
  torso.add(chest);

  // Attach uploaded 3D model under bodyPivot so stance/prone/lean/bounce transforms apply cleanly
  bodyPivot.add(modelPivot);

  // Locate humanoid bones if present (Mixamo, ReadyPlayerMe, Blender Rigify, Unreal/Unity)
  const headBone = findBone(allNodes, [/^head$/, /^headtop/, /^neckhead/]);
  const chestBone = findBone(allNodes, [/^spine2$/, /^spine03$/, /^upperchest$/, /^chest$/, /^spine02$/, /^spine1$/, /^spine$/]);
  const leftArmBone = findBone(allNodes, [/^leftarm$/, /^upperarml$/, /^lupperarm$/, /^leftupperarm$/, /^shoulderl$/]);
  const rightArmBone = findBone(allNodes, [/^rightarm$/, /^upperarmr$/, /^rupperarm$/, /^rightupperarm$/, /^shoulderr$/]);
  const leftElbowBone = findBone(allNodes, [/^leftforearm$/, /^lowerarml$/, /^lforearm$/, /^leftlowerarm$/]);
  const rightElbowBone = findBone(allNodes, [/^rightforearm$/, /^lowerarmr$/, /^rforearm$/, /^rightlowerarm$/]);
  const leftHandBone = findBone(allNodes, [/^lefthand$/, /^handl$/, /^lhand$/]);
  const rightHandBone = findBone(allNodes, [/^righthand$/, /^handr$/, /^rhand$/, /^wristr$/]);
  const leftLegBone = findBone(allNodes, [/^leftupleg$/, /^thighl$/, /^lthigh$/, /^leftthigh$/]);
  const rightLegBone = findBone(allNodes, [/^rightupleg$/, /^thighr$/, /^rthigh$/, /^rightthigh$/]);
  const leftKneeBone = findBone(allNodes, [/^leftleg$/, /^calfl$/, /^lcalf$/, /^shinl$/, /^leftshin$/, /^leftknee$/]);
  const rightKneeBone = findBone(allNodes, [/^rightleg$/, /^calfr$/, /^rcalf$/, /^shinr$/, /^rightshin$/, /^rightknee$/]);
  const leftFootBone = findBone(allNodes, [/^leftfoot$/, /^footl$/, /^lfoot$/]);
  const rightFootBone = findBone(allNodes, [/^rightfoot$/, /^footr$/, /^rfoot$/]);

  const customBoneRest = new Map<THREE.Object3D, THREE.Euler>();
  const recordRest = (b: THREE.Object3D | null) => {
    if (b) customBoneRest.set(b, b.rotation.clone());
  };
  [
    headBone,
    chestBone,
    leftArmBone,
    rightArmBone,
    leftElbowBone,
    rightElbowBone,
    leftHandBone,
    rightHandBone,
    leftLegBone,
    rightLegBone,
    leftKneeBone,
    rightKneeBone,
    leftFootBone,
    rightFootBone,
  ].forEach(recordRest);

  const hasHumanoidBones = Boolean(
    leftArmBone && rightArmBone && leftLegBone && rightLegBone
  );

  // If the uploaded rig has no embedded animation clips and is in a T-pose, drop shoulder bones slightly
  const clips = parsed.animations || [];
  let mixer: THREE.AnimationMixer | undefined;
  let actions: Partial<Record<ClipKey, THREE.AnimationAction>> | undefined;
  let activeAction: ClipKey | null = null;

  if (clips.length > 0) {
    mixer = new THREE.AnimationMixer(rawRoot);
    actions = classifyClips(mixer, clips);
    const startAction = actions.idle || actions.walk || actions.run;
    if (startAction) {
      startAction.play();
      activeAction = actions.idle ? 'idle' : actions.walk ? 'walk' : 'run';
      mixer.update(0);
    }
  } else if (hasHumanoidBones && leftArmBone && rightArmBone && leftElbowBone && rightElbowBone) {
    // Check if shoulder-to-elbow vector is horizontal (classic T-pose), then rest arms downward
    bodyPivot.updateMatrixWorld(true);
    const lArmWorld = new THREE.Vector3();
    const lElbowWorld = new THREE.Vector3();
    leftArmBone.getWorldPosition(lArmWorld);
    leftElbowBone.getWorldPosition(lElbowWorld);
    const armSpan = lElbowWorld.clone().sub(lArmWorld);
    if (Math.hypot(armSpan.x, armSpan.z) > Math.abs(armSpan.y) * 1.15) {
      // Test rotation signs on upper arms so elbows reliably lower downward regardless of bone local axis
      const origL = leftArmBone.rotation.clone();
      const origR = rightArmBone.rotation.clone();
      let bestSign = -1;
      let bestY = Infinity;
      for (const s of [-1, 1]) {
        leftArmBone.rotation.z = origL.z + s * 1.12;
        bodyPivot.updateMatrixWorld(true);
        const testPos = new THREE.Vector3();
        leftElbowBone.getWorldPosition(testPos);
        if (testPos.y < bestY) {
          bestY = testPos.y;
          bestSign = s;
        }
      }
      leftArmBone.rotation.z = origL.z + bestSign * 1.12;
      rightArmBone.rotation.z = origR.z - bestSign * 1.12;
      customBoneRest.set(leftArmBone, leftArmBone.rotation.clone());
      customBoneRest.set(rightArmBone, rightArmBone.rotation.clone());
    }
  }

  // Weapon mount: attach cleanly to detected right hand bone (with inverse scale compensation & palm alignment)
  const weaponMount = new THREE.Group();
  if (rightHandBone) {
    modelPivot.updateMatrixWorld(true);
    const handWorldScale = new THREE.Vector3();
    rightHandBone.getWorldScale(handWorldScale);
    const safeScale = Math.max(0.0005, handWorldScale.y || normScale * userScale);
    weaponMount.scale.setScalar(1 / safeScale);

    const handQuat = new THREE.Quaternion();
    rightHandBone.getWorldQuaternion(handQuat);
    const handWorldY = new THREE.Vector3(0, 1, 0).applyQuaternion(handQuat);
    if (handWorldY.y < -0.35) {
      // Mixamo-style right hand (+Y points down fingers): invert Z so weapon scope faces up and barrel faces +Z
      weaponMount.rotation.z = Math.PI;
      weaponMount.position.set(-0.02 / safeScale, 0.07 / safeScale, 0.03 / safeScale);
    } else {
      weaponMount.position.set(0, 0.04 / safeScale, 0.04 / safeScale);
    }
    rightHandBone.add(weaponMount);
  } else {
    weaponMount.position.set(-0.24 * userScale, 0.98 * userScale, 0.28 * userScale);
    bodyPivot.add(weaponMount);
  }

  // Parachute Canopy (identical drop experience with custom character!)
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.set(0, 2.25 * userScale, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: options.isTeammate ? 0x16a34a : 0xd97706,
    map: textures?.tacticalFabric || null,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
    canopyMat
  );
  canopy.scale.set(1.25, 0.65, 0.9);
  canopy.position.y = 1.6;
  parachuteGroup.add(canopy);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  [
    [-1.4, -0.5],
    [1.4, -0.5],
    [-1.4, 0.5],
    [1.4, 0.5],
  ].forEach(([lx, lz]) => {
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 4), lineMat);
    line.position.set(lx * 0.5, 0.8, lz * 0.5);
    line.lookAt(0, 0, 0);
    line.rotateX(Math.PI / 2);
    parachuteGroup.add(line);
  });
  parachuteGroup.visible = false;
  group.add(parachuteGroup);

  const asGroup = (node: THREE.Object3D | null, fallbackName: string): THREE.Group => {
    if (node instanceof THREE.Group) return node;
    // Wrap or fallback to dummy group if node isn't a Group instance, while still tracking bone inside customBoneMap?
    // Almost all Three.js GLTF/FBX bones are THREE.Bone (which extends THREE.Object3D, not THREE.Group).
    // Creating proxy or storing directly via cast allows existing rotation manipulation safely!
    return (node as THREE.Group) || makeDummyGroup(fallbackName);
  };

  return {
    group,
    bodyPivot,
    torso,
    chest: asGroup(chestBone, 'custom_chest'),
    head: asGroup(headBone, 'custom_head'),
    leftArm: asGroup(leftArmBone, 'custom_larm'),
    leftElbow: asGroup(leftElbowBone, 'custom_lelbow'),
    leftHand: asGroup(leftHandBone, 'custom_lhand'),
    rightArm: asGroup(rightArmBone, 'custom_rarm'),
    rightElbow: asGroup(rightElbowBone, 'custom_relbow'),
    rightHand: asGroup(rightHandBone, 'custom_rhand'),
    leftLeg: asGroup(leftLegBone, 'custom_lleg'),
    leftKnee: asGroup(leftKneeBone, 'custom_lknee'),
    leftFoot: asGroup(leftFootBone, 'custom_lfoot'),
    rightLeg: asGroup(rightLegBone, 'custom_rleg'),
    rightKnee: asGroup(rightKneeBone, 'custom_rknee'),
    rightFoot: asGroup(rightFootBone, 'custom_rfoot'),
    weaponMount,
    helmetMeshes: [makeDummyGroup('h1'), makeDummyGroup('h2'), makeDummyGroup('h3')],
    vestMeshes: [makeDummyGroup('v1'), makeDummyGroup('v2'), makeDummyGroup('v3')],
    backpackMeshes: [makeDummyGroup('b1'), makeDummyGroup('b2'), makeDummyGroup('b3')],
    panOnBack: makeDummyGroup('pan_dummy'),
    parachuteGroup,
    mixer,
    actions,
    activeAction,
    isCustomModel: true,
    customHasClips: clips.length > 0,
    customHasHumanoidBones: hasHumanoidBones,
    customBoneRest,
    customWrapper: modelPivot,
  };
}

let cachedSoldierBufferPromise: Promise<ArrayBuffer> | null = null;

async function getSoldierModelBuffer(): Promise<ArrayBuffer> {
  if (!cachedSoldierBufferPromise) {
    cachedSoldierBufferPromise = fetch(soldierGlbUrl).then((res) => {
      if (!res.ok) {
        cachedSoldierBufferPromise = null;
        throw new Error(`Failed to load Soldier 3D model (${res.status})`);
      }
      return res.arrayBuffer();
    });
  }
  const buf = await cachedSoldierBufferPromise;
  return buf.slice(0);
}

export async function loadBuiltInHumanModelRig(
  options: CustomModelLoadOptions = {},
  textures?: WorldTextures
): Promise<CharacterRig> {
  const buffer = await getSoldierModelBuffer();
  return createCustomCharacterRigFromBuffer(
    buffer,
    'Soldier.glb',
    {
      flip180: options.flip180 ?? true,
      scaleMultiplier: options.scaleMultiplier ?? 1.0,
      isTeammate: options.isTeammate,
    },
    textures
  );
}

