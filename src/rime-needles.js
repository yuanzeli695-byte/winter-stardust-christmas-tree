import { randomGenerator } from './choreography.js';

// Each tile contains one short lateral shoot with individual needles and its own
// windward rime. Thousands of shoots are attached to different real 3D whorls.
function needleAtlas(THREE) {
  const tile=72, height=58, variants=8, width=tile*variants;
  const data=new Uint8Array(width*height*2);
  const rng=randomGenerator(0x225a13);
  function filament(tileIndex,x0,y0,x1,y1,radius,snow) {
    const dx=x1-x0,dy=y1-y0,len2=Math.max(0.001,dx*dx+dy*dy);
    const l=Math.max(0,Math.floor(Math.min(x0,x1)-radius-1));
    const r=Math.min(tile-1,Math.ceil(Math.max(x0,x1)+radius+1));
    const b=Math.max(0,Math.floor(Math.min(y0,y1)-radius-1));
    const f=Math.min(height-1,Math.ceil(Math.max(y0,y1)+radius+1));
    for(let y=b;y<=f;y++)for(let x=l;x<=r;x++) {
      const px=x+0.5-x0,py=y+0.5-y0;
      const t=Math.max(0,Math.min(1,(px*dx+py*dy)/len2));
      const distance=Math.hypot(px-dx*t,py-dy*t);
      const cover=Math.max(0,Math.min(1,0.65+radius*(1-0.36*t)-distance));
      const k=2*(y*width+tileIndex*tile+x);
      data[k]=Math.max(data[k],Math.round(255*cover));
      data[k+1]=Math.max(data[k+1],Math.round(255*cover*snow));
    }
  }
  for(let style=0;style<variants;style++) {
    const bend=(rng()-0.5)*0.14, end=0.94;
    const axis=t=>(0.49+bend*Math.sin(Math.PI*t)+0.027*Math.sin(t*5.3+style))*height;
    for(let n=0;n<10;n++) {
      const t=n/10,v=(n+1)/10;
      filament(style,(0.04+(end-0.04)*t)*tile,axis(t),(0.04+(end-0.04)*v)*tile,axis(v),1.43-0.82*t,0.28+0.31*t);
    }
    for(let hand=-1;hand<=1;hand+=2) for(let n=0;n<33;n++) {
      const t=(n+0.75*rng())/34;
      const x=(0.048+0.83*t)*tile,y=axis(t);
      const spread=(0.11+0.30*Math.sin(Math.PI*(0.11+0.88*t))**0.8)*(0.67+0.33*rng())*height;
      const forward=(0.043+0.126*(1-t)+0.065*rng())*tile;
      const endY=y+hand*spread, endX=x+forward;
      const silver=0.27+0.63*rng()+0.10*Number(hand===1);
      const r=0.62+0.43*rng();
      filament(style,x,y,x+forward*0.40,y+hand*spread*0.61,r,0.44*silver);
      filament(style,x+forward*0.40,y+hand*spread*0.61,endX,endY,r*0.93,silver);
      if(n%3===0) filament(style,endX-0.8,endY-hand*0.8,endX+0.58,endY+hand*1.0,r*1.05,Math.min(1,0.34+silver));
    }
  }
  const map=new THREE.DataTexture(data,width,height,THREE.RGFormat);
  map.name='Individual fir needles and windward hoarfrost';
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

const needleFragment=/* glsl */`
  uniform sampler2D uNeedleFrost;
  uniform vec3 uFogColor,uAuroraBase,uAuroraMid;
  uniform float uAurora,uFestival;
  varying vec2 vNeedles;
  varying vec3 vCoat;
  void main() {
    vec2 needle=texture2D(uNeedleFrost,vNeedles).rg;
    float alpha=needle.r*vCoat.y;
    if(alpha<0.015) discard;
    float ice=clamp(needle.g/max(0.045,needle.r),0.0,1.0)*vCoat.z;
    vec3 polar=mix(mix(uAuroraBase,uAuroraMid,0.46),vec3(1.0,0.34,0.39),uFestival);
    vec3 green=vec3(0.0046,0.0105,0.0168)+vec3(0.005,0.008,0.013)*vCoat.z;
    vec3 silver=vec3(0.160,0.217,0.268)+0.024*uAurora*polar;
    vec3 colour=mix(green,silver,ice*ice*(0.78+0.22*ice));
    colour=mix(uFogColor+vec3(0.0032,0.0065,0.0108),colour,vCoat.x);
    gl_FragColor=vec4(colour,alpha*0.94);
  }
`;

export function createFirSprays(THREE,uniforms,focusGLSL) {
  const pos=[], axis=[], twigs=[], uv=[], soil=[], indices=[];
  let count=0;
  function add(from,to,halfWidth,ice,style,groundX,groundY) {
    const first=pos.length/3, dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
    for(let end=0;end<2;end++) for(const side of [-1,1]) {
      pos.push(...(end?to:from)); axis.push(dx,dy,dz); twigs.push(side*halfWidth,ice);
      soil.push(groundX,groundY); uv.push((style+end)/8,side*0.5+0.5);
    }
    indices.push(first,first+1,first+2,first+2,first+1,first+3);count++;
  }
  function finish() {
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geom.setAttribute('aAxis',new THREE.Float32BufferAttribute(axis,3));
    geom.setAttribute('aTwig',new THREE.Float32BufferAttribute(twigs,2));
    geom.setAttribute('aGround',new THREE.Float32BufferAttribute(soil,2));
    geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geom.setIndex(indices);
    const shader=new THREE.ShaderMaterial({uniforms:{...uniforms,uNeedleFrost:{value:needleAtlas(THREE)}},
      vertexShader:/* glsl */`
        uniform vec3 uSceneWeights,uMoonDirection;
        uniform float uFogDensity;
        attribute vec3 aAxis;
        attribute vec2 aTwig,aGround;
        varying vec2 vNeedles;
        varying vec3 vCoat;
        ${focusGLSL}
        void main() {
          vec3 p=position;
          p.y+=dot(aGround,uSceneWeights.xy);
          vec4 eye=modelViewMatrix*vec4(p,1.0);
          vec3 t=mat3(modelViewMatrix)*aAxis;
          vec2 along=t.xy*(-eye.z)+eye.xy*t.z;
          vec2 side=vec2(-along.y,along.x)*inversesqrt(max(dot(along,along),0.00001));
          eye.xy+=side*aTwig.x;
          vec4 clip=projectionMatrix*eye;
          float moon=dot(normalize(vec3(-aAxis.x,0.85,-aAxis.z)),uMoonDirection);
          vCoat=vec3(exp(-uFogDensity*max(0.0,-eye.z)*0.84),clearings(topScreen(clip))*uSceneWeights.z,aTwig.y*(0.79+0.21*smoothstep(-0.6,0.8,moon)));
          vNeedles=uv;gl_Position=clip;
        }
      `,fragmentShader:needleFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false});
    const foliage=new THREE.Mesh(geom,shader);
    foliage.name='Short hoarfrost-covered needles on pendant fir sprays';foliage.renderOrder=-3;
    foliage.userData.sprays=count;
    return foliage;
  }
  return {add,finish};
}
