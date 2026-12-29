import * as THREE from 'three';
import { CHARACTERS, CUSTOM_FACES, CUSTOM_HAIRS, GUN_SKINS, OUTFITS } from './constants';
import { getCustomFaceTexture, WorldTextures } from './textures';
import {
  CharacterId,
  CustomFaceId,
  CustomHairId,
  GunSkinId,
  LootItem,
  OutfitId,
  ScopeLevel,
  VehicleType,
  WeaponId,
} from './types';

export interface CustomAppearanceOpts {
  genderOverride?: 'male' | 'female';
  faceId?: CustomFaceId;
  hairId?: CustomHairId;
}

export interface CharacterRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  leftHand: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  leftFoot: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  rightFoot: THREE.Group;
  weaponMount: THREE.Group;
  helmetMeshes: [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  vestMeshes: [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  backpackMeshes: [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  panOnBack: THREE.Object3D;
  parachuteGroup: THREE.Group;
  cape?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  actions?: Partial<Record<'idle' | 'walk' | 'run' | 'jump' | 'crouch' | 'prone', THREE.AnimationAction>>;
  activeAction?: 'idle' | 'walk' | 'run' | 'jump' | 'crouch' | 'prone' | null;
  isCustomModel?: boolean;
  customHasClips?: boolean;
  customHasHumanoidBones?: boolean;
  customBoneRest?: Map<THREE.Object3D, THREE.Euler>;
  customWrapper?: THREE.Group;
}

export function createCharacterRig(
  charId: CharacterId,
  isBot = false,
  textures?: WorldTextures,
  outfitId: OutfitId = 'specops',
  isTeammate = false,
  customOpts?: CustomAppearanceOpts
): CharacterRig {
  const spec = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
  const outfit = OUTFITS.find((o) => o.id === outfitId) || OUTFITS[0];
  const hasCustomLook = Boolean(!isBot && customOpts && (customOpts.faceId || customOpts.hairId || customOpts.genderOverride));
  const effectiveGender: 'male' | 'female' = customOpts?.genderOverride ?? spec.gender;
  const isFemale = effectiveGender === 'female';
  const customFace = customOpts?.faceId
    ? CUSTOM_FACES.find((f) => f.id === customOpts.faceId && !f.locked) || CUSTOM_FACES[0]
    : null;
  const customHair = customOpts?.hairId
    ? CUSTOM_HAIRS.find((h) => h.id === customOpts.hairId) || CUSTOM_HAIRS[0]
    : null;

  const isNakedStarter = !isBot && outfitId === 'underwear';
  const isCasualOutfit = !isBot && outfitId === 'casual';
  const isCommanderSuit = !isBot && outfitId === 'commander';
  const isTariqLegend = charId === 'tariq_legend' && !hasCustomLook && !isCommanderSuit;
  const isLegendarySuit =
    !isBot && !isCasualOutfit && !isCommanderSuit && (outfitId === 'legendary' || (isTariqLegend && outfitId !== 'underwear'));

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  if (textures?.contactShadow) {
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.02;
    group.add(shadowPlane);
  }

  // Squadmate green ring indicator under teammates
  if (isTeammate) {
    const teamRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 20),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    teamRing.rotation.x = -Math.PI / 2;
    teamRing.position.y = 0.04;
    group.add(teamRing);
  }

  const botTint = (Math.random() * 0x101010) | 0;
  const fabricNormal = textures?.fabricNormal || null;
  const fabricMap = textures?.tacticalFabric || null;
  const activeSkinColor = customFace ? customFace.skinColor : spec.skinColor;
  const activeHairColor = customHair ? customHair.color : spec.hairColor;
  const activeHairHex = customHair ? customHair.hex : `#${spec.hairColor.toString(16).padStart(6, '0')}`;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: activeSkinColor,
    map: textures?.humanSkin || null,
    normalMap: textures?.humanSkinNormal || null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.44,
    metalness: 0.01,
    sheen: 0.28,
    sheenColor: new THREE.Color(activeSkinColor),
    sheenRoughness: 0.52,
    clearcoat: 0.12,
    clearcoatRoughness: 0.68,
  });

  const faceSkinMat = isTariqLegend
    ? new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: textures?.humanJokerMask || textures?.humanFaceFemale || null,
        normalMap: textures?.humanSkinNormal || null,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.2,
      })
    : new THREE.MeshPhysicalMaterial({
        color: activeSkinColor,
        map: customFace
          ? getCustomFaceTexture(effectiveGender, customFace, activeHairHex)
          : (isFemale ? textures?.humanFaceFemale : textures?.humanFaceMale) || textures?.humanFace || null,
        normalMap: textures?.humanSkinNormal || null,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.42,
        metalness: 0.01,
        sheen: 0.26,
        sheenColor: new THREE.Color(activeSkinColor),
        sheenRoughness: 0.54,
        clearcoat: 0.14,
        clearcoatRoughness: 0.64,
      });

  const underwearMat = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    roughness: 0.84,
    metalness: 0.05,
  });

  const shirtMat = isNakedStarter
    ? skinMat
    : isCasualOutfit
      ? new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: textures?.casualStripedShirt || fabricMap,
          normalMap: fabricNormal,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughness: 0.82,
          metalness: 0.02,
          sheen: 0.22,
          sheenRoughness: 0.72,
        })
      : isLegendarySuit
        ? new THREE.MeshPhysicalMaterial({
            color: 0x111319,
            normalMap: fabricNormal,
            normalScale: new THREE.Vector2(0.62, 0.62),
            roughness: 0.28,
            metalness: 0.24,
            clearcoat: 0.48,
            clearcoatRoughness: 0.26,
          })
        : new THREE.MeshPhysicalMaterial({
            color: isBot ? (isTeammate ? 0x284b3b : 0x3b433b + botTint) : outfit.shirtColor,
            map: fabricMap,
            normalMap: fabricNormal,
            normalScale: new THREE.Vector2(1.08, 1.08),
            roughness: 0.8,
            metalness: 0.05,
            sheen: 0.22,
            sheenRoughness: 0.7,
          });

  const pantsMat = isNakedStarter
    ? skinMat
    : isCasualOutfit
      ? new THREE.MeshPhysicalMaterial({
          color: 0x9b8b67,
          map: fabricMap,
          normalMap: fabricNormal,
          normalScale: new THREE.Vector2(1.0, 1.0),
          roughness: 0.84,
          metalness: 0.03,
          sheen: 0.18,
        })
      : isLegendarySuit
        ? new THREE.MeshPhysicalMaterial({
            color: 0x0e1016,
            normalMap: fabricNormal,
            normalScale: new THREE.Vector2(0.6, 0.6),
            roughness: 0.3,
            metalness: 0.2,
            clearcoat: 0.4,
            clearcoatRoughness: 0.3,
          })
        : new THREE.MeshPhysicalMaterial({
            color: isBot ? (isTeammate ? 0x24332b : 0x2b2f2c) : outfit.pantsColor,
            map: fabricMap,
            normalMap: fabricNormal,
            normalScale: new THREE.Vector2(1.08, 1.08),
            roughness: 0.82,
            metalness: 0.04,
            sheen: 0.16,
          });

  const bootMat = new THREE.MeshStandardMaterial({
    color: isCasualOutfit ? 0xf2f4f7 : 0x111214,
    roughness: isCasualOutfit ? 0.56 : 0.48,
    metalness: isCasualOutfit ? 0.06 : 0.24,
  });

  const casualSoleMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.72,
    metalness: 0.04,
  });

  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x231f1b,
    roughness: 0.65,
    metalness: 0.15,
  });

  const sliderWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.52,
    metalness: 0.04,
  });

  const gloveMat =
    isNakedStarter || isCasualOutfit
      ? skinMat
      : isLegendarySuit || isCommanderSuit
        ? new THREE.MeshPhysicalMaterial({
            color: 0x0b0c10,
            normalMap: fabricNormal,
            roughness: 0.36,
            metalness: 0.16,
            clearcoat: 0.3,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x15171a,
            normalMap: fabricNormal,
            roughness: 0.76,
            metalness: 0.1,
          });

  const baseRigMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    map: fabricMap,
    normalMap: fabricNormal,
    roughness: 0.82,
    metalness: 0.14,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: isBot ? 0x1d1714 : activeHairColor,
    roughness: isTariqLegend ? 0.38 : 0.72,
    metalness: isTariqLegend ? 0.16 : 0.06,
    sheen: 0.24,
    sheenRoughness: 0.55,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: isTeammate ? 0x22c55e : isBot ? 0x6b7280 : spec.accentColor,
    map: textures?.gunmetal || null,
    normalMap: textures?.gunmetalNormal || null,
    roughness: 0.36,
    metalness: 0.72,
  });

  // =========================================================================
  // ARTICULATED HUMAN LEGS (Hip -> Thigh -> Knee -> Shin/Calf -> Ankle/Foot)
  // =========================================================================
  const thighProfile = [
    new THREE.Vector2(0.01, -0.42),
    new THREE.Vector2(0.068, -0.4),
    new THREE.Vector2(0.078, -0.26),
    new THREE.Vector2(0.092, -0.1),
    new THREE.Vector2(0.094, 0.0),
    new THREE.Vector2(0.01, 0.02),
  ];
  const thighGeo = new THREE.LatheGeometry(thighProfile, 16);

  const shinProfile = [
    new THREE.Vector2(0.01, -0.43),
    new THREE.Vector2(0.045, -0.42),
    new THREE.Vector2(0.052, -0.28),
    new THREE.Vector2(0.068, -0.14),
    new THREE.Vector2(0.064, -0.02),
    new THREE.Vector2(0.01, 0.01),
  ];
  const shinGeo = new THREE.LatheGeometry(shinProfile, 16);

  const makeHumanLeg = (xOffset: number) => {
    const hip = new THREE.Group();
    hip.position.set(xOffset, 0.9, 0);

    const thighMesh = new THREE.Mesh(thighGeo, pantsMat);
    thighMesh.scale.set(isFemale ? 0.89 : 0.97, 1.0, isFemale ? 1.02 : 1.08);
    thighMesh.castShadow = !isBot;
    thighMesh.receiveShadow = true;
    hip.add(thighMesh);

    if (isNakedStarter) {
      const briefLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.094, 0.086, 0.14, 14),
        underwearMat
      );
      briefLeg.position.y = -0.06;
      hip.add(briefLeg);
    } else {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.155, 0.12), pantsMat);
      pocket.position.set(xOffset < 0 ? -0.088 : 0.088, -0.2, 0.01);
      hip.add(pocket);
      if (isLegendarySuit) {
        [-0.14, -0.25].forEach((sy) => {
          const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.089, 0.086, 0.024, 14), gloveMat);
          strap.scale.set(0.92, 1, 1.04);
          strap.position.y = sy;
          hip.add(strap);
        });
      }
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.062 : 0.068, 12, 10), pantsMat);
    knee.add(kneeJoint);

    if (!isNakedStarter && !isLegendarySuit && !isCasualOutfit) {
      const kneePad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.067, 0.11, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
        bootMat
      );
      kneePad.position.set(0, -0.01, 0.016);
      knee.add(kneePad);
    }

    const shinMesh = new THREE.Mesh(shinGeo, pantsMat);
    shinMesh.scale.set(isFemale ? 0.88 : 0.96, 1.0, isFemale ? 1.0 : 1.06);
    shinMesh.castShadow = !isBot;
    shinMesh.receiveShadow = true;
    knee.add(shinMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -0.43, 0);
    knee.add(foot);

    if (isLegendarySuit) {
      // Exposed ankle & foot wearing white casual sliders / chappal
      const bareAnkle = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.08, 12), skinMat);
      bareAnkle.position.y = -0.39;
      knee.add(bareAnkle);

      const bareFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 6, 12), skinMat);
      bareFoot.rotation.x = Math.PI / 2;
      bareFoot.scale.set(0.94, 1.0, 0.65);
      bareFoot.position.set(0, -0.014, 0.056);
      foot.add(bareFoot);

      const sliderSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.028, 0.265), sliderWhiteMat);
      sliderSole.position.set(0, -0.045, 0.054);
      foot.add(sliderSole);

      const sliderStrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.058, 0.085, 14, 1, false, -Math.PI * 0.55, Math.PI * 1.1),
        sliderWhiteMat
      );
      sliderStrap.rotation.x = Math.PI / 2;
      sliderStrap.scale.set(1.04, 1.0, 0.72);
      sliderStrap.position.set(0, -0.012, 0.072);
      foot.add(sliderStrap);
    } else if (isCasualOutfit) {
      // Crisp white athletic sneakers with khaki pant cuffs above ankle
      const ankleSock = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.047, 0.085, 14), bootMat);
      ankleSock.position.y = -0.38;
      knee.add(ankleSock);

      const sneakerUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.135, 6, 12), bootMat);
      sneakerUpper.rotation.x = Math.PI / 2;
      sneakerUpper.scale.set(1.02, 1.0, 0.72);
      sneakerUpper.position.set(0, -0.012, 0.055);
      sneakerUpper.castShadow = !isBot;
      foot.add(sneakerUpper);

      const sneakerSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.032, 0.268), casualSoleMat);
      sneakerSole.position.set(0, -0.046, 0.054);
      foot.add(sneakerSole);
    } else {
      const bootAnkle = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.05, 0.12, 14), bootMat);
      bootAnkle.position.y = -0.36;
      knee.add(bootAnkle);

      const bootFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.14, 6, 12), bootMat);
      bootFoot.rotation.x = Math.PI / 2;
      bootFoot.scale.set(1.0, 1.0, 0.74);
      bootFoot.position.set(0, -0.012, 0.055);
      foot.add(bootFoot);

      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.032, 0.265), bootMat);
      bootSole.position.set(0, -0.046, 0.054);
      foot.add(bootSole);
    }

    return { hip, knee, foot };
  };

  const hipOffset = isFemale ? 0.102 : 0.112;
  const leftLegRig = makeHumanLeg(-hipOffset);
  const rightLegRig = makeHumanLeg(hipOffset);
  bodyPivot.add(leftLegRig.hip, rightLegRig.hip);

  // =========================================================================
  // ARTICULATED HUMAN TORSO + CHEST (Pelvis -> Upper Chest -> Shoulders/Head)
  // =========================================================================
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  bodyPivot.add(torso);

  const pelvisGeo = new THREE.LatheGeometry(
    isFemale
      ? [
          new THREE.Vector2(0.01, -0.03),
          new THREE.Vector2(0.145, 0.02),
          new THREE.Vector2(0.152, 0.09),
          new THREE.Vector2(0.124, 0.22),
          new THREE.Vector2(0.01, 0.24),
        ]
      : [
          new THREE.Vector2(0.01, -0.03),
          new THREE.Vector2(0.148, 0.02),
          new THREE.Vector2(0.162, 0.1),
          new THREE.Vector2(0.15, 0.22),
          new THREE.Vector2(0.01, 0.24),
        ],
    20
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, isNakedStarter ? skinMat : pantsMat);
  pelvisMesh.scale.set(isFemale ? 1.04 : 1.16, 1.0, 0.74);
  pelvisMesh.castShadow = !isBot;
  pelvisMesh.receiveShadow = true;
  torso.add(pelvisMesh);

  if (isNakedStarter) {
    const briefWaist = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.156 : 0.164, isFemale ? 0.152 : 0.16, 0.145, 18),
      underwearMat
    );
    briefWaist.scale.set(isFemale ? 1.06 : 1.18, 1, 0.75);
    briefWaist.position.y = 0.055;
    torso.add(briefWaist);
  } else {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.064, 18), isCasualOutfit ? beltMat : bootMat);
    belt.scale.set(isFemale ? 1.04 : 1.16, 1, 0.77);
    belt.position.y = 0.11;
    torso.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.026), accentMat);
    buckle.position.set(0, 0.11, 0.13);
    torso.add(buckle);
  }

  // Articulated Upper Chest Group (breathes, twists opposite hips when sprinting, leans when peeking)
  const chest = new THREE.Group();
  chest.position.set(0, 0.2, 0);
  torso.add(chest);

  const chestProfile = isFemale
    ? [
        new THREE.Vector2(0.01, -0.02),
        new THREE.Vector2(0.118, 0.02),
        new THREE.Vector2(0.158, 0.17),
        new THREE.Vector2(0.168, 0.28),
        new THREE.Vector2(0.148, 0.36),
        new THREE.Vector2(0.064, 0.41),
        new THREE.Vector2(0.01, 0.42),
      ]
    : [
        new THREE.Vector2(0.01, -0.02),
        new THREE.Vector2(0.148, 0.02),
        new THREE.Vector2(0.178, 0.16),
        new THREE.Vector2(0.208, 0.28),
        new THREE.Vector2(0.184, 0.36),
        new THREE.Vector2(0.072, 0.41),
        new THREE.Vector2(0.01, 0.42),
      ];
  const chestMesh = new THREE.Mesh(new THREE.LatheGeometry(chestProfile, 20), shirtMat);
  chestMesh.scale.set(isFemale ? 1.04 : 1.18, 1.0, 0.72);
  chestMesh.castShadow = !isBot;
  chestMesh.receiveShadow = true;
  chest.add(chestMesh);

  let capePivot: THREE.Object3D | undefined;
  if (isNakedStarter && isFemale) {
    const sportsTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.166, 0.148, 0.15, 18),
      underwearMat
    );
    sportsTop.scale.set(1.06, 1, 0.75);
    sportsTop.position.y = 0.19;
    chest.add(sportsTop);
  } else if (isCasualOutfit) {
    // Crew-neck trim collar on casual striped t-shirt (no heavy vest blocking shirt stripes)
    const teeCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.076, 0.013, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b4d2b, roughness: 0.85 })
    );
    teeCollar.rotation.x = Math.PI / 2;
    teeCollar.position.set(0, 0.402, 0.006);
    chest.add(teeCollar);
  } else if (isCommanderSuit) {
    // Black Military Tactical Collar, Epaulets, Gold Badge & Brown-Red Flowing Cape
    const milCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.085, 18), shirtMat);
    milCollar.position.y = 0.415;
    chest.add(milCollar);

    const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.22 });
    const chestBadge = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.02), goldTrimMat);
    chestBadge.position.set(-0.085, 0.26, 0.132);
    chest.add(chestBadge);

    [-0.175, 0.175].forEach((ex) => {
      const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.095), gloveMat);
      epaulet.position.set(ex, 0.375, 0);
      epaulet.rotation.z = ex < 0 ? 0.18 : -0.18;
      chest.add(epaulet);
    });

    const chestTacRig = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.168, 0.26, 16), gloveMat);
    chestTacRig.scale.set(isFemale ? 1.02 : 1.15, 1, 0.77);
    chestTacRig.position.y = 0.16;
    chest.add(chestTacRig);

    [-0.08, 0, 0.08].forEach((px) => {
      const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.095, 0.042), gloveMat);
      magPouch.position.set(px, 0.08, 0.145);
      chest.add(magPouch);
    });

    // Brown-Red Cape attached across shoulders draping down behind back
    const capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.36, -0.135);
    const capeMat = new THREE.MeshPhysicalMaterial({
      color: 0x72261d,
      map: fabricMap,
      normalMap: fabricNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.78,
      metalness: 0.04,
      sheen: 0.42,
      sheenColor: new THREE.Color(0x9a3428),
      sheenRoughness: 0.62,
      side: THREE.DoubleSide,
    });
    const capeGeo = new THREE.CylinderGeometry(0.24, 0.46, 1.08, 16, 4, true, Math.PI * 0.68, Math.PI * 0.64);
    capeGeo.translate(0, -0.54, 0);
    const capeMesh = new THREE.Mesh(capeGeo, capeMat);
    capeMesh.rotation.x = 0.16;
    capeMesh.castShadow = true;
    capeMesh.receiveShadow = true;

    const capeClasp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.04), capeMat);
    capeClasp.position.set(0, 0.01, 0.01);
    capeGroup.add(capeMesh, capeClasp);
    capeGroup.rotation.x = 0.06;
    chest.add(capeGroup);
    capePivot = capeGroup;
  } else if (isLegendarySuit) {
    // High-neck leather jacket collar + metallic silver center zipper
    const highCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.095, 18), shirtMat);
    highCollar.position.y = 0.425;
    chest.add(highCollar);

    const zipperMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.18 });
    const frontZip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.45, 0.018), zipperMat);
    frontZip.position.set(0, 0.22, 0.118);
    frontZip.rotation.x = -0.08;
    chest.add(frontZip);
  } else if (!isNakedStarter) {
    const baseChestRig = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.165, 0.27, 16), baseRigMat);
    baseChestRig.scale.set(isFemale ? 1.02 : 1.14, 1, 0.77);
    baseChestRig.position.y = 0.16;
    chest.add(baseChestRig);

    [-0.08, 0, 0.08].forEach((px) => {
      const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.095, 0.04), baseRigMat);
      magPouch.position.set(px, 0.08, 0.14);
      chest.add(magPouch);
    });
  }

  // Ballistic Armor Vests (Lv 1, 2, 3) mounted on Chest
  const makeVest = (color: number, metal: number, rough: number, thickness: number) => {
    const vGroup = new THREE.Group();
    const vMat = new THREE.MeshStandardMaterial({
      color,
      map: fabricMap,
      normalMap: fabricNormal,
      metalness: metal,
      roughness: rough,
    });
    const frontPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.188 + thickness, 0.172 + thickness, 0.36, 18),
      vMat
    );
    frontPlate.scale.set(isFemale ? 1.04 : 1.15, 1, 0.79 + thickness * 1.4);
    frontPlate.position.y = 0.18;
    vGroup.add(frontPlate);
    vGroup.visible = false;
    chest.add(vGroup);
    return vGroup;
  };
  const vest1 = makeVest(0x3a423a, 0.2, 0.75, 0.015);
  const vest2 = makeVest(0x283038, 0.38, 0.58, 0.026);
  const vest3 = makeVest(0x16181d, 0.62, 0.4, 0.038);

  const makePack = (w: number, h: number, d: number, color: number) => {
    const pGroup = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: fabricMap,
      normalMap: fabricNormal,
      roughness: 0.85,
      metalness: 0.08,
    });
    const main = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.45, h * 0.5, 6, 12), mat);
    main.scale.set(1.0, 1.0, d / w);
    main.position.set(0, 0.18, -0.15 - d * 0.42);
    pGroup.add(main);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, h * 0.35, 0.06), accentMat);
    pocket.position.set(0, 0.09, -0.15 - d * 0.82);
    pGroup.add(pocket);
    pGroup.visible = false;
    chest.add(pGroup);
    return pGroup;
  };
  const backpack1 = makePack(0.32, 0.38, 0.14, 0x4d4940);
  const backpack2 = makePack(0.36, 0.45, 0.18, 0x35422e);
  const backpack3 = makePack(0.42, 0.52, 0.22, 0x16181c);

  const panOnBack = new THREE.Group();
  const panDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.14, 0.035, 16),
    new THREE.MeshStandardMaterial({
      color: 0x181b1f,
      map: textures?.gunmetal || null,
      normalMap: textures?.gunmetalNormal || null,
      metalness: 0.86,
      roughness: 0.32,
    })
  );
  panDisc.rotation.x = Math.PI / 2;
  const panHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0x111317, metalness: 0.6, roughness: 0.4 })
  );
  panHandle.position.set(0, -0.22, 0);
  panOnBack.add(panDisc, panHandle);
  panOnBack.position.set(0.12, -0.02, -0.19);
  panOnBack.rotation.z = -0.32;
  panOnBack.visible = false;
  chest.add(panOnBack);

  // =========================================================================
  // PHOTOREALISTIC UE5 METAHUMAN HEAD (AI Face Skin + Neck + Jaw + Hair)
  // =========================================================================
  const head = new THREE.Group();
  head.position.set(0, 0.4, 0);
  chest.add(head);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.046 : 0.055, isFemale ? 0.058 : 0.068, 0.12, 16),
    skinMat
  );
  neck.position.y = 0.045;
  head.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 28, 22), faceSkinMat);
  cranium.rotation.y = -Math.PI / 2;
  cranium.scale.set(1.03, 1.07, isFemale ? 0.85 : 0.9);
  cranium.position.set(0, 0.205, 0);
  cranium.castShadow = !isBot;
  head.add(cranium);

  const jaw = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.08 : 0.09, isFemale ? 0.052 : 0.062, 0.09, 16),
    isTariqLegend ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36 }) : skinMat
  );
  jaw.scale.set(0.88, 1, 0.94);
  jaw.position.set(0, 0.132, 0.01);
  head.add(jaw);

  if (isTariqLegend) {
    // 3D Glossy Red Round Clown Nose on Joker Mask
    const clownNose = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 16, 14),
      new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.18, metalness: 0.05, clearcoat: 0.85 })
    );
    clownNose.position.set(0, 0.184, 0.118);
    head.add(clownNose);
  } else {
    const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 4, 8), skinMat);
    noseBridge.rotation.x = -0.22;
    noseBridge.position.set(0, 0.186, 0.105);
    head.add(noseBridge);
  }

  const chin = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 12, 10),
    isTariqLegend ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36 }) : skinMat
  );
  chin.scale.set(1.0, 0.68, 0.84);
  chin.position.set(0, 0.106, 0.048);
  head.add(chin);

  [-0.096, 0.096].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), skinMat);
    ear.scale.set(0.42, 1.12, 0.78);
    ear.position.set(ex, 0.195, -0.004);
    head.add(ear);
  });

  // Subtle 3D sculpted beard & furrowed angry brow volume for custom rugged male faces
  if (!isTariqLegend && !isFemale && customFace && customFace.facialHair === 'beard') {
    const beardMat = new THREE.MeshStandardMaterial({
      color: customFace.id === 'face_rugged' ? 0x4b2314 : 0x261d18,
      roughness: 0.9,
      metalness: 0.02,
    });
    const beardJaw = new THREE.Mesh(new THREE.SphereGeometry(0.084, 16, 12), beardMat);
    beardJaw.scale.set(0.95, 0.72, 0.88);
    beardJaw.position.set(0, 0.126, 0.026);
    head.add(beardJaw);
  }

  if (!isTariqLegend && customFace && customFace.expression === 'angry') {
    [-1, 1].forEach((side) => {
      const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.022), skinMat);
      browRidge.position.set(side * 0.034, 0.228, 0.094);
      browRidge.rotation.z = side * 0.22;
      head.add(browRidge);
    });
  }

  // Hairstyle: 12 Custom Sculpted Hairstyles OR Default Character Hair
  const activeStyle = customHair?.style ?? (isTariqLegend ? 'twin' : isFemale ? 'ponytail' : 'auburn_crop');

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(
      activeStyle === 'buzz' ? 0.116 : 0.12,
      22,
      16,
      0,
      Math.PI * 2,
      0,
      Math.PI * (activeStyle === 'bob' ? 0.64 : isFemale ? 0.6 : 0.52)
    ),
    hairMat
  );
  hairCap.scale.set(0.92, 1.04, 1.04);
  hairCap.position.set(0, 0.214, -0.01);
  hairCap.rotation.x = -0.22;
  head.add(hairCap);

  if (activeStyle === 'twin') {
    [-0.042, -0.014, 0.014, 0.042].forEach((bx, idx) => {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.058, 4, 8), hairMat);
      bang.position.set(bx, 0.268 - Math.abs(idx - 1.5) * 0.006, 0.092);
      bang.rotation.x = 0.36;
      bang.rotation.z = (idx - 1.5) * 0.08;
      head.add(bang);
    });
    [-1, 1].forEach((side) => {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 12), beltMat);
      tie.position.set(side * 0.105, 0.282, -0.02);
      tie.rotation.y = side * 0.65;
      head.add(tie);

      const upperTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 6, 12), hairMat);
      upperTail.position.set(side * 0.148, 0.215, -0.042);
      upperTail.rotation.z = side * 0.34;
      upperTail.rotation.x = 0.12;
      head.add(upperTail);

      const lowerTail = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.26, 12), hairMat);
      lowerTail.rotation.x = Math.PI - 0.1;
      lowerTail.rotation.z = side * -0.14;
      lowerTail.position.set(side * 0.175, 0.045, -0.065);
      head.add(lowerTail);
    });
  } else if (activeStyle === 'auburn_crop') {
    // Textured short brown-reddish locks across crown & tousled fringe
    for (let i = 0; i < 6; i++) {
      const lx = (i - 2.5) * 0.028;
      const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.052, 4, 8), hairMat);
      tuft.position.set(lx, 0.295 - Math.abs(lx) * 0.25, 0.045 - (i % 2) * 0.02);
      tuft.rotation.x = 0.65;
      tuft.rotation.z = -lx * 1.4;
      head.add(tuft);
    }
    const backFade = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.094, 0.07, 16), hairMat);
    backFade.position.set(0, 0.215, -0.015);
    head.add(backFade);
  } else if (activeStyle === 'spiky') {
    for (let i = 0; i < 7; i++) {
      const ang = (i / 6 - 0.5) * 1.4;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.088, 6), hairMat);
      spike.position.set(Math.sin(ang) * 0.055, 0.328 - Math.abs(ang) * 0.02, 0.035 - (i % 2) * 0.038);
      spike.rotation.x = 0.24;
      spike.rotation.z = -ang * 0.4;
      head.add(spike);
    }
  } else if (activeStyle === 'pompadour') {
    const pomp = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.11, 8, 12), hairMat);
    pomp.rotation.x = Math.PI * 0.42;
    pomp.position.set(0, 0.312, 0.035);
    head.add(pomp);
  } else if (activeStyle === 'side_part') {
    const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.115, 6, 12), hairMat);
    sweep.rotation.z = 1.25;
    sweep.rotation.y = 0.2;
    sweep.position.set(0.018, 0.296, 0.038);
    head.add(sweep);
  } else if (activeStyle === 'mohawk') {
    for (let z = -0.06; z <= 0.08; z += 0.035) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 6), hairMat);
      fin.position.set(0, 0.335, z);
      fin.rotation.x = 0.18;
      head.add(fin);
    }
  } else if (activeStyle === 'curly') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 2 === 0 ? 0.055 : 0.028;
      const curl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), hairMat);
      curl.position.set(Math.cos(a) * r, 0.305 + (i % 3) * 0.014, Math.sin(a) * r);
      head.add(curl);
    }
  } else if (activeStyle === 'slick') {
    const slickSweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 6, 12), hairMat);
    slickSweep.rotation.x = Math.PI * 0.48;
    slickSweep.scale.set(1.28, 1.0, 0.78);
    slickSweep.position.set(0, 0.295, -0.015);
    head.add(slickSweep);
  } else if (activeStyle === 'manbun') {
    const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), hairMat);
    topBun.position.set(0, 0.32, -0.065);
    head.add(topBun);
  } else if (activeStyle === 'bob') {
    [-1, 1].forEach((side) => {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 6, 10), hairMat);
      sideLock.position.set(side * 0.1, 0.195, -0.01);
      sideLock.rotation.z = side * -0.08;
      head.add(sideLock);
    });
    const backBob = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.112, 0.16, 14), hairMat);
    backBob.position.set(0, 0.185, -0.035);
    head.add(backBob);
  } else if (activeStyle === 'ponytail') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), hairMat);
    bun.position.set(0, 0.21, -0.125);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.19, 10), hairMat);
    tail.rotation.x = Math.PI - 0.22;
    tail.position.set(0, 0.11, -0.145);
    head.add(bun, tail);
  }

  // Commander Gear: Black Tactical Half-Mask + Black Military Cap with Gold Badge
  if (isCommanderSuit) {
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0x101216,
      map: fabricMap,
      normalMap: fabricNormal,
      roughness: 0.72,
      metalness: 0.12,
    });
    const halfMask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.072, 0.098, 18, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
      maskMat
    );
    halfMask.position.set(0, 0.15, 0.025);
    const maskNose = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.046, 0.032), maskMat);
    maskNose.position.set(0, 0.18, 0.102);
    maskNose.rotation.x = -0.25;
    head.add(halfMask, maskNose);

    // Black Military Patrol / Tactical Cap + Curved Visor + Gold Crest Badge
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x101318,
      map: fabricMap,
      normalMap: fabricNormal,
      roughness: 0.65,
      metalness: 0.14,
    });
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.124, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      capMat
    );
    capCrown.scale.set(0.95, 0.96, 1.06);
    capCrown.position.set(0, 0.228, -0.004);
    capCrown.rotation.x = -0.1;

    const capBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.124, 0.014, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      capMat
    );
    capBrim.position.set(0, 0.232, 0.072);
    capBrim.rotation.x = 0.22;

    const goldBadgeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.25,
      metalness: 0.92,
      roughness: 0.18,
    });
    const badgeShield = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), goldBadgeMat);
    badgeShield.scale.set(1.15, 1.2, 0.4);
    badgeShield.position.set(0, 0.275, 0.118);

    const badgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.012), goldBadgeMat);
    badgeBar.position.set(0, 0.244, 0.122);

    head.add(capCrown, capBrim, badgeShield, badgeBar);
  }

  // Helmets Lv 1, 2, 3
  const makeHelmet = (lvl: 1 | 2 | 3) => {
    const hGroup = new THREE.Group();
    const color = lvl === 1 ? 0x383e28 : lvl === 2 ? 0x282d33 : 0x16181c;
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: lvl === 3 ? textures?.gunmetal || null : fabricMap,
      normalMap: lvl === 3 ? textures?.gunmetalNormal || null : fabricNormal,
      metalness: lvl === 3 ? 0.72 : 0.28,
      roughness: lvl === 3 ? 0.34 : 0.66,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mat
    );
    dome.scale.set(0.96, 1.04, 1.08);
    dome.position.set(0, 0.222, -0.006);
    dome.rotation.x = -0.14;
    hGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.011, 6, 18), mat);
    rim.rotation.x = Math.PI / 2 - 0.14;
    rim.scale.set(0.95, 1.08, 1);
    rim.position.set(0, 0.208, -0.006);
    hGroup.add(rim);

    if (lvl === 3) {
      const shield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.134, 0.124, 0.135, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
        new THREE.MeshStandardMaterial({ color: 0x1e2126, metalness: 0.82, roughness: 0.28 })
      );
      shield.position.set(0, 0.175, 0.012);
      const slit = new THREE.Mesh(
        new THREE.BoxGeometry(0.146, 0.024, 0.022),
        new THREE.MeshStandardMaterial({ color: 0x090b0f, metalness: 0.94, roughness: 0.08 })
      );
      slit.position.set(0, 0.202, 0.137);
      hGroup.add(shield, slit);
    }
    hGroup.visible = false;
    head.add(hGroup);
    return hGroup;
  };
  const helmet1 = makeHelmet(1);
  const helmet2 = makeHelmet(2);
  const helmet3 = makeHelmet(3);

  // =========================================================================
  // ARTICULATED HUMAN ARMS (Shoulder -> Bicep -> Elbow -> Forearm -> Wrist/Hand + Fingers)
  // =========================================================================
  const upperArmProfile = [
    new THREE.Vector2(0.01, -0.27),
    new THREE.Vector2(isFemale ? 0.039 : 0.047, -0.26),
    new THREE.Vector2(isFemale ? 0.046 : 0.056, -0.13),
    new THREE.Vector2(isFemale ? 0.05 : 0.06, -0.02),
    new THREE.Vector2(0.01, 0.01),
  ];
  const upperArmGeo = new THREE.LatheGeometry(upperArmProfile, 14);

  const forearmProfile = [
    new THREE.Vector2(0.01, -0.24),
    new THREE.Vector2(0.029, -0.23),
    new THREE.Vector2(0.036, -0.14),
    new THREE.Vector2(isFemale ? 0.04 : 0.048, -0.04),
    new THREE.Vector2(0.01, 0.0),
  ];
  const forearmGeo = new THREE.LatheGeometry(forearmProfile, 14);

  const makeHumanArm = (xOffset: number, isRight: boolean) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 0.33, 0);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.055 : 0.067, 12, 10), shirtMat);
    shoulder.add(deltoid);

    const bicep = new THREE.Mesh(upperArmGeo, shirtMat);
    bicep.castShadow = !isBot;
    shoulder.add(bicep);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.039 : 0.046, 10, 10), shirtMat);
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(forearmGeo, isLegendarySuit || isCommanderSuit ? shirtMat : skinMat);
    forearm.castShadow = !isBot;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.set(0, -0.24, 0);
    elbow.add(hand);

    const handFingerMat = isLegendarySuit || isCommanderSuit ? gloveMat : skinMat;
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.035, 10), handFingerMat);
    wrist.position.y = -0.012;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.032), isCasualOutfit ? skinMat : gloveMat);
    palm.position.set(0, -0.052, 0.008);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.028, 4, 6), handFingerMat);
    thumb.position.set(isRight ? -0.03 : 0.03, -0.052, 0.024);
    thumb.rotation.x = 0.55;
    hand.add(wrist, palm, thumb);

    // 4 sculpted articulated fingers
    for (let f = 0; f < 4; f++) {
      const fx = -0.018 + f * 0.012;
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.03, 4, 6), handFingerMat);
      finger.position.set(fx, -0.098, 0.014);
      finger.rotation.x = 0.16;
      hand.add(finger);
    }

    return { shoulder, elbow, hand };
  };

  const armOffset = isFemale ? 0.205 : 0.245;
  const leftArmRig = makeHumanArm(-armOffset, false);
  const rightArmRig = makeHumanArm(armOffset, true);
  chest.add(leftArmRig.shoulder, rightArmRig.shoulder);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.02, -0.05, 0.07);
  rightArmRig.hand.add(weaponMount);

  // Parachute Canopy
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.set(0, 2.25, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: isTeammate ? 0x16a34a : isBot ? 0x3b4739 : 0xd97706,
    map: fabricMap,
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

  return {
    group,
    bodyPivot,
    torso,
    chest,
    head,
    leftArm: leftArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    leftHand: leftArmRig.hand,
    rightArm: rightArmRig.shoulder,
    rightElbow: rightArmRig.elbow,
    rightHand: rightArmRig.hand,
    leftLeg: leftLegRig.hip,
    leftKnee: leftLegRig.knee,
    leftFoot: leftLegRig.foot,
    rightLeg: rightLegRig.hip,
    rightKnee: rightLegRig.knee,
    rightFoot: rightLegRig.foot,
    weaponMount,
    helmetMeshes: [helmet1, helmet2, helmet3],
    vestMeshes: [vest1, vest2, vest3],
    backpackMeshes: [backpack1, backpack2, backpack3],
    panOnBack,
    parachuteGroup,
    cape: capePivot,
  };
}

// =========================================================================
// REALISTIC FIREARMS WITH PBR GUNMETAL + 4 FREE WEAPON SKINS + SCAR-L
// =========================================================================
export function createWeaponModel(
  weaponId: WeaponId,
  scopeLevel: ScopeLevel = 1,
  textures?: WorldTextures,
  gunSkinId: GunSkinId = 'default',
  hasGrip = false
): THREE.Group {
  const g = new THREE.Group();
  const gmMap = textures?.gunmetal || null;
  const gmNorm = textures?.gunmetalNormal || null;
  const walnutMap = textures?.walnutWood || null;
  const skin = GUN_SKINS.find((s) => s.id === gunSkinId) || GUN_SKINS[0];
  const hasCustomSkin = gunSkinId !== 'default';
  const isGlacier = gunSkinId === 'glacier';
  const isSilverBlue = gunSkinId === 'silver_blue';

  const parkerizedSteel = isGlacier
    ? new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        map: textures?.glacierIce || gmMap,
        normalMap: gmNorm,
        normalScale: new THREE.Vector2(0.55, 0.55),
        emissive: 0x0284c7,
        emissiveIntensity: 0.42,
        metalness: 0.22,
        roughness: 0.09,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.86,
      })
    : new THREE.MeshStandardMaterial({
        color: isSilverBlue ? 0xe2e8f0 : hasCustomSkin ? skin.primaryColor : 0x262b32,
        map: gmMap,
        normalMap: gmNorm,
        normalScale: new THREE.Vector2(0.7, 0.7),
        metalness: isSilverBlue ? 0.92 : hasCustomSkin ? skin.metalness : 0.88,
        roughness: isSilverBlue ? 0.18 : hasCustomSkin ? skin.roughness : 0.26,
      });
  const gunmetal = isGlacier
    ? new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        map: textures?.glacierIce || gmMap,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.12,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.9,
      })
    : new THREE.MeshStandardMaterial({
        color: isSilverBlue ? 0x1d4ed8 : hasCustomSkin ? skin.trimColor : 0x3b424c,
        map: gmMap,
        normalMap: gmNorm,
        normalScale: new THREE.Vector2(0.85, 0.85),
        metalness: isSilverBlue ? 0.88 : 0.85,
        roughness: isSilverBlue ? 0.2 : 0.24,
      });
  const polymerMat = isGlacier
    ? new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        map: textures?.glacierIce || null,
        emissive: 0x0284c7,
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.25,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.88,
      })
    : new THREE.MeshStandardMaterial({
        color: isSilverBlue
          ? 0x2563eb
          : hasCustomSkin
            ? skin.trimColor
            : weaponId === 'awm'
              ? 0x3b4d32
              : weaponId === 'scarl'
                ? 0xffffff
                : weaponId === 'm416'
                  ? 0x252a30
                  : weaponId === 'p90' || weaponId === 'uzi'
                    ? 0x1d2026
                    : 0x181b20,
        map: !hasCustomSkin && weaponId === 'scarl' ? textures?.fdeTan || null : null,
        roughness: isSilverBlue ? 0.26 : weaponId === 'scarl' ? 0.62 : 0.56,
        metalness: isSilverBlue ? 0.78 : hasCustomSkin ? 0.45 : weaponId === 'scarl' ? 0.18 : 0.22,
      });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: hasCustomSkin ? skin.primaryColor : weaponId === 'kar98' ? 0xc2926b : 0xd8a88a,
    map: walnutMap,
    metalness: hasCustomSkin ? 0.4 : 0.06,
    roughness: 0.5,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a8a,
    metalness: 0.92,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  if (weaponId === 'pan') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.042, 20), parkerizedSteel);
    disc.rotation.x = Math.PI / 2;
    disc.position.z = 0.25;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.014, 8, 20), gunmetal);
    rim.position.z = 0.27;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10), polymerMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.06;
    g.add(disc, rim, handle);
    return g;
  }

  if (weaponId === 'grenade') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x3a472b, roughness: 0.58, metalness: 0.35 })
    );
    body.scale.set(1, 1.18, 1);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.035, 10), gunmetal);
    collar.position.y = 0.088;
    const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.065, 0.04), parkerizedSteel);
    spoon.position.set(0, 0.078, 0.022);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12), gunmetal);
    ring.position.set(0.02, 0.095, 0);
    g.add(body, collar, spoon, ring);
    return g;
  }

  if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.048, 0.25), parkerizedSteel);
    slide.position.set(0, 0.058, 0.095);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.032, 0.22), polymerMat);
    frame.position.set(0, 0.024, 0.085);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 10), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.056, 0.225);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.115, 0.052), polymerMat);
    grip.position.set(0, -0.028, 0.012);
    grip.rotation.x = 0.26;
    g.add(slide, frame, barrel, grip);
    if (scopeLevel > 1) {
      const miniScope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.085, 10),
        parkerizedSteel
      );
      miniScope.rotation.x = Math.PI / 2;
      miniScope.position.set(0, 0.095, 0.09);
      const miniLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.013, 0.008, 10),
        lensMat
      );
      miniLens.rotation.x = Math.PI / 2;
      miniLens.position.set(0, 0.095, 0.135);
      g.add(miniScope, miniLens);
    }
    if (hasGrip) {
      const foreGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.01, 0.07, 8), polymerMat);
      foreGrip.position.set(0, -0.02, 0.16);
      g.add(foreGrip);
    }
    return g;
  }

  const isSniper = weaponId === 'awm' || weaponId === 'kar98';
  const isKar98 = weaponId === 'kar98';
  const isDp28 = weaponId === 'dp28';
  const isP90 = weaponId === 'p90';
  const isUzi = weaponId === 'uzi';
  const isAkm = weaponId === 'akm';
  const isUmp = weaponId === 'ump';
  const isScarl = weaponId === 'scarl';

  if (isUzi) {
    // Micro UZI: compact stamped steel blocky frame with mag inside pistol grip
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.064, 0.24), parkerizedSteel);
    body.position.set(0, 0.036, 0.07);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.044, 0.11), gunmetal);
    shroud.position.set(0, 0.025, 0.19);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.08, 10), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.038, 0.27);
    const sightF = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.025, 0.016), parkerizedSteel);
    sightF.position.set(0, 0.078, 0.175);
    const sightR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.016), parkerizedSteel);
    sightR.position.set(0, 0.078, -0.025);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.125, 0.052), polymerMat);
    grip.position.set(0, -0.052, 0.045);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.038), gunmetal);
    mag.position.set(0, -0.145, 0.045);
    g.add(body, shroud, barrel, sightF, sightR, grip, mag);
    return g;
  }

  if (isP90) {
    // FN P90: sleek futuristic bullpup with translucent horizontal top magazine
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.105, 0.44), polymerMat);
    hull.position.set(0, 0.018, 0.08);
    const upperBridge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.16), parkerizedSteel);
    upperBridge.position.set(0, 0.095, 0.22);
    const topMag = new THREE.Mesh(
      new THREE.BoxGeometry(0.046, 0.026, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x8b7355, transparent: true, opacity: 0.72, roughness: 0.25, metalness: 0.18 })
    );
    topMag.position.set(0, 0.078, 0.03);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.11, 10), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, 0.34);
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.125, 0.09), polymerMat);
    butt.position.set(0, 0.01, -0.16);
    g.add(hull, upperBridge, topMag, barrel, butt);
    if (scopeLevel > 1) {
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.017, 0.13, 12), parkerizedSteel);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.125, 0.22);
      g.add(scopeTube);
    }
    return g;
  }

  const recLen = isSniper ? 0.44 : isDp28 ? 0.42 : isUmp ? 0.3 : isScarl ? 0.36 : 0.34;
  const upperRec = new THREE.Mesh(
    new THREE.BoxGeometry(isDp28 ? 0.062 : 0.056, isScarl ? 0.068 : 0.058, recLen),
    isKar98 ? walnutMat : isSniper || isScarl ? polymerMat : parkerizedSteel
  );
  upperRec.position.set(0, 0.038, recLen * 0.32);
  const lowerRec = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.046, recLen * 0.85),
    isKar98 ? walnutMat : isSniper ? polymerMat : gunmetal
  );
  lowerRec.position.set(0, -0.008, recLen * 0.25);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, recLen * 1.15), parkerizedSteel);
  rail.position.set(0, 0.074, recLen * 0.45);
  g.add(upperRec, lowerRec, rail);

  const hgLen = isSniper ? 0.34 : isDp28 ? 0.38 : isUmp ? 0.18 : 0.32;
  const handguard = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.054, hgLen),
    isAkm || isKar98 ? walnutMat : isScarl || isSniper ? polymerMat : parkerizedSteel
  );
  handguard.position.set(0, 0.034, recLen * 0.78 + hgLen * 0.45);
  g.add(handguard);

  const barrelLen = isSniper ? 0.56 : isDp28 ? 0.48 : isUmp ? 0.16 : 0.31;
  const barrelStartZ = recLen * 0.78 + hgLen * 0.85;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.017, barrelLen, 12),
    parkerizedSteel
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, barrelStartZ + barrelLen * 0.45);
  const muzzle = new THREE.Mesh(
    new THREE.BoxGeometry(isSniper ? 0.038 : isDp28 ? 0.03 : 0.026, isDp28 ? 0.03 : 0.026, isDp28 ? 0.1 : 0.07),
    gunmetal
  );
  muzzle.position.set(0, 0.04, barrelStartZ + barrelLen * 0.94);
  g.add(barrel, muzzle);

  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, isScarl ? 0.095 : 0.078, isKar98 ? 0.3 : 0.25),
    isAkm || isKar98 || isDp28 ? walnutMat : polymerMat
  );
  stock.position.set(0, 0.01, -0.14);
  const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.105, 0.032), parkerizedSteel);
  buttPad.position.set(0, -0.002, isKar98 ? -0.295 : -0.27);
  g.add(stock, buttPad);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.05), isDp28 ? walnutMat : polymerMat);
  grip.position.set(0, -0.072, 0.015);
  grip.rotation.x = 0.28;
  g.add(grip);

  if (hasGrip) {
    const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.08), gunmetal);
    underRail.position.set(0, 0.0, recLen * 0.78 + hgLen * 0.45);
    const vertGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.095, 10), polymerMat);
    vertGrip.position.set(0, -0.052, recLen * 0.78 + hgLen * 0.45);
    g.add(underRail, vertGrip);
  }

  if (isDp28) {
    // Iconic circular DP-28 top pan magazine + front bipod
    const panMag = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.118, 0.034, 22), gunmetal);
    panMag.position.set(0, 0.092, 0.22);
    const panHub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.042, 12), parkerizedSteel);
    panHub.position.set(0, 0.098, 0.22);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, 0.24, 6), parkerizedSteel);
    legL.position.set(-0.04, -0.085, 0.56);
    legL.rotation.z = 0.24;
    const legR = legL.clone();
    legR.position.x = 0.04;
    legR.rotation.z = -0.24;
    g.add(panMag, panHub, legL, legR);
  } else if (isAkm) {
    const magTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.064), gunmetal);
    magTop.position.set(0, -0.07, 0.18);
    magTop.rotation.x = -0.18;
    const magLow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.06), gunmetal);
    magLow.position.set(0, -0.155, 0.215);
    magLow.rotation.x = -0.46;
    g.add(magTop, magLow);
  } else if (isKar98) {
    // Bolt-action handle
    const boltShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 8), parkerizedSteel);
    boltShaft.rotation.z = Math.PI / 2;
    boltShaft.position.set(0.038, 0.048, 0.09);
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), gunmetal);
    boltKnob.position.set(0.068, 0.042, 0.09);
    g.add(boltShaft, boltKnob);
  } else {
    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, isSniper ? 0.075 : isUmp ? 0.2 : 0.17, isUmp ? 0.044 : 0.064),
      isScarl ? polymerMat : parkerizedSteel
    );
    mag.position.set(0, isSniper ? -0.055 : -0.1, 0.17);
    if (!isSniper && !isUmp) mag.rotation.x = -0.08;
    g.add(mag);
  }

  if (scopeLevel > 1 || isSniper) {
    const scopeLen = scopeLevel >= 8 || isSniper ? 0.28 : scopeLevel >= 4 ? 0.21 : 0.15;
    const scopeRadius = scopeLevel >= 8 || isSniper ? 0.027 : 0.022;
    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(scopeRadius, scopeRadius * 0.85, scopeLen, 14),
      parkerizedSteel
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.102, 0.15);
    const frontLens = new THREE.Mesh(
      new THREE.CylinderGeometry(scopeRadius * 0.82, scopeRadius * 0.82, 0.008, 12),
      lensMat
    );
    frontLens.rotation.x = Math.PI / 2;
    frontLens.position.set(0, 0.102, 0.15 + scopeLen * 0.5);
    g.add(scopeTube, frontLens);
  } else {
    const holoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.065), parkerizedSteel);
    holoFrame.position.set(0, 0.094, 0.13);
    g.add(holoFrame);
  }

  if (isGlacier) {
    // 3D Crystal Ice Shards & Icicles for Glacier M416 / Firearms
    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.6,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });
    const shardGeo = new THREE.ConeGeometry(0.013, 0.068, 5);
    [
      [0.024, 0.01, 0.36, 2.75],
      [-0.024, 0.012, 0.44, 2.85],
      [0.0, 0.005, 0.52, Math.PI],
      [0.02, -0.03, -0.16, 2.95],
      [-0.018, -0.028, -0.22, 3.0],
    ].forEach(([sx, sy, sz, rx]) => {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(sx, sy, sz);
      shard.rotation.x = rx;
      g.add(shard);
    });
  }

  return g;
}

// =========================================================================
// VEHICLES (UAZ, DACIA, BIKE) & ANIMATED RIDEABLE HORSES
// =========================================================================
export function createVehicleModel(type: VehicleType, textures?: WorldTextures): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2024,
    map: textures?.gunmetal || null,
    roughness: 0.4,
    metalness: 0.78,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.85, metalness: 0.1 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.08,
    metalness: 0.85,
    transparent: true,
    opacity: 0.78,
  });

  if (type === 'horse') {
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x5c3720, roughness: 0.82, metalness: 0.04 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0x1a130e, roughness: 0.92 });
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.35, 8, 14), coatMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 1.32, 0);
    body.castShadow = true;
    g.add(body);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.65), saddleMat);
    saddle.position.set(0, 1.66, -0.05);
    g.add(saddle);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.85, 10), coatMat);
    neck.rotation.x = 0.52;
    neck.position.set(0, 1.82, 0.88);
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.14), maneMat);
    mane.rotation.x = 0.52;
    mane.position.set(0, 1.92, 0.72);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.56), coatMat);
    head.rotation.x = 0.35;
    head.position.set(0, 2.15, 1.24);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.85, 8), maneMat);
    tail.rotation.x = -0.35;
    tail.position.set(0, 1.15, -1.05);
    g.add(neck, mane, head, tail);

    const legs: THREE.Group[] = [];
    [
      [-0.24, 1.12, 0.58],
      [0.24, 1.12, 0.58],
      [-0.24, 1.12, -0.58],
      [0.24, 1.12, -0.58],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Group();
      leg.position.set(lx, ly, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.065, 1.05, 8), coatMat);
      upper.position.y = -0.52;
      upper.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), maneMat);
      hoof.position.y = -1.04;
      leg.add(upper, hoof);
      g.add(leg);
      legs.push(leg);
    });
    g.userData.legs = legs;
    return g;
  }

  if (type === 'bike') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b442d, roughness: 0.45, metalness: 0.5 });
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.85), frameMat);
    tank.position.set(0, 0.92, 0.1);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.75), tireMat);
    seat.position.set(0, 0.86, -0.45);
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.48), metalMat);
    engine.position.set(0, 0.55, 0.05);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8), metalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.15, 0.62);
    const headlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    headlight.position.set(0, 1.02, 0.78);
    g.add(tank, seat, engine, bar, headlight);

    [-0.78, 0.78].forEach((wz) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 16), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.42, wz);
      wheel.castShadow = true;
      g.add(wheel);
    });
    return g;
  }

  const isUaz = type === 'uaz';
  const bodyMat = isUaz
    ? new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: textures?.uazBodyPaint || textures?.metalHangar || null,
        normalMap: textures?.uazBodyNormal || null,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.52,
        metalness: 0.36,
        clearcoat: 0.24,
        clearcoatRoughness: 0.46,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x4b657d,
        map: textures?.metalHangar || null,
        roughness: 0.36,
        metalness: 0.62,
      });

  const uazMirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.uazMirrorGlass || null,
    roughness: 0.06,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.4,
  });

  const uazHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.uazHeadlight || null,
    emissive: new THREE.Color(0xffdfa0),
    emissiveMap: textures?.uazHeadlight || null,
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.25,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x16191d,
    roughness: 0.58,
    metalness: 0.55,
  });

  // Lower Chassis + Hood + Cabin
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(isUaz ? 2.16 : 1.98, isUaz ? 0.94 : 0.72, isUaz ? 4.32 : 4.55),
    bodyMat
  );
  lower.position.set(0, isUaz ? 0.92 : 0.76, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(isUaz ? 2.02 : 1.82, isUaz ? 0.92 : 0.68, isUaz ? 2.68 : 2.2),
    bodyMat
  );
  cabin.position.set(0, isUaz ? 1.82 : 1.44, isUaz ? -0.55 : -0.25);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  g.add(cabin);

  // Windshield + Side Windows (AI reflected sky/forest mirror texture on UAZ, sleek dark glass on Dacia)
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(isUaz ? 1.86 : 1.68, isUaz ? 0.64 : 0.56, isUaz ? 2.74 : 2.26),
    isUaz ? uazMirrorMat : glassMat
  );
  windshield.position.copy(cabin.position);
  g.add(windshield);

  if (isUaz) {
    // Sloped Armored Hood Panel + Front Grille Slats + Heavy Steel Bumper & Bullbar
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.12, 1.46), bodyMat);
    hood.position.set(0, 1.41, 1.38);
    hood.rotation.x = 0.04;
    hood.castShadow = true;
    g.add(hood);

    const grillePanel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.52, 0.08), darkTrimMat);
    grillePanel.position.set(0, 1.0, 2.16);
    g.add(grillePanel);

    for (let s = -4; s <= 4; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.11), metalMat);
      slat.position.set(s * 0.11, 1.0, 2.17);
      g.add(slat);
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.2, 0.24), darkTrimMat);
    frontBumper.position.set(0, 0.56, 2.22);
    frontBumper.castShadow = true;
    const bullBarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.36, 10), metalMat);
    bullBarTop.rotation.z = Math.PI / 2;
    bullBarTop.position.set(0, 1.06, 2.34);
    g.add(frontBumper, bullBarTop);

    [-0.64, 0.64].forEach((bx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.5, 10), metalMat);
      post.position.set(bx, 0.82, 2.34);
      g.add(post);
    });

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.18, 0.2), darkTrimMat);
    rearBumper.position.set(0, 0.56, -2.2);
    g.add(rearBumper);

    // Side Steps & Tactical Roof Rack
    [-1.12, 1.12].forEach((sx) => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 1.9), darkTrimMat);
      step.position.set(sx, 0.52, -0.1);
      g.add(step);
    });

    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 2.28), darkTrimMat);
    roofRack.position.set(0, 2.31, -0.58);
    g.add(roofRack);

    // Left & Right Side Wing Mirrors with AI Mirror Glass Image
    [-1, 1].forEach((side) => {
      const mirrorGrp = new THREE.Group();
      mirrorGrp.position.set(side * 1.08, 1.54, 0.62);

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.22, 8), darkTrimMat);
      stalk.rotation.z = Math.PI / 2;
      stalk.position.set(side * 0.08, 0, 0);
      mirrorGrp.add(stalk);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.11), darkTrimMat);
      housing.position.set(side * 0.21, 0.02, 0);
      housing.rotation.y = side * -0.22;
      housing.castShadow = true;
      mirrorGrp.add(housing);

      // Glossy AI-generated Mirror Reflection Glass facing rearward toward driver/camera + front showcase bevel
      const mirrorGlassBack = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.135), uazMirrorMat);
      mirrorGlassBack.position.set(side * 0.21, 0.02, -0.058);
      mirrorGlassBack.rotation.y = Math.PI + side * -0.22;
      const mirrorGlassFront = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.135), uazMirrorMat);
      mirrorGlassFront.position.set(side * 0.21, 0.02, 0.058);
      mirrorGlassFront.rotation.y = side * -0.22;
      mirrorGrp.add(mirrorGlassBack, mirrorGlassFront);

      g.add(mirrorGrp);
    });

    // Front AI-Textured Round Headlights + Chrome Bezels + Additive Light Bloom + Amber Turn Signals
    [-0.78, 0.78].forEach((hx) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.07, 18), darkTrimMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(hx, 1.04, 2.16);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.158, 24), uazHeadlightMat);
      lens.position.set(hx, 1.04, 2.2);

      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 20),
        new THREE.MeshBasicMaterial({
          color: 0xffe8a3,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(hx, 1.04, 2.22);

      const indicator = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.06, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      indicator.position.set(hx * 1.15, 0.8, 2.18);

      g.add(bezel, lens, halo, indicator);
    });

    // Bumper Auxiliary Off-Road Fog Lights (using AI headlight optics)
    [-0.42, 0.42].forEach((fx) => {
      const fogBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14), darkTrimMat);
      fogBezel.rotation.x = Math.PI / 2;
      fogBezel.position.set(fx, 0.72, 2.24);
      const fogLens = new THREE.Mesh(new THREE.CircleGeometry(0.084, 18), uazHeadlightMat);
      fogLens.position.set(fx, 0.72, 2.28);
      g.add(fogBezel, fogLens);
    });

    // Glowing Red Rear Taillights
    [-0.86, 0.86].forEach((tx) => {
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.05),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      tail.position.set(tx, 0.96, -2.17);
      g.add(tail);
    });
  } else {
    // Dacia Headlights
    [-0.72, 0.72].forEach((hx) => {
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(hx, 0.76, 2.29);
      g.add(lamp);
    });
  }

  // 4 Wheels
  const wheelR = isUaz ? 0.46 : 0.38;
  [
    [-1.02, wheelR, 1.38],
    [1.02, wheelR, 1.38],
    [-1.02, wheelR, -1.38],
    [1.02, wheelR, -1.38],
  ].forEach(([wx, wy, wz]) => {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.34, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.36, 10), metalMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, wy, wz);
    g.add(tire, rim);
  });

  if (isUaz) {
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.15, -2.25);
    g.add(spare);
  }

  return g;
}

// =========================================================================
// MILITARY C-130 CARGO PLANE
// =========================================================================
export function createPlaneModel(aircraftHullTex?: THREE.Texture): {
  group: THREE.Group;
  propellers: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x4f584d,
    map: aircraftHullTex || null,
    roughness: 0.48,
    metalness: 0.54,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.3, metalness: 0.86 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.92, clearcoat: 1.0 });
  const propBlurMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.38, metalness: 0.72 });

  const fuseProfile = [
    new THREE.Vector2(0.01, -21),
    new THREE.Vector2(1.4, -18),
    new THREE.Vector2(2.85, -12),
    new THREE.Vector2(3.35, -7),
    new THREE.Vector2(3.4, 8),
    new THREE.Vector2(3.1, 13),
    new THREE.Vector2(2.1, 16.8),
    new THREE.Vector2(0.95, 19.2),
    new THREE.Vector2(0.01, 20.1),
  ];
  const fuseGeo = new THREE.LatheGeometry(fuseProfile, 24);
  fuseGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, hullMat);
  fuselage.scale.set(0.96, 1.05, 1.0);
  group.add(fuselage);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 22), hullMat);
  spine.position.set(0, 3.25, -2.5);
  group.add(spine);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 2.8), glassMat);
  cockpit.position.set(0, 1.85, 15.2);
  cockpit.rotation.x = 0.28;
  group.add(cockpit);

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.62, 5.4), hullMat);
    wing.position.set(side * 12.2, 2.35, 1.8);
    wing.rotation.y = side * -0.09;
    wing.rotation.z = side * -0.025;
    group.add(wing);

    const tipPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 3.6, 6, 10), darkMetal);
    tipPod.rotation.x = Math.PI / 2;
    tipPod.position.set(side * 23.4, 1.8, 0.8);
    group.add(tipPod);
  });

  const tailFinShape = new THREE.Shape();
  tailFinShape.moveTo(0, 0);
  tailFinShape.lineTo(6.8, 0);
  tailFinShape.lineTo(2.4, 8.8);
  tailFinShape.lineTo(-1.2, 8.8);
  tailFinShape.closePath();
  const tailFinGeo = new THREE.ExtrudeGeometry(tailFinShape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 });
  tailFinGeo.rotateY(Math.PI / 2);
  const tailFin = new THREE.Mesh(tailFinGeo, hullMat);
  tailFin.position.set(-0.27, 2.6, -12.5);
  group.add(tailFin);

  const tailPlane = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.45, 3.3), hullMat);
  tailPlane.position.set(0, 2.15, -16.8);
  group.add(tailPlane);

  const propellers: THREE.Object3D[] = [];
  [-14.2, -7.2, 7.2, 14.2].forEach((px) => {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.72, 5.2, 12), darkMetal);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(px, 1.75, 4.2);
    group.add(nacelle);
    const prop = new THREE.Group();
    prop.position.set(px, 1.75, 7.0);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.3, 0.07), propBlurMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 0.07), propBlurMat);
    prop.add(b1, b2);
    group.add(prop);
    propellers.push(prop);
  });

  return { group, propellers };
}

export function createLootMesh(item: LootItem, textures?: WorldTextures): THREE.Group {
  const g = new THREE.Group();

  let ringColor = 0xd97706;
  if (item.category === 'medkit' || item.category === 'firstaid' || item.category === 'bandage' || item.category === 'syringe' || item.category === 'energy') {
    ringColor = item.category === 'syringe' ? 0xf97316 : item.category === 'energy' ? 0x38bdf8 : 0xef4444;
  } else if (item.category === 'vest' || item.category === 'helmet' || item.category === 'backpack') {
    ringColor = item.level === 3 ? 0xfbbf24 : item.level === 2 ? 0x38bdf8 : 0x94a3b8;
  } else if (item.category === 'ammo') {
    ringColor = 0x22c55e;
  } else if (item.category === 'scope') {
    ringColor = 0xa855f7;
  } else if (item.category === 'grip') {
    ringColor = 0x14b8a6;
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.41, 18),
    new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const visual = new THREE.Group();
  visual.position.y = 0.24;

  if (item.category === 'weapon' && item.weaponId) {
    const w = createWeaponModel(item.weaponId, 1, textures);
    w.scale.setScalar(1.38);
    w.rotation.z = Math.PI / 2;
    visual.add(w);
  } else if (item.category === 'medkit') {
    // Hard-shell Red & White Med Kit box with bold Red Cross
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.24, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.28 })
    );
    const whiteBadge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    whiteBadge.position.y = 0.125;
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.045), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    cross1.position.y = 0.132;
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.14), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    cross2.position.y = 0.132;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }));
    handle.position.set(0, 0.14, 0.15);
    visual.add(box, whiteBadge, cross1, cross2, handle);
  } else if (item.category === 'firstaid') {
    // Orange & Dark Grey soft pouch First Aid Kit with White Cross
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.2, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65, metalness: 0.08 })
    );
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.21, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
    );
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.045), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    cross1.position.y = 0.11;
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.14), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    cross2.position.y = 0.11;
    visual.add(box, strap, cross1, cross2);
  } else if (item.category === 'syringe') {
    // Adrenaline Syringe Injection: glowing red serum inside silver/glass barrel
    const glassBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.28, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55, roughness: 0.12, metalness: 0.3 })
    );
    glassBarrel.rotation.z = Math.PI / 2;
    const serum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.19, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.65, roughness: 0.2 })
    );
    serum.rotation.z = Math.PI / 2;
    serum.position.x = -0.02;
    const plunger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.2 })
    );
    plunger.rotation.z = Math.PI / 2;
    plunger.position.x = -0.2;
    const needle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.95, roughness: 0.15 })
    );
    needle.rotation.z = Math.PI / 2;
    needle.position.x = 0.2;
    visual.add(glassBarrel, serum, plunger, needle);
  } else if (item.category === 'bandage') {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 })
    );
    roll.rotation.z = Math.PI / 2;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.075, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
    );
    band.rotation.z = Math.PI / 2;
    visual.add(roll, band);
  } else if (item.category === 'energy') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.32, 12),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.72, roughness: 0.24 })
    );
    visual.add(can);
  } else if (item.category === 'ammo') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.7 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.33, 0.05, 0.23),
      new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.65, roughness: 0.32 })
    );
    visual.add(box, stripe);
  } else if (item.category === 'vest') {
    const vestColor = item.level === 3 ? 0x16181d : item.level === 2 ? 0x262c34 : 0x3b3833;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.44, 0.22),
      new THREE.MeshStandardMaterial({ color: vestColor, metalness: 0.45, roughness: 0.54 })
    );
    visual.add(plate);
  } else if (item.category === 'helmet') {
    const hColor = item.level === 3 ? 0x141619 : item.level === 2 ? 0x262d34 : 0x353d24;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: hColor, metalness: 0.55, roughness: 0.42 })
    );
    visual.add(dome);
  } else if (item.category === 'backpack') {
    const bColor = item.level === 3 ? 0x18181b : item.level === 2 ? 0x2d3826 : 0x453b31;
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.42, 0.24),
      new THREE.MeshStandardMaterial({ color: bColor, roughness: 0.88 })
    );
    visual.add(pack);
  } else if (item.category === 'scope') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.07, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0x111317, metalness: 0.85, roughness: 0.24 })
    );
    tube.rotation.z = Math.PI / 2;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.9, roughness: 0.1 })
    );
    lens.rotation.z = Math.PI / 2;
    lens.position.x = 0.18;
    visual.add(tube, lens);
  } else if (item.category === 'grip') {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.07, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.65, roughness: 0.35 })
    );
    rail.position.y = 0.12;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.055, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.48, metalness: 0.25 })
    );
    handle.position.y = -0.03;
    visual.add(rail, handle);
  }

  g.add(visual);
  g.userData.visual = visual;
  return g;
}
