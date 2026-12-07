import { Color, FogExp2, MathUtils, Vector3 } from 'three';

export const ENVIRONMENTS = [
  { id: 'alpineValley', label: '极夜雪谷', fog: '#172133', density: 0.0145, accent: '#a5bada' },
  { id: 'frozenLake', label: '冰镜星海', fog: '#182b40', density: 0.0092, accent: '#a5d6e8' },
  { id: 'frostedWoods', label: '雾凇冬林', fog: '#18282e', density: 0.0195, accent: '#b9ccc0' },
];

const DURATION = 1400;
const destinations = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const skyColors = ENVIRONMENTS.map(entry => new Color(entry.fog));

export function createEnvironments() {
  const weights = destinations[0].clone();
  const from = weights.clone();
  const fog = new FogExp2(ENVIRONMENTS[0].fog, ENVIRONMENTS[0].density);
  const uniforms = {
    uSceneWeights: { value: weights }, uFogColor: { value: fog.color }, uFogDensity: { value: fog.density },
  };
  let index = 0, started = null;

  function update(now) {
    if (started === null) return;
    const t = MathUtils.clamp((now - started) / DURATION, 0, 1);
    weights.lerpVectors(from, destinations[index], MathUtils.smootherstep(t, 0, 1));
    const { x, y, z } = weights;
    // Tie the passing veil to the visible mix so it also reverses continuously on a second selection.
    const veil = 1 - weights.lengthSq();
    fog.density = ENVIRONMENTS[0].density * x + ENVIRONMENTS[1].density * y + ENVIRONMENTS[2].density * z + 0.005 * veil;
    uniforms.uFogDensity.value = fog.density;
    const [valley, lake, woods] = skyColors;
    fog.color.setRGB(valley.r * x + lake.r * y + woods.r * z + 0.0011 * veil,
      valley.g * x + lake.g * y + woods.g * z + 0.0024 * veil,
      valley.b * x + lake.b * y + woods.b * z + 0.0035 * veil);
    if (t === 1) started = null;
  }

  return {
    fog, uniforms, update,
    get index() { return index; },
    select(next, now) {
      if (!Number.isInteger(next) || !ENVIRONMENTS[next] || next === index) return false;
      update(now);
      from.copy(weights);
      index = next;
      started = now;
      return true;
    },
    inspect() {
      return { id: ENVIRONMENTS[index].id, index, weights: weights.toArray(), transitioning: started !== null,
        duration: DURATION, fogDensity: fog.density };
    },
  };
}
