// Seeded random numbers (mulberry32): the same seed always grows the same island,
// so a screenshot staged with ?seed=N is reproducible.

/** A small fast seeded generator: returns a float in [0, 1). */
export function createRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from the generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one element of an array from the generator. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
