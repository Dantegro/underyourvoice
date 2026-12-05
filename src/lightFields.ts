import { Effect, type UniformBuffer } from "./babylon";

/**
 * Gives one kind of Babylon light more values in its uniform block, for shader code of our own to read as `light{X}.<field>`.
 * Every light is a block and a shader is promised only 12, all in use on a door: so what has to reach everything rides on a
 * light that's already there (`bounce.ts`, `lampBounce.ts`). `define` is Babylon's for that kind, "SPOTLIGHT" or "POINTLIGHT";
 * `write` sets the values when Babylon sends the light's own, and lights it doesn't set keep zeros. False, with a warning, if
 * Babylon's shaders have changed under it.
 */
export function addLightFields<T>(kind: { prototype: T }, define: string, fields: string[], write: (light: T, ubo: UniformBuffer, index: string) => void) {
  const { IncludesShadersStore: includes } = Effect;
  const END = "vec4 shadowsInfo;vec2 depthValues;";
  const CLOSE = "} light{X};";
  const START = "#ifdef LIGHT{X}\n";
  const blocks = ["lightUboDeclaration", "lightVxUboDeclaration"];
  const loose = ["lightFragmentDeclaration", "lightVxFragmentDeclaration"];
  // Babylon's own last, then only what's been added here, then the block's end: anything else and the layout made in `create`
  // below wouldn't be the one declared.
  const isLast = (text: string | undefined) => {
    const parts = text?.split(END);
    if (parts?.length !== 2 || parts[1].split(CLOSE).length !== 2) return false;
    return /^(\n#ifdef \w+\{X\}\n[^#]*\n#endif\n)*$/.test(parts[1].slice(0, parts[1].indexOf(CLOSE)));
  };
  if (!blocks.every((n) => isLast(includes[n])) || !loose.every((n) => includes[n]?.startsWith(START))) {
    console.warn(`Babylon's light blocks have changed, so ${fields.join(", ")} can't be added`);
    return false;
  }
  // Last in the block, in the vertex and the fragment shader alike: a block declared two ways doesn't link.
  const declared = `\n#ifdef ${define}{X}\n${fields.map((f) => `vec4 ${f};`).join("")}\n#endif\n`;
  for (const n of blocks) includes[n] = includes[n].replace(CLOSE, declared + CLOSE);
  // Without blocks, which WebGL 2 always has: declared so the shader still builds, and left at zero.
  for (const n of loose) includes[n] = START + fields.map((f) => `uniform vec4 ${f}{X};`).join("") + "\n" + includes[n].slice(START.length);

  type Laid = { _uniformBuffer: UniformBuffer; _buildUniformLayout(): void; transferToEffect(effect: unknown, index: string): unknown };
  const proto = kind.prototype as unknown as Laid;
  const lay = proto._buildUniformLayout;
  // Added just before Babylon makes the block, after its own, as they're declared.
  proto._buildUniformLayout = function (this: Laid) {
    const ubo = this._uniformBuffer;
    const create = ubo.create;
    ubo.create = () => {
      for (const field of fields) ubo.addUniform(field, 4);
      ubo.create = create;
      create.call(ubo);
    };
    lay.call(this);
  };
  const transfer = proto.transferToEffect;
  proto.transferToEffect = function (this: Laid, effect: unknown, index: string) {
    transfer.call(this, effect, index);
    write(this as unknown as T, this._uniformBuffer, index);
    return this;
  };
  return true;
}
