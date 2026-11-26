(() => {
  const w = window.world, out = {};
  out.keys = Object.keys(w).slice(0, 40);
  const rooms = w.rooms ?? w.house?.rooms;
  out.rooms = rooms && (Array.isArray(rooms) ? rooms : Object.values(rooms)).map(r => [r.name, r.x ?? r.min?.x, r.z ?? r.min?.z, r.width ?? r.max?.x, r.depth ?? r.max?.z]);
  out.cam = scene.activeCamera.position.asArray();
  return JSON.stringify(out);
})()
