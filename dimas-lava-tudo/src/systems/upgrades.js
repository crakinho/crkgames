// Converte upgrades comprados em modificadores que os sistemas leem.
export function computeMods(owned, upgrades) {
  const mods = { washTimeMul: 1, patienceMul: 1, unlocked: new Set(), wages: 0, helpers: [], extras: new Set(['secar']) };
  for (const u of upgrades) {
    if (!owned.includes(u.id)) continue;
    const e = u.effect;
    if (e.washTimeMul) mods.washTimeMul *= e.washTimeMul;
    if (e.patienceMul) mods.patienceMul *= e.patienceMul;
    if (e.unlockBay) mods.unlocked.add(e.unlockBay);
    if (e.wage) mods.wages += e.wage;
    if (e.extra) mods.extras.add(e.extra);
    if (e.helper) mods.helpers.push({ id: e.helper, bay: e.unlockBay, name: u.name.replace('Contratar o ', '') });
  }
  return mods;
}
