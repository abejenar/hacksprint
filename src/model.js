import barris from "./data/barris.json" with { type: "json" };

// Centroid model. Each personality is the average of the streets that lead
// that axis. Closeness decides rich, poor, fun, tourist, quiet, or local.
// Live numbers come from the local Pamtomaca API. The JSON is only a fallback.

const AXES = ["money", "tourist", "fun", "calm"];

const FOCUS = {
  rich: { money: 2.6, tourist: 0.3, fun: 0.2, calm: 0.35 },
  poor: { money: 2.6, tourist: 0.25, fun: 0.3, calm: 0.2 },
  fun: { money: 0.2, tourist: 0.4, fun: 2.8, calm: 0.3 },
  tourist: { money: 0.25, tourist: 2.8, fun: 0.4, calm: 0.15 },
  quiet: { money: 0.3, tourist: 0.25, fun: 0.8, calm: 2.2 },
  local: { money: 1, tourist: 1, fun: 1, calm: 1 },
};

const TEMP = 0.09;

function extent(values) {
  return { min: Math.min(...values), max: Math.max(...values) };
}

function scale(range, value) {
  if (range.max === range.min) return 0;
  return (value - range.min) / (range.max - range.min);
}

function mean(rows) {
  const acc = Object.fromEntries(AXES.map((axis) => [axis, 0]));
  rows.forEach((row) => {
    AXES.forEach((axis) => {
      acc[axis] += row[axis];
    });
  });
  AXES.forEach((axis) => {
    acc[axis] /= rows.length || 1;
  });
  return acc;
}

function median(rows) {
  const acc = {};
  AXES.forEach((axis) => {
    const values = rows.map((row) => row[axis]).sort((a, b) => a - b);
    acc[axis] = values[Math.floor(values.length / 2)] ?? 0;
  });
  return acc;
}

function softmax(logits) {
  const peak = Math.max(...logits);
  const exps = logits.map((logit) => Math.exp((logit - peak) / TEMP));
  const total = exps.reduce((sum, value) => sum + value, 0) || 1;
  return exps.map((value) => value / total);
}

function build(list) {
  const usable = list.filter((barri) => Number.isFinite(barri.income));
  const source = usable.length ? usable : list;
  const moneyRange = extent(source.map((barri) => barri.income));
  const touristRange = extent(source.map((barri) => barri.tourists || 0));
  const funRange = extent(source.map((barri) => barri.night || 0));
  const noiseRange = extent(source.map((barri) => barri.traffic || 0));

  function featuresOf(barri) {
    return {
      money: scale(moneyRange, barri.income || moneyRange.min),
      tourist: Math.sqrt(scale(touristRange, barri.tourists || 0)),
      fun: scale(funRange, barri.night || 0),
      calm: 1 - scale(noiseRange, barri.traffic || 0),
    };
  }

  const featured = source.map((barri) => featuresOf(barri));
  function top(score) {
    return featured
      .slice()
      .sort((a, b) => score(b) - score(a))
      .slice(0, 8);
  }

  const centroids = {
    rich: mean(top((row) => row.money)),
    poor: mean(top((row) => -row.money)),
    fun: mean(top((row) => row.fun)),
    tourist: mean(top((row) => row.tourist)),
    quiet: mean(top((row) => row.calm - row.fun * 0.5)),
    local: median(featured),
  };

  function personality(barri) {
    const features = featuresOf(barri);
    const personas = Object.keys(centroids);
    const probs = softmax(
      personas.map((persona) => {
        const focus = FOCUS[persona];
        const centroid = centroids[persona];
        const distance = AXES.reduce((sum, axis) => {
          const gap = features[axis] - centroid[axis];
          return sum + focus[axis] * gap * gap;
        }, 0);
        return -distance;
      })
    );
    const mix = personas
      .map((id, index) => ({ id, pct: Math.round(probs[index] * 100) }))
      .sort((a, b) => b.pct - a.pct);
    return { id: mix[0].id, mix, features };
  }

  return { personality };
}

let engine = build(barris);
const cache = new Map();

export function learn(list) {
  engine = build(list);
  cache.clear();
}

export function personality(barri) {
  const hit = cache.get(barri.name);
  if (hit) return hit;
  const result = engine.personality(barri);
  cache.set(barri.name, result);
  return result;
}
