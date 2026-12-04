import barris from "./data/barris.json" with { type: "json" };
import { QUESTIONS, TWIN_NAMES } from "./questions.js";

const AXES = ["traffic", "night", "air", "theft", "money", "tourist"];

const VIBES = {
  who: ["solo", "family", "pets"],
  party: ["party", "hang", "home"],
  hang: ["terrace", "bench", "couch"],
  air: ["dirt", "air-ok", "clean-air"],
  quiet: ["isolated", "bakery", "loud"],
  parks: ["parks", "parks-maybe", "no-parks"],
  money: ["broke", "mid", "rich"],
  crowds: ["postcard", "crowd-ok", "locals"],
  bag: ["bag-tight", "bag-check", "bag-loose"],
  dealbreaker: ["no-scooters", "no-air", "no-hands"],
};

function extent(key) {
  const values = barris.map((b) => b[key]);
  return { min: Math.min(...values), max: Math.max(...values) };
}

const RANGES = {
  traffic: extent("traffic"),
  night: extent("night"),
  money: extent("income"),
  tourist: extent("tourists"),
};

const FIELD = {
  traffic: "traffic",
  night: "night",
  money: "income",
  tourist: "tourists",
};

export function normalizeBarri(barri) {
  const scale = (key) => {
    const { min, max } = RANGES[key];
    if (max === min) return 0;
    const value = barri[FIELD[key]];
    if (!Number.isFinite(value)) return 0.5;
    return (value - min) / (max - min);
  };
  return {
    ...barri,
    scores: {
      traffic: scale("traffic"),
      night: scale("night"),
      air: barri.air,
      theft: barri.theft,
      money: scale("money"),
      tourist: scale("tourist"),
    },
  };
}

const SCORED = barris.map(normalizeBarri);

export function scoreAnswers(answers) {
  const traits = { earplugs: 0, nightbus: 0, pocket: 0, pigeon: 0 };
  const sums = { traffic: 0, night: 0, air: 0, theft: 0, money: 0, tourist: 0 };
  const counts = { traffic: 0, night: 0, air: 0, theft: 0, money: 0, tourist: 0 };
  const weights = { traffic: 1, night: 1, air: 1, theft: 1, money: 1, tourist: 1 };

  const owner = { party: 3, quiet: 3, air: 3, bag: 3, money: 4, crowds: 4 };
  answers.forEach((option, index) => {
    const pull = owner[QUESTIONS[index].id] || 1;
    Object.entries(option.traits || {}).forEach(([trait, points]) => {
      traits[trait] += points;
    });
    Object.entries(option.tolerance || {}).forEach(([axis, value]) => {
      sums[axis] += value * pull;
      counts[axis] += pull;
    });
    if (option.axis) weights[option.axis] = 2;
  });

  const tolerance = {};
  AXES.forEach((axis) => {
    tolerance[axis] = counts[axis] ? sums[axis] / counts[axis] : 0.5;
    if (!counts[axis]) weights[axis] = 0;
  });

  const traitTotal = Object.values(traits).reduce((sum, n) => sum + n, 0) || 1;
  const mix = Object.fromEntries(
    Object.entries(traits).map(([trait, points]) => [
      trait,
      Math.round((points / traitTotal) * 100),
    ])
  );
  const dominant = Object.entries(traits).sort((a, b) => b[1] - a[1])[0][0];
  const vibes = answers.map((option, index) => {
    const question = QUESTIONS[index];
    const choice = question.options.findIndex((item) => item.text === option.text);
    return VIBES[question.id][Math.max(0, choice)];
  });

  return { traits, mix, tolerance, weights, dominant, vibes };
}

export function rankBarris(profile, list = SCORED) {
  const ranked = list.map((barri) => {
    const distance = AXES.reduce((sum, axis) => {
      const score = barri.scores?.[axis];
      const value = Number.isFinite(score) ? score : 0.5;
      return sum + (profile.weights[axis] || 0) * Math.abs(profile.tolerance[axis] - value);
    }, 0);
    return { ...barri, distance };
  }).sort((a, b) => a.distance - b.distance);

  return ranked;
}

export function captionFor(winner, runnerUp, profile) {
  const night = winner.scores.night;
  const traffic = winner.scores.traffic;
  const theft = winner.scores.theft;
  const air = winner.scores.air;

  if (profile.tolerance.night < 0.35 && night > 0.55) {
    return `You asked for quiet. ${winner.name} laughed, kindly, and put on a playlist.`;
  }
  if (profile.tolerance.night > 0.7 && night > 0.45) {
    return `You asked for a street that sings. ${winner.name} already knows the chorus. Hold your bag.`;
  }
  if (profile.weights.theft === 2 && theft < 0.4) {
    return `Your phone stays in your pocket here. ${winner.name} is boring in the way you requested.`;
  }
  if (profile.tolerance.traffic < 0.3 && traffic < 0.35) {
    return `Quiet enough to finish a thought. The air in ${winner.name} is the boring kind.`;
  }
  if (profile.dominant === "pigeon") {
    return `You said scooters were weather. ${winner.name} believed you. ${runnerUp.name} was the backup plan.`;
  }
  if (profile.tolerance.air < 0.25 && air < 0.4) {
    return `Your lungs can clock off. ${winner.name} does not taste like a bus.`;
  }
  return `${winner.name} fits the mess you actually are. ${runnerUp.name} was a close second, and a little louder.`;
}

export function percentile(barri, axis) {
  const value = barri.scores[axis];
  const higher = SCORED.filter((item) => item.scores[axis] > value).length;
  return Math.round((1 - higher / SCORED.length) * 100);
}

export function twinFor(profile, winner, answerCount) {
  const names = TWIN_NAMES[profile.dominant];
  const name = names[answerCount % names.length];
  const day = ["Thursday", "Tuesday", "Sunday"][answerCount % 3];
  return {
    name,
    line: `${name} already lives in ${winner.name}. They are you on a ${day}.`,
  };
}

export function project(barri) {
  const minLat = 41.345;
  const maxLat = 41.47;
  const minLng = 2.09;
  const maxLng = 2.228;
  return {
    x: ((barri.lng - minLng) / (maxLng - minLng)) * 100,
    y: ((maxLat - barri.lat) / (maxLat - minLat)) * 100,
  };
}

function kmBetween(a, b) {
  const toRad = (n) => (n * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function rankEvents(events, barri, profile) {
  return events
    .map((event) => {
      const distance = kmBetween(barri, event);
      let fit = 0;
      if (profile.dominant === "nightbus") fit += event.late ? 2 : 0;
      if (profile.dominant === "earplugs") fit += event.calm ? 2 : 0;
      if (profile.dominant === "pigeon") fit += event.odd ? 2 : 0;
      if (profile.dominant === "pocket") fit += event.calm ? 1 : 0;
      if (event.free) fit += 0.5;
      if (distance < 1.2) fit += 2;
      else if (distance < 2.5) fit += 1;
      return { ...event, distance, fit };
    })
    .filter((event) => event.distance < 4)
    .sort((a, b) => b.fit - a.fit || a.distance - b.distance);
}

export function eventReason(event, profile) {
  if (profile.dominant === "nightbus" && event.late) {
    return "Starts late. Your night bus already bought the second drink in its head.";
  }
  if (profile.dominant === "earplugs" && event.calm) {
    return "Daytime, and not a nightclub. Your earplugs can attend without filing a complaint.";
  }
  if (profile.dominant === "pocket") {
    return "Close enough that your bag does not have to commute.";
  }
  if (event.free) return "Free, which the pigeon respects more than architecture.";
  return `${event.distance.toFixed(1)} km from the door your twin already pretends to have.`;
}
