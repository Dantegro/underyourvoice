import { open } from "./drive.mjs";
const game = await open({ query: "weather=clear" });
console.log(await game.run(() => {
  const m = window.scene.getMeshByName("treeline");
  const mat = m.material; const t = mat.diffuseTexture;
  const c = t.getContext?.(); let a = null;
  if (c) { const d = c.getImageData(0, 0, t.getSize().width, t.getSize().height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) n++; a = n / (d.length / 4); }
  return { hasAlpha: t.hasAlpha, alphaTest: mat.needAlphaTesting(), blend: mat.needAlphaBlending(), ready: t.isReady(), transparentShare: a, size: t.getSize() };
}));
await game.close();
