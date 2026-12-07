import { createLetterArt } from './intro-letter-art.js';
import { createLetterWriting } from './intro-letter-writing.js';
import { LETTER, cinematic, progress, reached } from './intro-timing.js';
import { createDust, createEnvelopeMaterial, createPageMaterial, createWaxMaterial } from './intro-letter-shaders.js';

const PAGE_W = 5.4, PAGE_H = 4;
const POCKET_W = 5.68, POCKET_H = 3.5;
const [WRITE_START, READ_START] = LETTER.write;
const ACT_END = LETTER.end, EXIT_END = LETTER.shed;
const HOLD_SECONDS = ACT_END - READ_START;

function ease(start, end, time) {
  const t = Math.min(1, Math.max(0, (time-start)/(end-start)));
  return t*t*t*(t*(t*6-15)+10);
}

function geometryFrom(THREE, positions, uvs, faces) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(faces);
  return geometry;
}

// Full-width hinge along local X; the lower point overlaps the pocket lip.
function makeFlap(THREE) {
  const w = POCKET_W/2;
  return geometryFrom(THREE, [-w,0,0, 0,-2.04,.025, w,0,0], [0,1, .5,0, 1,1], [0,1,2]);
}

function makePocket(THREE) {
  const w = POCKET_W/2, h = POCKET_H/2;
  return geometryFrom(THREE,
    [-w,-h,0, w,-h,0, w,h,0, 0,.245,.016, -w,h,0],
    [0,0, 1,0, 1,1, .5,.57, 0,1], [0,1,3, 1,2,3, 0,3,4]);
}

function makeSheet(THREE) {
  const geometry = new THREE.PlaneGeometry(PAGE_W,PAGE_H,112,84);
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    // Feather the cut into the two outermost mesh rows. Preserve the UVs so
    // the gilt follows the irregular edge without stretching the lettering.
    const wave = n => .005*Math.sin(n*39.7)+.0037*Math.sin(n*118.+.8)+.0022*Math.cos(n*211.);
    const side = Math.pow(Math.abs(2*u-1),90), end = Math.pow(Math.abs(2*v-1),72);
    position.setXY(i,position.getX(i)+side*wave(v+u*.31),position.getY(i)+end*wave(u+v*.72));
  }
  return geometry;
}

// A thumb-pressed pool, raised die rim and recessed field. The art's relief
// map displaces this mesh again for the small pressed botanical details.
function makeWax(THREE) {
  const rings = 38, sectors = 120;
  const positions = [0,0,.052], uvs = [.5,.5], faces = [];
  for (let j=1; j<=rings; j++) {
    const r = j/rings;
    for (let k=0; k<sectors; k++) {
      const a = 2*Math.PI*k/sectors, x = Math.cos(a), y = Math.sin(a);
      const lip = .048*Math.exp(-Math.pow((r-.825)/.105,2));
      const wobble = .043*Math.sin(3*a+.5) + .034*Math.sin(5*a-1.1) + .021*Math.cos(9*a);
      const radius = .43*r*(1+r*r*wobble);
      positions.push(radius*x, radius*y*(.95+.012*Math.sin(a)),
        .052 + lip - .063*ease(.90,1,r) + .014*r*r*wobble*Math.sin(2*a));
      uvs.push(.5+.5*r*x,.5+.5*r*y);
      const current = 1+(j-1)*sectors+k, next = 1+(j-1)*sectors+(k+1)%sectors;
      if (j === 1) faces.push(0,current,next);
      else faces.push(current-sectors,current,next, current-sectors,next,next-sectors);
    }
  }
  return geometryFrom(THREE,positions,uvs,faces);
}

/** The settled letter is centered at stage (0, 0, 0), half extents (2.7, 2).
 *  update accepts act 4/5 and elapsed times in seconds. inspect.flapAngle is
 *  the positive opening angle in radians. holdSeconds is elapsed reading time.
 */
export function createIntroLetter({ THREE, stage, lines }) {
  const art = createLetterArt(THREE);
  const writing = createLetterWriting(THREE,lines);
  const root = new THREE.Group(), envelope = new THREE.Group(), hinge = new THREE.Group();
  const seal = new THREE.Group(), sheet = new THREE.Group();
  root.name = 'Intro letter';
  envelope.name = 'Envelope pocket';
  hinge.name = 'Flap fold';
  seal.name = 'Released wax impression';
  sheet.name = 'Ivory letter';
  root.add(envelope,sheet);
  envelope.add(hinge,seal);
  root.visible = false;

  const owned = [];
  function attach(parent, object, name, order) {
    object.name = name;
    object.renderOrder = order;
    parent.add(object);
    owned.push(object);
    return object;
  }
  function surface(parent, geometry, material, name, order) {
    return attach(parent,new THREE.Mesh(geometry,material),name,order);
  }
  const back = surface(envelope,new THREE.PlaneGeometry(POCKET_W,POCKET_H),createEnvelopeMaterial(THREE,art.back),'Lined back',1);
  back.position.z = -.095;
  const pocket = surface(envelope,makePocket(THREE),createEnvelopeMaterial(THREE,art.front),'Engraved pocket',4);
  pocket.position.z = .074;
  hinge.position.set(0,POCKET_H/2,.106);
  const flap = surface(hinge,makeFlap(THREE),createEnvelopeMaterial(THREE,art.flap),'Triangular flap',5);
  const page = surface(sheet,makeSheet(THREE),createPageMaterial(THREE,art.page,writing.texture),'Deckled letter',3);
  const wax = surface(seal,makeWax(THREE),createWaxMaterial(THREE,art),'Oxblood seal',6);
  const gold = attach(seal,createDust(THREE,false),'Wax grains',7);
  const fibres = attach(sheet,createDust(THREE,true),'Loose gilt and fibres',8);
  const envelopeMaterials = [pocket.material,back.material,flap.material];
  const pu = page.material.uniforms, wu = wax.material.uniforms;
  let disposed = false, lastAct = 0, displayedAge = ACT_END, exitFrom = ACT_END, departureAge = 0;
  const state = { visible: false, wax: 0, flapAngle: 0, page: 0, writing: 0, hold: false, holdSeconds: 0 };
  stage.add(root);

  function pose(time, exitTime, clock, departing) {
    const approach = THREE.MathUtils.lerp(ease(...LETTER.glide, time), cinematic(progress(...LETTER.glide, time)), .65);
    const reveal = ease(0, .36, time);
    const lift = ease(LETTER.unfold[0], 2.78, time), settle = cinematic(progress(2.68, LETTER.unfold[1], time));
    const slip = ease(2.27, 3.16, time), retreat = ease(2.65, LETTER.unfold[1], time);
    const release = cinematic(progress(LETTER.wax[0], 1.43, time));
    const dissolve = progress(.78, LETTER.wax[1], time);
    const opening = THREE.MathUtils.lerp(ease(...LETTER.flap, time), cinematic(progress(...LETTER.flap, time)), .44);
    const exit = progress(0, EXIT_END, exitTime);
    const envelopeAlpha = reveal * (1-ease(2.73, LETTER.unfold[1], time)) * (1-ease(.01,.60,exitTime));

    // Wax release overlaps the last part of the glide. The sheet starts rising behind the open flap.
    root.position.set(0,-.14*(1-approach),-3.35*(1-approach));
    root.rotation.set(.105*(1-approach),-.18*(1-approach),-.025*(1-approach));
    root.visible = reveal > 0 && (!departing || exitTime < EXIT_END);
    envelope.visible = envelopeAlpha > .001;
    envelope.position.set(.23*retreat,-4.38*slip,-1.25*retreat);
    envelope.rotation.set(-.235*retreat,-.094*retreat,-.071*retreat);
    for (const material of envelopeMaterials) material.uniforms.uAlpha.value = envelopeAlpha;
    hinge.rotation.x = -3.44*opening;
    // Once the opened flap lies behind the page, draw it with the lining.
    flap.renderOrder = opening > .92 ? 2 : 5;

    seal.position.set(.032*release,-.225+.117*release,.148+.31*release);
    seal.rotation.set(-.24*release,.25*release,-.074+.12*release);
    wu.uBreak.value = dissolve;
    wu.uAlpha.value = envelopeAlpha;
    wax.visible = dissolve < 1;
    gold.material.uniforms.uTime.value = (time - .78) * .43 / (LETTER.wax[1] - .78);
    gold.material.uniforms.uAlpha.value = envelopeAlpha;
    gold.visible = time > .78 && time < 2.52;

    const size = .79+.21*ease(2.42, LETTER.unfold[1], time);
    sheet.scale.setScalar(size);
    sheet.position.set(-.035*lift*(1-settle),-.035*(1-lift)+.95*lift*(1-settle),0);
    sheet.rotation.set(-.029*lift*(1-settle),.036*lift*(1-settle),.017*lift*(1-settle));
    const curl = lift*(1-settle);
    pu.uCurl.value = curl;
    pu.uAlpha.value = reveal;
    pu.uExit.value = exit;
    const written = progress(WRITE_START, READ_START, time);
    const nib = writing.update(written);
    pu.uNib.value.set(nib.u,nib.v,nib.active ? (1-ease(0,.28,exitTime))*(.84+.16*Math.sin(16*clock)) : 0);
    fibres.material.uniforms.uTime.value = exit;
    fibres.material.uniforms.uCurl.value = curl;
    fibres.material.uniforms.uAlpha.value = reveal * ease(LETTER.flap[0], 2.68, time) * (1-ease(.52,EXIT_END,exitTime));
    fibres.visible = departing && exitTime > 0 && exitTime < EXIT_END;

    state.visible = root.visible;
    state.wax = (1-dissolve)*envelopeAlpha;
    state.flapAngle = -hinge.rotation.x;
    state.page = ease(...LETTER.unfold, time) * (1-exit);
    state.writing = written;
    state.hold = !departing && reached(time, READ_START);
    state.holdSeconds = HOLD_SECONDS * progress(READ_START, ACT_END, time);
  }

  function update(act, age, clock) {
    if (disposed) return;
    const time = Number.isFinite(age) ? Math.max(0,age) : 0;
    const tick = Number.isFinite(clock) ? clock : time;
    if (act === 4 || act === 'act4' || act === 'letter') {
      displayedAge = Math.min(ACT_END,time);
      pose(displayedAge,0,tick,false);
      lastAct = 4;
    } else if (act === 5 || act === 'act5' || act === 'singularity') {
      // Skipping out of an unopened or half-written letter keeps the actual
      // displayed pose. A direct seek to act 5 uses the natural resting pose.
      if (lastAct !== 5) exitFrom = lastAct === 4 ? displayedAge : ACT_END;
      departureAge = time;
      pose(exitFrom, time, tick, true);
      lastAct = 5;
    } else {
      root.visible = state.visible = state.hold = false;
      state.wax = state.flapAngle = state.page = state.writing = state.holdSeconds = 0;
      lastAct = 0;
    }
  }

  // Snapshot in stage coordinates. Sample through the aperture only when a
  // caller requests an early transition with part of the sheet still occluded.
  function handoff() {
    root.updateMatrix();
    sheet.updateMatrix();
    const letterMatrix = new THREE.Matrix4().multiplyMatrices(root.matrix,sheet.matrix);
    const curl = pu.uCurl.value;
    let launchWeight = root.visible ? pu.uAlpha.value * (1-pu.uExit.value) : 0;
    if (launchWeight > 0 && envelope.visible) {
      stage.updateWorldMatrix(true,false);
      root.updateWorldMatrix(false,true);
      const origin = new THREE.Vector3(0,0,12).applyMatrix4(stage.matrixWorld);
      const spot = new THREE.Vector3(), ray = new THREE.Raycaster();
      const shells = [pocket,flap];
      let blocked = 0;
      for (let j=0; j<7; j++) for (let i=0; i<9; i++) {
        const u = (i + .5) / 9, v = (j + .5) / 7;
        const z = curl * (.08 * Math.sin(5 * u + 2 * v) + .10 * Math.sin(Math.PI * v));
        spot.set((u - .5) * PAGE_W, (v - .5) * PAGE_H, z).applyMatrix4(sheet.matrixWorld);
        ray.far = origin.distanceTo(spot);
        ray.set(origin,spot.sub(origin).normalize());
        if (ray.intersectObjects(shells,false).length) blocked++;
      }
      launchWeight *= 1-pocket.material.uniforms.uAlpha.value*blocked/63;
    }
    return { letterMatrix, width: PAGE_W, height: PAGE_H, launchWeight, curl };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    lastAct = 0;
    root.visible = state.visible = state.hold = false;
    state.wax = state.flapAngle = state.page = state.writing = state.holdSeconds = 0;
    root.removeFromParent();
    for (const mesh of owned) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    envelope.clear();
    root.clear();
    owned.length = 0;
    writing.dispose();
    art.dispose();
  }

  function inspect() {
    const age = lastAct === 5 ? exitFrom : lastAct === 4 ? displayedAge : 0;
    const stages = {};
    for (const prop of ['glide', 'wax', 'flap', 'unfold', 'write']) {
      stages[prop] = lastAct ? progress(...LETTER[prop], age) : 0;
    }
    const stage = lastAct === 5 ? 'departing' : !lastAct ? 'hidden'
      : reached(age, READ_START) ? 'read' : reached(age, WRITE_START) ? 'write'
        : reached(age, LETTER.unfold[0]) ? 'unfold' : reached(age, LETTER.flap[0]) ? 'flap'
          : reached(age, LETTER.wax[0]) ? 'wax' : 'glide';
    return { ...state, age, stage, stages, departureAge: lastAct === 5 ? departureAge : null, timings: LETTER };
  }

  return { update, dispose, handoff, inspect };
}
