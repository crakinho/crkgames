// Números de balanceamento. Ajuste aqui sem mexer na lógica.
export const TUNING = {
  driving: {
    accel: 260, brake: 520, reverseAccel: 180,
    maxSpeed: 240, maxReverse: 110, drag: 160,
    maxSteer: 0.62, steerSpeed: 4.5, wheelbaseRatio: 0.62,
  },
  collision: { bounce: -0.25, scrapeMinSpeed: 35, scrapeCooldown: 0.6 },
  zones: { maxSpeed: 10, hold: 0.4 },          // parar dentro de baia/saída
  day: { duration: 150, firstSpawn: 1, spawnBase: 32, spawnRep: 2.2, spawnWeek: 1.5, spawnMin: 6 }, // ~4 carros no começo; cresce com reputação e semanas
  patience: { waiting: 1 / 55, washing: 0.3, clean: 1 / 30, washingFloor: 0.05 },
  pay: { minFactor: 0.5, scrapePenalty: 5 },
  wash: { baseTime: 9, autoMul: 2.2, helperMul: 1.6 },      // sem minigame lava sozinho, bem mais devagar
  minigame: { tipMax: 0.3 },               // gorjeta máx = 30% do serviço
  select: { radius: 80 },
  rent: { base: 450, step: 0, max: 450 },     // fixo: a pressão vem da meta do terreno (Seu Arlindo)
  terreno: { price: 2800, deadlineDay: 28 },  // meta da história: comprar o terreno do Seu Ademar em 4 semanas
  rep: { start: 2.5, good: 0.04, ok: 0.01, bad: -0.15, left: -0.5, fail: -0.5, spawnK: 0.12 },
  traitChance: 0.4,
  camera: { halfLandscape: 300, halfPortrait: 330, follow: 3, zoom: 0.46, driveZoom: 0.66 },
};
