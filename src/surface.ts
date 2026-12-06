import { Effect, MaterialPluginBase, type MaterialDefines, type Scene, type StandardMaterial, type UniformBuffer } from "./babylon";

/**
 * How a surface sends back the light that reaches it, worked out as real surfaces do, in place of Babylon's even falloff and
 * plastic highlight (2026-12-06). Still `StandardMaterial`, so every change made to its shader (`bounce.ts`, `lampBounce.ts`,
 * `spill.ts`, `lens.ts`, the beam in `player.ts`) still holds; only what one lamp or beam does at a point is new.
 *
 * - Rough surfaces (plaster, cloth, paper, old wood) are flatter than Lambert's: lit from where the eye is, as by the
 *   flashlight, they stay bright out to their edges, and lit from the side they're a little darker. Oren and Nayar's, as
 *   Fujii made it keep its energy.
 * - What shine there is is a GGX highlight: as wide as the surface is rough, and the same light in all whatever the
 *   width, so a matt one is a faint wide sheen, never a spot. And it grows toward grazing (Fresnel): a floor seen far off,
 *   with the lamp beyond it, shows the light along it, but not one looked straight down at.
 *
 * `specularColor` is how much a surface sends back looked at straight on (about 0.04 for anything not metal), and
 * `specularPower` how sharp it is, as it always was: roughness is worked out from it (`roughness`) so that with this turned
 * off the highlight is the same width. A surface that sends back nothing is taken as `MATT`.
 */
export const MATT = 0.9;

/** Roughness from Babylon's `specularPower`, the way the two highlights match. */
export const roughness = (power: number) => Math.sqrt(Math.sqrt(2 / (Math.max(power, 0) + 2)));
/** `specularPower` for a roughness. */
export const sharpness = (rough: number) => 2 / rough ** 4 - 2;

const FUNCTIONS = `#ifdef PHYSICAL
vec3 physicalDiffuse(vec3 v,vec3 n,vec3 l,float ndl){float ndv=max(dot(n,v),0.);float s=dot(l,v)-ndl*ndv;float t=s>0.?max(max(ndl,ndv),1e-4):1.;float sigma=vSurface.y;float a=1./(1.+0.2878*sigma);return vec3(ndl*a*(1.+sigma*s/t));}
vec3 physicalSpecular(vec3 v,vec3 n,vec3 l,float ndl){float alpha=vSurface.x;float a2=alpha*alpha;vec3 h=normalize(v+l);float ndh=max(dot(n,h),0.);float ndv=max(dot(n,v),1e-4);float d=ndh*ndh*(a2-1.)+1.;float dist=a2/max(d*d,1e-6);float vis=0.5/max(ndl*sqrt(ndv*ndv*(1.-a2)+a2)+ndv*sqrt(ndl*ndl*(1.-a2)+a2),1e-5);float edge=pow(1.-max(dot(v,h),0.),5.);vec3 f0=max(vSpecularColor.rgb,vec3(1e-3));return min(dist*vis*ndl,32.)*(1.+(1.-f0)/f0*edge);}
#endif
`;
const OLD =
  "result.diffuse=ndl*diffuseColor*attenuation;\n#ifdef SPECULARTERM\nvec3 angleW=normalize(viewDirectionW+lightVectorW);float specComp=max(0.,dot(vNormal,angleW));specComp=pow(specComp,max(1.,glossiness));result.specular=specComp*specularColor*attenuation;\n#endif";
// The specular is over what the surface sends back straight on, which Babylon multiplies it by afterwards.
const NEW = `#ifdef PHYSICAL
result.diffuse=physicalDiffuse(viewDirectionW,vNormal,lightVectorW,ndl)*diffuseColor*attenuation;
#ifdef SPECULARTERM
result.specular=physicalSpecular(viewDirectionW,vNormal,lightVectorW,ndl)*specularColor*attenuation;
#endif
#else
${OLD}
#endif`;
{
  const { IncludesShadersStore: includes } = Effect;
  const text = includes.lightsFragmentFunctions;
  // In a point or straight light, and in a spot's.
  if (text?.split(OLD).length === 3 && text.includes("};lightingInfo computeLighting(")) {
    includes.lightsFragmentFunctions = text.replace("};lightingInfo computeLighting(", `};\n${FUNCTIONS}lightingInfo computeLighting(`).replaceAll(OLD, NEW);
  } else console.warn("Babylon's lights have changed, so surfaces are lit the old way");
}

class Surface extends MaterialPluginBase {
  constructor(private readonly own: StandardMaterial) {
    super(own, "Surface", 220, { PHYSICAL: false });
    this._enable(true);
  }

  set isOn(on: boolean) {
    this._enable(on);
  }

  override getClassName() {
    return "Surface";
  }

  override prepareDefines(defines: MaterialDefines) {
    defines.PHYSICAL = true;
  }

  override getUniforms() {
    return { ubo: [{ name: "vSurface", size: 2, type: "vec2" }], fragment: "#ifdef PHYSICAL\nuniform vec2 vSurface;\n#endif" };
  }

  override bindForSubMesh(ubo: UniformBuffer) {
    const { specularColor: s, specularPower } = this.own;
    const rough = Math.min(1, Math.max(0.05, s.r + s.g + s.b > 0 ? roughness(specularPower) : MATT));
    // Width of the highlight, and how far the diffuse is from Lambert's, which only a rough surface is.
    ubo.updateFloat2("vSurface", rough * rough, Math.max(0, rough - 0.4) * 0.9);
  }
}

/** Every `StandardMaterial`, those made in play too. Before `Rehearsal`, so their shaders are worked out while loading. */
export function giveSurfaces(scene: Scene) {
  const give = (m: unknown) => {
    const material = m as StandardMaterial;
    if (material.getClassName?.() === "StandardMaterial" && !material.pluginManager?.getPlugin("Surface")) new Surface(material);
  };
  scene.materials.forEach(give);
  scene.onNewMaterialAddedObservable.add(give);
}

/** Off is Babylon's own lighting, to compare (`perf.surfaces`). */
export function surfacesOn(scene: Scene, on: boolean) {
  for (const m of scene.materials) {
    const surface = m.pluginManager?.getPlugin("Surface");
    if (surface instanceof Surface) surface.isOn = on;
  }
}
