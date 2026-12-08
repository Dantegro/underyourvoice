import { Effect, PointLight, SpotLight } from "./babylon";
import { addLightFields } from "./lightFields";

/**
 * Something that isn't drawn standing in a lamp's light or a flashlight's (2026-12-08): a few soft balls, and every surface the lamp lights works
 * out how much of them is between it and the bulb. So the shadow is the lamp's own: it lies on the floor, climbs the wall,
 * falls over furniture, stretches the further it stands from the bulb and softens the further it's thrown, and a flashlight
 * on it fills it in, all without being told.
 *
 * In the light's own block, since there's none to spare (`lightFields.ts`). Not a shadow map: those are drawn again whenever
 * what's in them moves, are sharp, and can't be half there.
 */
export const BALLS = 5;

export interface Occluder {
  /** x, y, z and radius of each; a radius of 0 is none. */
  balls: Float32Array;
  /** How much of the light it takes where it's thickest, 0..1. */
  strength: number;
}

/**
 * How big each kind of light is taken to be, which is what makes the edge soft: a lamp's bulb and a flashlight's lens in metres,
 * softer the further the shadow is thrown from how near the light.
 */
const BULB = 0.14;
const LENS = 0.05;

type Lit = PointLight | SpotLight;
const occluders = new Map<Lit, Occluder>();
/** Each kind of light has its own names, since both kinds are declared in one shader. */
const KINDS = [
  { kind: PointLight, define: "POINTLIGHT", tag: "P" },
  { kind: SpotLight, define: "SPOTLIGHT", tag: "S" },
];
const isLaid = KINDS.map(({ kind, define, tag }) =>
  addLightFields<Lit>(kind, define, [`vShade${tag}Info`, ...Array.from({ length: BALLS }, (_, i) => `vShade${tag}${i}`)], (light, ubo, index) => {
    const o = occluders.get(light);
    if (!o) return;
    ubo.updateFloat4(`vShade${tag}Info`, o.strength, 0, 0, 0, index);
    for (let i = 0; i < BALLS; i++) ubo.updateFloat4(`vShade${tag}${i}`, o.balls[i * 4], o.balls[i * 4 + 1], o.balls[i * 4 + 2], o.balls[i * 4 + 3], index);
  }),
).every(Boolean);

// How much of one ball is in the way from `p` toward the light: `dir` the way to it, `reach` how far, `spread` how much wider
// its edge gets for each metre the shadow is thrown. Thinner as it spreads, and nothing right against the ball itself.
const FUNCTIONS = `float shadeBall(vec3 p,vec3 dir,float reach,float spread,vec4 b){
vec3 to=b.xyz-p;float a=dot(to,dir);
if(b.w<=0.||a<=0.||a>=reach)return 0.;
vec3 off=to-dir*a;float w=spread*a;float e=b.w*0.3+w;
return (1.-smoothstep(max(b.w*0.8-e,0.),b.w*0.8+e,length(off)))*min(1.,b.w/(b.w*0.55+w))*smoothstep(0.,b.w,a);}
`;
/**
 * How much of the room's own light goes with it (`lampBounce.ts`), which nothing that size would really take: in a room with
 * pale walls most of what's on the floor has been round the room first, and a true shadow there is too faint to be a sighting.
 */
const OF_BOUNCE = 0.5;
{
  const { IncludesShadersStore: includes } = Effect;
  const fragment = includes.lightFragment;
  const functions = includes.lightsFragmentFunctions;
  const end = fragment?.trimEnd().lastIndexOf("#endif") ?? -1;
  if (isLaid && end > 0 && functions && fragment.includes("diffuseBase+=info.diffuse*shadow;")) {
    const f = (n: number) => n.toFixed(4);
    includes.lightsFragmentFunctions = FUNCTIONS + functions;
    // Taken back out of what the light has just added, which is still in `info` and `shadow`: only while it's giving any, since
    // a light that's out is skipped (`lens.ts`) and those would be the last light's. `sd` is the way to the light, `sr` how
    // far, `sw` how much wider its edge for each metre thrown.
    const taken = (define: string, tag: string, toLight: string, more = "") => {
      const balls = Array.from({ length: BALLS }, (_, i) => `t*=1.-shadeBall(vPositionW,sd,sr,sw,light{X}.vShade${tag}${i});`).join("");
      return (
        `#if defined(${define}{X}) && !defined(PBR) && !defined(SHADOWONLY)\n` +
        `if(light{X}.vShade${tag}Info.x>0.&&light{X}.vLightDiffuse.r+light{X}.vLightDiffuse.g+light{X}.vLightDiffuse.b>0.0001){` +
        `${toLight}float t=1.;${balls}` +
        `float taken=light{X}.vShade${tag}Info.x*(1.-t);diffuseBase-=info.diffuse*shadow*taken;\n` +
        "#ifdef SPECULARTERM\nspecularBase-=info.specular*shadow*taken;\n#endif\n" +
        more +
        "}\n#endif\n"
      );
    };
    const from = (size: number) => `vec3 sd=light{X}.vLightData.xyz-vPositionW;float sr=length(sd);sd/=sr;float sw=${f(size)}/sr;`;
    includes.lightFragment =
      fragment.slice(0, end) +
      taken(
        "POINTLIGHT",
        "P",
        from(BULB),
        "#ifdef LAMPBOUNCE\n" +
          `if(light{X}.vProbesCell.w>0.)diffuseBase-=light{X}.vLightDiffuse.rgb*lampProbes(light{X}.vProbesAt,light{X}.vProbesCell,light{X}.vProbesCount,vPositionW,normalW)*taken*${f(OF_BOUNCE)};\n` +
          "#endif\n",
      ) +
      taken("SPOTLIGHT", "S", from(LENS)) +
      fragment.slice(end);
  } else console.warn("Babylon's shader has changed, so nothing unseen throws a shadow");
}

/** What stands in that light from now on; the same object can be changed in place. Null for nothing. */
export function occlude(light: Lit, occluder: Occluder | null) {
  if (occluder) occluders.set(light, occluder);
  else {
    const was = occluders.get(light);
    // Kept, at nothing: a block that isn't written keeps what it last had.
    if (was) occluders.set(light, { balls: was.balls, strength: 0 });
  }
}
