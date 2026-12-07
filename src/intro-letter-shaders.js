// Local materials for the letter. Texture samples are decoded by Three's sRGB
// texture format; lighting, ink compositing and pin highlights stay in linear light.
const finishColor = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const grain = `
  float hash21(vec2 p) {
    vec3 h = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float noise21(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x),
               mix(hash21(i+vec2(0,1)), hash21(i+1.), f.x), f.y);
  }
`;

// Shared by the sheet and its shed fibres so grains start at the retreating edge.
const folds = `
  vec3 folded(vec3 p, vec2 st, float curl, float t) {
    p.z += curl * (.08 * sin(st.x*5.+st.y*2.) + .10 * sin(st.y*3.14159));
    vec2 axisNormal = normalize(vec2(.92, .38));
    float across = dot(p.xy, axisNormal);
    float crease = across < 0. ? -.64 : .66;
    float reach = abs(across - crease);
    float outside = across < 0. ? crease - across : across - crease;
    float angle = smoothstep(0., .15, outside) * smoothstep(0., .88, t) * (across < 0. ? 1.99 : 2.35);
    p.xy += axisNormal * sign(across) * reach * (cos(angle)-1.);
    p.z += reach * sin(angle);
    return p;
  }
  float shedding(vec2 st) {
    vec2 corner = min(st, 1.-st) * vec2(1.35, 1.);
    return .025 + .74 * length(corner)/.84 + .062 * noise21(st*39.) + .018 * noise21(st*163.);
  }
`;

const surfaceVertex = `
  varying vec2 vUv;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const lighting = `
  vec3 faceNormal(vec3 view) {
    vec3 n = normalize(cross(dFdx(-view), dFdy(-view)));
    return faceforward(n, -normalize(view), n);
  }
  float diffusePaper(vec3 n) {
    return .49 + .24 * max(dot(n, normalize(vec3(-.46, .68, .77))), 0.);
  }
`;

export function createEnvelopeMaterial(THREE, texture) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, forceSinglePass: true,
    uniforms: { uMap: { value: texture }, uAlpha: { value: 1 } },
    vertexShader: surfaceVertex,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vView;
      ${lighting}
      void main() {
        vec4 texel = texture2D(uMap, vUv);
        float alpha = texel.a * uAlpha;
        if (alpha < .004) discard;
        vec3 n = faceNormal(vView);
        float grazing = pow(1.-abs(dot(n,normalize(vView))), 3.);
        vec3 color = texel.rgb * diffusePaper(n) + vec3(.09,.061,.026) * grazing;
        gl_FragColor = vec4(color,alpha);
        ${finishColor}
      }
    `,
  });
}

export function createPageMaterial(THREE, paper, writing) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, forceSinglePass: true, toneMapped: false,
    uniforms: {
      uMap: { value: paper }, uInk: { value: writing }, uAlpha: { value: 1 },
      uCurl: { value: 0 }, uExit: { value: 0 }, uNib: { value: new THREE.Vector3() },
    },
    vertexShader: `
      uniform float uCurl, uExit;
      varying vec2 vUv;
      varying vec3 vView;
      ${grain}
      ${folds}
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(folded(position, uv, uCurl, uExit), 1.);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap, uInk;
      uniform float uExit, uAlpha;
      uniform vec3 uNib;
      varying vec2 vUv;
      varying vec3 vView;
      ${lighting}
      ${grain}
      ${folds}
      void main() {
        vec4 stock = texture2D(uMap, vUv);
        float coverage = texture2D(uInk, vUv).r;
        // Keep fine pen strokes legible when the projected sheet is small.
        float compact = smoothstep(1. / 520., 1. / 300., fwidth(vUv.x));
        coverage += compact * coverage * (1. - coverage) * (1.5 - .5 * coverage);
        vec3 n = faceNormal(vView);
        // A broad moonlit fill with a small directional component even on the folded sheet.
        float reflectedLight = .342 + .026 * clamp(dot(n, normalize(vec3(-.27, .42, 1.))), 0., 1.);
        // Linear radiance calibrated to sRGB #2A1B24 through r180 ACES at .94 exposure.
        const vec3 ink = vec3(.045969, .027177, .037692);
        vec3 color = mix(stock.rgb * reflectedLight, ink, coverage);
        // Opposite shoulders of the ink catch and lose light within the antialiased edge.
        float slope = clamp(dot(vec2(dFdx(coverage), dFdy(coverage)), vec2(.60, -.80)), -1., 1.);
        color *= 1. + .28 * coverage * (1. - coverage) * slope;
        float alpha = uAlpha * stock.a;
        if (uExit > 0.) {
          float edge = uExit - shedding(vUv);
          alpha *= 1. - smoothstep(-.012, .115, edge);
          float gilt = (1. - smoothstep(.004, .032, abs(edge))) * smoothstep(0., .12, uExit);
          color = mix(color, vec3(.47, .32, .15), .42 * gilt);
        }
        if (uNib.z > 0.) {
          vec2 delta = (vUv - uNib.xy) * vec2(5.4, 4.);
          float feather = clamp(.5 * max(length(dFdx(delta)), length(dFdy(delta))), .001, .008);
          float tip = 1. - smoothstep(.011 - feather, .011 + feather, length(delta));
          color = mix(color, vec3(.46, .32, .17), .82 * clamp(uNib.z, 0., 1.) * tip);
        }
        if (alpha < .004) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

const waxBreak = `
  float waxRelease(vec2 st) {
    return .10 + .50*(1.-smoothstep(0.,.52,length(st-.5)))
        + .21*noise21(st*7.) + .10*noise21(st*39.);
  }
`;

export function createWaxMaterial(THREE, art) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: {
      uMap: { value: art.wax }, uBump: { value: art.waxBump },
      uBreak: { value: 0 }, uAlpha: { value: 1 },
    },
    vertexShader: `
      uniform sampler2D uBump;
      varying vec2 vUv;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += .035 * texture2D(uBump, uv).r;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vView = -mv.xyz;
        gl_Position = projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap, uBump;
      uniform float uBreak, uAlpha;
      varying vec2 vUv;
      varying vec3 vView;
      ${grain}
      ${waxBreak}
      ${lighting}
      void main() {
        float edge = uBreak - waxRelease(vUv);
        vec4 wax = texture2D(uMap,vUv);
        float alpha = uAlpha * wax.a * (1.-smoothstep(-.04,.08,edge));
        if (alpha < .004) discard;
        vec3 n = faceNormal(vView);
        float stepUv = .0025;
        vec2 grad = vec2(texture2D(uBump,vUv+vec2(stepUv,0.)).r-texture2D(uBump,vUv-vec2(stepUv,0.)).r,
                         texture2D(uBump,vUv+vec2(0.,stepUv)).r-texture2D(uBump,vUv-vec2(0.,stepUv)).r);
        vec3 tangent = normalize(dFdx(-vView)*dFdy(vUv.y)-dFdy(-vView)*dFdx(vUv.y));
        n = normalize(n-1.3*(grad.x*tangent+grad.y*cross(n,tangent)));
        vec3 key = normalize(vec3(-.53,.62,.72));
        float ndl = max(dot(n,key),0.);
        float spec = max(dot(n,normalize(key+normalize(vView))),0.);
        vec3 color = wax.rgb * (.62+.65*ndl);
        color += vec3(.39,.24,.17) * (pow(spec,38.) + .12*pow(spec,8.));
        color += vec3(.94,.55,.16) * (1.-smoothstep(.015,.105,abs(edge))) * smoothstep(0.,.14,uBreak);
        gl_FragColor = vec4(color, alpha);
        ${finishColor}
      }
    `,
  });
}

// Small camera-facing flakes have physical dimensions and consistent coverage
// across portrait/landscape stages and device pixel ratios.
export function createDust(THREE, isPage) {
  const count = isPage ? 400 : 168;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0], 3));
  geometry.setIndex([0,1,2, 0,2,3]);
  const data = new Float32Array(count * 4);
  let seed = isPage ? 1777 : 377;
  function random() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < count; i++) {
    let u = random(), v = random();
    if (!isPage) {
      const angle = u * 2*Math.PI, radius = .49*Math.sqrt(v);
      u = .5 + radius*Math.cos(angle);
      v = .5 + radius*Math.sin(angle);
    }
    data.set([u,v,random(),random()], i*4);
  }
  geometry.setAttribute('aGrain',new THREE.InstancedBufferAttribute(data,4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: !isPage,
    blending: isPage ? THREE.NormalBlending : THREE.AdditiveBlending,
    defines: isPage ? { PAGE_DUST: 1 } : {},
    uniforms: { uTime: { value: 0 }, uCurl: { value: 0 }, uAlpha: { value: 1 } },
    vertexShader: `
      attribute vec4 aGrain;
      uniform float uTime, uCurl, uAlpha;
      varying vec2 vQuad;
      varying float vLight, vWarmth;
      ${grain}
      ${folds}
      ${waxBreak}
      void main() {
        vec2 st = aGrain.xy;
        float r = aGrain.z, s = aGrain.w;
        #ifdef PAGE_DUST
          float launch = shedding(st);
          vec3 origin = folded(vec3((st-.5)*vec2(5.4,4.),0.),st,uCurl,launch);
          vec3 drift = vec3((st.x-.5)*1.8 + (s-.5)*.9, .38+r*.93, .14+s*.86);
          float lifetime = .23+.17*r;
          float size = .012+.031*r*r;
        #else
          float launch = waxRelease(st)*.43;
          vec3 origin = vec3((st-.5)*.86,.085);
          vec3 drift = vec3((st.x-.5)*1.7+(s-.5)*.67, .42+r*.66, .16+s*.48);
          float lifetime = .49+.22*r;
          float size = .010+.024*r*r;
        #endif
        float life = (uTime-launch)/lifetime;
        float t = clamp(life,0.,1.);
        vec3 p = origin + drift * t;
        p.x += .13*sin(t*3.4+s*6.283)*t;
        p.y -= .38*t*t;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vQuad = position.xy*2.;
        mv.xy += position.xy*size*length(modelViewMatrix[0].xyz);
        vLight = uAlpha*smoothstep(0.,.10,life)*(1.-smoothstep(.35,1.,life))*(.54+.46*r);
        vWarmth = s;
        gl_Position = projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying vec2 vQuad;
      varying float vLight, vWarmth;
      void main() {
        float rr = dot(vQuad,vQuad);
        float a = vLight * (1.-smoothstep(.05,1.,rr));
        if(a < .006) discard;
        #ifdef PAGE_DUST
          // Reflected gilt stays below the high pass, including overlapping flecks.
          vec3 gold = mix(vec3(.37,.24,.11), vec3(.52,.40,.24), vWarmth);
          gl_FragColor = vec4(gold,a);
        #else
          vec3 gold = mix(vec3(.83,.43,.13),vec3(1.16,.89,.52),vWarmth);
          gl_FragColor = vec4(gold,a);
          ${finishColor}
        #endif
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry,material);
  mesh.frustumCulled = false;
  return mesh;
}
