import React, { useEffect, useRef, useState } from 'react';
import { Box, Check, Lock, RotateCw, Trash2, Upload, X } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CUSTOM_FACES, CUSTOM_HAIRS, CustomFaceSpec, CustomHairSpec } from '../game/constants';
import { createCustomCharacterRigFromBuffer, loadBuiltInHumanModelRig } from '../game/customModelLoader';
import { clearCustomModelData, loadCustomModelData, saveCustomModelFile } from '../game/customModelStore';
import { CharacterRig, createCharacterRig } from '../game/models';
import { createWorldTextures, WorldTextures } from '../game/textures';
import { CustomFaceId, CustomHairId, PlayerProfile } from '../game/types';

interface CustomizeScreenProps {
  profile: PlayerProfile;
  isRotated?: boolean;
  onApply: (patch: Partial<PlayerProfile>) => void;
  onClose: () => void;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

function FaceThumbSvg({
  face,
  gender,
  hairHex,
}: {
  face: CustomFaceSpec;
  gender: 'male' | 'female';
  hairHex: string;
}) {
  const browColor = face.id === 'face_rugged' ? '#582918' : hairHex;
  const beardColor = face.id === 'face_rugged' ? '#4a2214' : '#261c17';
  const showFacialHair = gender === 'male';

  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <radialGradient id={`fg-${face.id}`} cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.24" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill="#23262e" />
      {/* Neck & shoulders hint */}
      <path d="M18 64 L22 48 L42 48 L46 64 Z" fill={face.skinHex} opacity="0.88" />
      {/* Head oval */}
      <ellipse cx="32" cy="31" rx="16.5" ry="20" fill={face.skinHex} />
      <ellipse cx="32" cy="31" rx="16.5" ry="20" fill={`url(#fg-${face.id})`} />

      {/* Top hair crown hint */}
      <path
        d="M15.5 26 C15.5 13, 48.5 13, 48.5 26 C44 19, 20 19, 15.5 26 Z"
        fill={face.id === 'face_rugged' ? '#7b3b24' : face.hairHint}
      />

      {/* Eyebrows */}
      {face.expression === 'angry' ? (
        <>
          <path d="M20 25 L29 27.5" stroke={browColor} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M44 25 L35 27.5" stroke={browColor} strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : face.expression === 'stern' ? (
        <>
          <path d="M20 26 L29 27" stroke={browColor} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M44 26 L35 27" stroke={browColor} strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M20 26.5 Q24.5 24.8 29 26.5" stroke={browColor} strokeWidth="1.9" fill="none" strokeLinecap="round" />
          <path d="M35 26.5 Q39.5 24.8 44 26.5" stroke={browColor} strokeWidth="1.9" fill="none" strokeLinecap="round" />
        </>
      )}

      {/* Eyes */}
      <ellipse cx="24.5" cy="30" rx="3.2" ry="1.8" fill="#f8fafc" />
      <ellipse cx="39.5" cy="30" rx="3.2" ry="1.8" fill="#f8fafc" />
      <circle cx="24.5" cy="30" r="1.4" fill={face.eyeColor} />
      <circle cx="39.5" cy="30" r="1.4" fill={face.eyeColor} />

      {/* Scar or War paint */}
      {face.scar && (
        <path d="M22 22 L27 37" stroke="#991b1b" strokeWidth="1.4" strokeLinecap="round" />
      )}
      {face.warPaint && (
        <>
          <rect x="20" y="33" width="8" height="2.4" rx="0.8" fill="#111827" opacity="0.85" />
          <rect x="36" y="33" width="8" height="2.4" rx="0.8" fill="#111827" opacity="0.85" />
        </>
      )}

      {/* Nose */}
      <path d="M32 29 L31 35 L33.5 35.5" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.3" fill="none" />

      {/* Facial hair */}
      {showFacialHair && face.facialHair === 'beard' && (
        <path
          d="M17 34 C17 47, 25 51.5, 32 51.5 C39 51.5, 47 47, 47 34 L43 36 C41 41, 37 42, 32 42 C27 42, 23 41, 21 36 Z"
          fill={beardColor}
          opacity="0.92"
        />
      )}
      {showFacialHair && face.facialHair === 'stubble' && (
        <path
          d="M18 35 C18 46, 25 50.5, 32 50.5 C39 50.5, 46 46, 46 35 C42 43, 22 43, 18 35 Z"
          fill="#261c17"
          opacity="0.32"
        />
      )}
      {showFacialHair && face.facialHair === 'goatee' && (
        <>
          <ellipse cx="32" cy="44" rx="5.5" ry="5.8" fill="#231a15" opacity="0.88" />
          <path d="M26 39 Q32 37 38 39" stroke="#231a15" strokeWidth="2.1" fill="none" strokeLinecap="round" />
        </>
      )}
      {showFacialHair && face.facialHair === 'mustache' && (
        <path d="M24 39.5 Q32 36.5 40 39.5" stroke="#362820" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      )}

      {/* Mouth */}
      <path
        d={face.expression === 'angry' ? 'M27 40.5 Q32 39 37 40.5' : 'M27.5 40 L36.5 40'}
        stroke={gender === 'female' ? '#be5a5a' : '#7f443d'}
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HairThumbSvg({ hair }: { hair: CustomHairSpec }) {
  const c = hair.hex;
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <rect width="64" height="64" fill="#22262e" />
      {/* Neutral head silhouette */}
      <ellipse cx="32" cy="37" rx="12" ry="14" fill="#8b7d72" opacity="0.38" />
      {hair.style === 'auburn_crop' && (
        <path d="M19 34 C18 18, 46 16, 45 34 C43 26, 36 24, 29 25 C24 25, 21 28, 19 34 Z" fill={c} />
      )}
      {hair.style === 'buzz' && (
        <path d="M20 32 C20 20, 44 20, 44 32 C41 26, 23 26, 20 32 Z" fill={c} />
      )}
      {hair.style === 'spiky' && (
        <path
          d="M19 33 L21 20 L26 24 L31 12 L35 23 L41 15 L44 25 L46 33 C41 27, 23 27, 19 33 Z"
          fill={c}
        />
      )}
      {hair.style === 'pompadour' && (
        <path d="M19 33 C18 22, 23 12, 36 12 C45 12, 47 21, 45 33 C42 24, 24 24, 19 33 Z" fill={c} />
      )}
      {hair.style === 'side_part' && (
        <path d="M18 35 C17 17, 46 15, 45 34 C39 24, 29 21, 18 35 Z" fill={c} />
      )}
      {hair.style === 'mohawk' && (
        <path d="M27 31 L27 12 L32 9 L37 12 L37 31 Z" fill={c} />
      )}
      {hair.style === 'curly' && (
        <g fill={c}>
          <circle cx="23" cy="24" r="6" />
          <circle cx="31" cy="20" r="7" />
          <circle cx="40" cy="24" r="6" />
          <circle cx="27" cy="27" r="5" />
          <circle cx="36" cy="27" r="5" />
        </g>
      )}
      {hair.style === 'slick' && (
        <path d="M19 34 C19 18, 45 18, 45 34 C44 26, 40 22, 32 22 C24 22, 20 26, 19 34 Z" fill={c} />
      )}
      {hair.style === 'manbun' && (
        <g fill={c}>
          <circle cx="32" cy="14" r="6.5" />
          <path d="M20 33 C20 20, 44 20, 44 33 C40 26, 24 26, 20 33 Z" />
        </g>
      )}
      {hair.style === 'bob' && (
        <path d="M16 44 C15 16, 49 16, 48 44 L43 44 C43 28, 21 28, 21 44 Z" fill={c} />
      )}
      {hair.style === 'ponytail' && (
        <g fill={c}>
          <path d="M19 32 C19 18, 45 18, 45 32 C41 25, 23 25, 19 32 Z" />
          <path d="M40 23 C50 25, 53 38, 47 49 C44 43, 44 32, 39 27 Z" />
        </g>
      )}
      {hair.style === 'twin' && (
        <g fill={c}>
          <path d="M20 31 C20 18, 44 18, 44 31 C40 25, 24 25, 20 31 Z" />
          <path d="M19 24 C12 28, 11 43, 15 52 C18 45, 19 34, 21 28 Z" />
          <path d="M45 24 C52 28, 53 43, 49 52 C46 45, 45 34, 43 28 Z" />
        </g>
      )}
    </svg>
  );
}

export const CustomizeScreen: React.FC<CustomizeScreenProps> = ({
  profile,
  isRotated = false,
  onApply,
  onClose,
}) => {
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effW = isRotated ? viewport.h : viewport.w;
  const effH = isRotated ? viewport.w : viewport.h;
  const sideBySide = effW >= 620;
  const compact = effH <= 500 || effW <= 900;

  const [gender, setGender] = useState<'male' | 'female'>(profile.customGender ?? 'male');
  const [faceId, setFaceId] = useState<CustomFaceId>(
    profile.customFaceId && profile.customFaceId !== 'face_locked'
      ? profile.customFaceId
      : 'face_rugged'
  );
  const [hairId, setHairId] = useState<CustomHairId>(
    profile.customHairId ?? 'hair_auburn_crop'
  );
  const [lockedHint, setLockedHint] = useState(false);
  const [modelStatus, setModelStatus] = useState<string | null>(null);
  const [uploadingModel, setUploadingModel] = useState(false);
  const modelFileRef = useRef<HTMLInputElement | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<{
    scene: THREE.Scene;
    rig: CharacterRig | null;
    textures: WorldTextures;
    keepTextures: Set<THREE.Texture>;
    targetYaw: number;
    currentYaw: number;
  } | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  const selectedHair = CUSTOM_HAIRS.find((h) => h.id === hairId) || CUSTOM_HAIRS[0];

  // Mount isolated 3D studio renderer on right stage
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    // Detect software GL cleanly before creating the primary renderer
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let isSoftwareGl = false;
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rName = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rName);
      probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 640, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmrem.dispose();

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 640;
    const camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 40);
    camera.position.set(0, 1.02, 3.62);
    camera.lookAt(0, 0.94, 0);

    // 3-point studio lighting + soft floor shadow catcher
    const hemi = new THREE.HemisphereLight(0xdce6f5, 0x1e2128, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1df, 2.35);
    keyLight.position.set(2.4, 3.8, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5f8, 1.35);
    rimLight.position.set(-2.5, 2.6, -2.8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe5e7eb, 0.72);
    fillLight.position.set(-2.2, 1.4, 2.2);
    scene.add(fillLight);

    const floorGeo = new THREE.CircleGeometry(1.65, 48);
    const floorShadowMat = new THREE.ShadowMaterial({ opacity: 0.42 });
    const shadowFloor = new THREE.Mesh(floorGeo, floorShadowMat);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = 0;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const pedestalGeo = new THREE.CircleGeometry(1.28, 48);
    const pedestalMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d10,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.rotation.x = -Math.PI / 2;
    pedestal.position.y = 0.002;
    scene.add(pedestal);

    const textures = createWorldTextures(renderer);
    const keepTextures = new Set<THREE.Texture>(
      Object.values(textures).filter((v): v is THREE.Texture => v instanceof THREE.CanvasTexture)
    );

    const initialRig = createCharacterRig('tariq', false, textures, 'casual', false, {
      genderOverride: gender,
      faceId,
      hairId,
    });
    scene.add(initialRig.group);

    studioRef.current = {
      scene,
      rig: initialRig,
      textures,
      keepTextures,
      targetYaw: 0.08,
      currentYaw: 0.08,
    };

    let disposed = false;
    let resizeRaf = 0;

    const handleResize = () => {
      if (disposed || !container) return;
      const cw = container.clientWidth || 640;
      const ch = container.clientHeight || 640;
      camera.aspect = cw / Math.max(1, ch);
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch, false);
    };
    const scheduleResize = () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        handleResize();
      });
    };
    window.addEventListener('resize', scheduleResize);
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(container);

    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;
      elapsed += dt;

      const state = studioRef.current;
      if (state?.rig) {
        state.currentYaw = THREE.MathUtils.damp(state.currentYaw, state.targetYaw, 10, dt);
        state.rig.group.rotation.y = state.currentYaw;
        if (state.rig.isCustomModel) {
          state.rig.mixer?.update(dt);
          state.rig.bodyPivot.rotation.y = Math.sin(elapsed * 0.6) * 0.03;
        } else {
          // Standing straight pose with arms relaxed down at sides ("seedha khada, hath side me")
          state.rig.rightArm.rotation.set(0.03, 0, -0.075);
          state.rig.rightElbow.rotation.x = -0.1;
          state.rig.rightHand.rotation.set(0, 0, 0);
          state.rig.leftArm.rotation.set(-0.02, 0, 0.075);
          state.rig.leftElbow.rotation.x = -0.1;
          state.rig.leftHand.rotation.set(0, 0, 0);
          state.rig.leftLeg.rotation.set(0, 0, 0.015);
          state.rig.rightLeg.rotation.set(0, 0, -0.015);
          state.rig.leftKnee.rotation.x = 0.03;
          state.rig.rightKnee.rotation.x = 0.03;
          state.rig.chest.rotation.x = Math.sin(elapsed * 1.5) * 0.014;
          state.rig.head.rotation.y = Math.sin(elapsed * 0.6) * 0.035;
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      window.removeEventListener('resize', scheduleResize);
      ro.disconnect();
      if (isSoftwareGl) clearTimeout(frameId);
      else cancelAnimationFrame(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      if (studioRef.current?.rig) {
        scene.remove(studioRef.current.rig.group);
        disposeObjectTree(studioRef.current.rig.group);
      }
      floorGeo.dispose();
      floorShadowMat.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      keepTextures.forEach((tex) => tex.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      studioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Instantly swap 3D character whenever gender, face, hair, or custom 3D model changes
  useEffect(() => {
    const state = studioRef.current;
    if (!state) return;
    let cancelled = false;

    const applyBuiltIn = () => {
      if (state.rig) {
        state.rig.mixer?.stopAllAction();
        state.scene.remove(state.rig.group);
        disposeObjectTree(state.rig.group);
      }
      const nextRig = createCharacterRig(
        gender === 'female' ? 'aleena' : 'tariq',
        false,
        state.textures,
        'casual',
        false,
        {
          genderOverride: gender,
          faceId,
          hairId,
        }
      );
      nextRig.group.rotation.y = state.currentYaw;
      state.scene.add(nextRig.group);
      state.rig = nextRig;
    };

    if (!profile.customModelEnabled && !profile.humanGlbEnabled) {
      applyBuiltIn();
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      try {
        let nextRig: CharacterRig;
        if (profile.customModelEnabled) {
          const stored = await loadCustomModelData();
          if (cancelled) return;
          if (!stored) {
            applyBuiltIn();
            return;
          }
          nextRig = await createCustomCharacterRigFromBuffer(
            stored.buffer,
            stored.fileName,
            {
              scaleMultiplier: profile.customModelScale ?? 1.0,
              flip180: Boolean(profile.customModelFlip180),
            },
            state.textures
          );
        } else {
          nextRig = await loadBuiltInHumanModelRig(
            {
              scaleMultiplier: profile.customModelScale ?? 1.0,
              flip180: true,
            },
            state.textures
          );
        }
        if (cancelled) {
          disposeObjectTree(nextRig.group);
          return;
        }
        if (state.rig) {
          state.rig.mixer?.stopAllAction();
          state.scene.remove(state.rig.group);
          disposeObjectTree(state.rig.group);
        }
        nextRig.group.rotation.y = state.currentYaw;
        state.scene.add(nextRig.group);
        state.rig = nextRig;
      } catch {
        if (!cancelled) applyBuiltIn();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    gender,
    faceId,
    hairId,
    profile.humanGlbEnabled,
    profile.customModelEnabled,
    profile.customModelScale,
    profile.customModelFlip180,
    profile.customModelRevision,
  ]);

  const handleUploadCustomModel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingModel(true);
    setModelStatus(null);
    try {
      const buffer = await file.arrayBuffer();
      const testRig = await createCustomCharacterRigFromBuffer(buffer.slice(0), file.name, {
        scaleMultiplier: profile.customModelScale ?? 1.0,
        flip180: Boolean(profile.customModelFlip180),
      });
      disposeObjectTree(testRig.group);
      await saveCustomModelFile(file);
      onApply({
        humanGlbEnabled: false,
        customModelEnabled: true,
        customModelName: file.name,
        customModelRevision: (profile.customModelRevision ?? 0) + 1,
      });
      setModelStatus(`Loaded: ${file.name}`);
    } catch (err) {
      setModelStatus(err instanceof Error ? err.message : 'Invalid 3D model file.');
    } finally {
      setUploadingModel(false);
    }
  };

  const handleRemoveCustomModel = async () => {
    await clearCustomModelData();
    onApply({
      customModelEnabled: false,
      customModelName: undefined,
      customModelRevision: (profile.customModelRevision ?? 0) + 1,
    });
    setModelStatus(null);
  };

  const handleSelectGender = (nextGender: 'male' | 'female') => {
    setGender(nextGender);
    onApply({
      humanGlbEnabled: false,
      customModelEnabled: false,
      characterId: nextGender === 'female' ? 'aleena' : 'tariq',
      outfitId: 'casual',
      customGender: nextGender,
      customFaceId: faceId,
      customHairId: hairId,
    });
  };

  const handleSelectFace = (face: CustomFaceSpec) => {
    if (face.locked) {
      setLockedHint(true);
      window.setTimeout(() => setLockedHint(false), 1800);
      return;
    }
    setLockedHint(false);
    setFaceId(face.id);
    onApply({
      humanGlbEnabled: false,
      customModelEnabled: false,
      characterId: gender === 'female' ? 'aleena' : 'tariq',
      outfitId: 'casual',
      customGender: gender,
      customFaceId: face.id,
      customHairId: hairId,
    });
  };

  const handleSelectHair = (nextHairId: CustomHairId) => {
    setHairId(nextHairId);
    onApply({
      humanGlbEnabled: false,
      customModelEnabled: false,
      characterId: gender === 'female' ? 'aleena' : 'tariq',
      outfitId: 'casual',
      customGender: gender,
      customFaceId: faceId,
      customHairId: nextHairId,
    });
  };

  return (
    <div
      className={`fixed inset-0 z-30 flex ${sideBySide ? 'flex-row' : 'flex-col'} overflow-hidden select-none`}
      style={{
        background:
          'radial-gradient(circle at 68% 42%, #484e5a 0%, #2b2f37 46%, #181a1f 78%, #101216 100%)',
      }}
    >
      {/* Top-Right Close X Button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Customize"
        className="absolute top-3 right-3 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-zinc-200 hover:text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {/* LEFT SIDE: Customize Panel (Solid dark translucent, zero backdrop blur) */}
      <aside
        className={`relative z-20 bg-zinc-950/94 border-white/12 flex flex-col justify-between overflow-y-auto shrink-0 ${
          sideBySide
            ? `${compact ? 'w-[300px] p-3' : 'w-[392px] p-5'} h-full border-r`
            : 'w-full h-[55%] p-3.5 border-b'
        }`}
      >
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white">
              Customize
            </h1>
            <div className="flex items-center gap-2">
              {lockedHint && (
                <span className="text-[11px] font-semibold text-amber-400">
                  Face Locked
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  onApply({
                    humanGlbEnabled: !(profile.humanGlbEnabled && !profile.customModelEnabled),
                    customModelEnabled: false,
                  })
                }
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase border cursor-pointer ${
                  profile.humanGlbEnabled && !profile.customModelEnabled
                    ? 'bg-sky-400 border-sky-300 text-black'
                    : 'bg-zinc-900 border-white/15 text-zinc-300 hover:border-white/35'
                }`}
              >
                {profile.humanGlbEnabled && !profile.customModelEnabled ? '3D Human Active' : 'Use 3D Human'}
              </button>
            </div>
          </div>

          {/* 2 Gender Buttons: Male (yellow selected) & Female */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectGender('male')}
              className={`py-2.5 rounded font-bold text-sm tracking-wide border transition-colors cursor-pointer ${
                gender === 'male'
                  ? 'bg-amber-400 border-amber-300 text-black shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                  : 'bg-zinc-900 border-white/15 text-zinc-300 hover:border-white/35 hover:text-white'
              }`}
            >
              Male
            </button>
            <button
              type="button"
              onClick={() => handleSelectGender('female')}
              className={`py-2.5 rounded font-bold text-sm tracking-wide border transition-colors cursor-pointer ${
                gender === 'female'
                  ? 'bg-amber-400 border-amber-300 text-black shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                  : 'bg-zinc-900 border-white/15 text-zinc-300 hover:border-white/35 hover:text-white'
              }`}
            >
              Female
            </button>
          </div>

          {/* FACE Section: 8 options in 4x2 grid (1 selected yellow border, 1 locked) */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-300 mb-2">
              Face
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CUSTOM_FACES.map((face) => {
                const isSelected = faceId === face.id && !face.locked;
                return (
                  <button
                    key={face.id}
                    type="button"
                    onClick={() => handleSelectFace(face)}
                    title={face.locked ? `${face.name} (Locked)` : face.name}
                    className={`relative aspect-square rounded overflow-hidden border-2 transition-all ${
                      face.locked
                        ? 'border-zinc-700/80 opacity-65 cursor-not-allowed'
                        : isSelected
                          ? 'border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.5)] cursor-pointer'
                          : 'border-white/15 hover:border-white/45 cursor-pointer'
                    }`}
                  >
                    <FaceThumbSvg face={face} gender={gender} hairHex={selectedHair.hex} />
                    {face.locked && (
                      <span className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <Lock className="w-5 h-5 text-zinc-200" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* HAIR Section: 12 hairstyles in 4x3 grid (selected with yellow tick) */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-300 mb-2">
              Hair
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CUSTOM_HAIRS.map((hair) => {
                const isSelected = hairId === hair.id;
                return (
                  <button
                    key={hair.id}
                    type="button"
                    onClick={() => handleSelectHair(hair.id)}
                    title={hair.name}
                    className={`relative aspect-square rounded overflow-hidden border-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-amber-400/90 shadow-[0_0_10px_rgba(251,191,36,0.35)]'
                        : 'border-white/15 hover:border-white/45'
                    }`}
                  >
                    <HairThumbSvg hair={hair} />
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-sm bg-amber-400 text-black flex items-center justify-center shadow">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* CUSTOM 3D MODEL UPLOADER */}
          <div className="p-3 rounded bg-zinc-900 border border-emerald-400/35 space-y-2">
            <input
              ref={modelFileRef}
              type="file"
              accept=".glb,.gltf,.fbx"
              onChange={handleUploadCustomModel}
              className="hidden"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white min-w-0">
                <Box className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">Custom 3D (.GLB / .FBX)</span>
              </div>
              <button
                type="button"
                disabled={uploadingModel}
                onClick={() => modelFileRef.current?.click()}
                className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3 h-3" />
                <span>{uploadingModel ? 'Loading' : 'Upload'}</span>
              </button>
            </div>
            {modelStatus && (
              <div className="text-[11px] text-amber-300 truncate">{modelStatus}</div>
            )}
            {profile.customModelName && (
              <div className="space-y-2 pt-1.5 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-emerald-300 truncate">{profile.customModelName}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onApply({
                          humanGlbEnabled: false,
                          customModelEnabled: !profile.customModelEnabled,
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer ${
                        profile.customModelEnabled ? 'bg-amber-400 text-black' : 'bg-zinc-800 text-zinc-200'
                      }`}
                    >
                      {profile.customModelEnabled ? 'Active' : 'Use'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveCustomModel}
                      className="p-1 rounded bg-red-950/80 text-red-200 hover:bg-red-900 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={profile.customModelScale ?? 1.0}
                    onChange={(e) =>
                      onApply({
                        humanGlbEnabled: false,
                        customModelEnabled: true,
                        customModelScale: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-emerald-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onApply({
                        humanGlbEnabled: false,
                        customModelEnabled: true,
                        customModelFlip180: !profile.customModelFlip180,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border cursor-pointer ${
                      profile.customModelFlip180
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-zinc-800 border-white/10 text-zinc-300'
                    }`}
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                    <span>180°</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT SIDE: Full 3D Character Standing Studio Stage */}
      <main
        className={`relative flex-1 ${sideBySide ? 'h-full' : 'h-[45%]'} cursor-grab active:cursor-grabbing`}
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: isRotated ? e.clientY : e.clientX };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || !studioRef.current) return;
          const cur = isRotated ? e.clientY : e.clientX;
          const dx = cur - dragRef.current.lastX;
          dragRef.current.lastX = cur;
          studioRef.current.targetYaw += dx * 0.011;
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      >
        {/* Subtle studio radial floor glow behind feet */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
          style={{
            background:
              'radial-gradient(ellipse 46% 36% at 50% 84%, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0) 75%)',
          }}
        />
        <div ref={stageRef} className="w-full h-full" />
      </main>
    </div>
  );
};
