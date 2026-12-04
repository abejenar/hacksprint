import { personality } from "./model.js";

const PHRASES = {
  rich: [
    "old money",
    "the rent has a view",
    "expensive on purpose",
    "quiet, but it costs",
    "a mortgage with trees",
    "the bakery knows",
    "too rich to honk",
    "money, then bed",
  ],
  poor: [
    "broke, on time",
    "cheap beer hours",
    "the money is thin",
    "tuesday prices",
    "rent that behaves",
    "snacks, not a menu",
    "early night, low bill",
    "no lobby, no problem",
  ],
  fun: [
    "actually fun",
    "friday has a lease",
    "the night pays rent",
    "bedtime is a rumor",
    "second drink street",
    "nobody went home",
    "the dj has a lease",
    "fun, then regret",
  ],
  tourist: [
    "tourists, with gelato",
    "a suitcase lives here",
    "the menu is in english",
    "photo, then leave",
    "your airbnb waved",
    "lobby energy",
    "a map in every hand",
    "gelato as a neighbor",
  ],
  quiet: [
    "hear your keys",
    "the hill is asleep",
    "silence, on purpose",
    "bedtime is law",
    "birds run this",
    "stroller hours",
    "a fork would echo",
    "the group chat sleeps",
  ],
  local: [
    "one terrace, then home",
    "medium chaos",
    "a bakery and a bus",
    "fine, don't brag",
    "tuesday forever",
    "the normal block",
    "snacks, then indoors",
    "decent, suspiciously",
  ],
  party: [
    "friday lives here",
    "bedtime is a rumor",
    "the night pays rent",
    "second drink street",
    "nobody went home",
    "the dj has a lease",
    "afters, officially",
    "your couch is elsewhere",
  ],
  scooters: [
    "scooter weather",
    "the horn section",
    "traffic as a roommate",
    "a bus never leaves",
    "engines for breakfast",
    "honk, then honk",
    "crosswalk optional",
    "the ring-road nap",
  ],
  air: [
    "air you can chew",
    "the breeze has notes",
    "smog with a view",
    "taste the commute",
    "lungs on a shift",
    "dirty, as ordered",
    "the sky is busy",
    "exhaust is the herb",
  ],
  bag: [
    "hold your bag",
    "pockets are a sport",
    "both hands, please",
    "the corner has hobbies",
    "zip it and mean it",
    "bag on a short leash",
    "hands, professionally",
    "don't set it down",
  ],
  keys: [
    "hear your keys",
    "the hill is asleep",
    "silence, on purpose",
    "bedtime is law",
    "a fork would echo",
    "stroller hours",
    "birds run this",
    "the group chat sleeps",
  ],
  park: [
    "the dog signed",
    "bench with opinions",
    "actual oxygen",
    "a park, not a lane",
    "trees did the talking",
    "lungs clock off",
    "slow on purpose",
    "green and a bakery",
  ],
  middle: [
    "one terrace, then home",
    "medium chaos",
    "a bakery and a bus",
    "fine, don't brag",
    "tuesday forever",
    "almost a party",
    "the normal block",
    "snacks, then indoors",
    "not loud, not holy",
    "a bench if you look",
    "the 8pm version",
    "decent, suspiciously",
  ],
};

function bucket(barri) {
  return personality(barri).id;
}

export function markerColor(barri) {
  return personality(barri).id;
}

export function tilt(barri) {
  let n = 0;
  for (const ch of barri.name) n += ch.charCodeAt(0);
  return (n % 9) - 4;
}

export function nameMap(barris) {
  const groups = {};
  barris.forEach((barri) => {
    const key = bucket(barri);
    groups[key] ||= [];
    groups[key].push(barri);
  });
  const names = {};
  Object.entries(groups).forEach(([key, list]) => {
    const phrases = PHRASES[key] || PHRASES.local;
    list
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((barri, index) => {
        names[barri.name] = phrases[index % phrases.length];
      });
  });
  return names;
}

export function dropLine(profile) {
  const v = new Set(profile.vibes);
  const bits = [];
  if (v.has("solo")) bits.push("just you");
  if (v.has("family")) bits.push("the family");
  if (v.has("pets")) bits.push("the pet");
  if (v.has("party")) bits.push("a friday");
  if (v.has("home")) bits.push("the couch");
  if (v.has("isolated")) bits.push("silence");
  if (v.has("loud")) bits.push("noise");
  if (v.has("parks")) bits.push("a park");
  if (v.has("dirt")) bits.push("a little dirt");
  if (v.has("clean-air")) bits.push("air you can't chew");
  const who = bits.slice(0, 3).join(", ");
  return who ? `You asked for ${who}. The quiz threw you here.` : "The quiz threw you here.";
}

function modest(v) {
  return ["family", "parks", "isolated", "pets", "bag-tight", "home"].some((tag) => v.has(tag));
}

export function pokeLine(barri, profile, home) {
  if (barri.name === home.name) return "Hey. Back. The quiz was right.";

  const v = new Set(profile.vibes);
  const s = barri.scores;
  const persona = personality(barri).id;
  const you = v.has("solo")
    ? "You like single life."
    : v.has("family")
      ? "You came with a family."
      : v.has("pets")
        ? "You came with a pet."
        : "";

  const lines = [];
  const add = (score, line) => {
    if (score > 0) lines.push({ score, line });
  };

  if (persona === "rich" && modest(v)) {
    add(1.4, `Hey. Too poor for this one. ${you}`.trim());
  }
  if (persona === "tourist" && (v.has("family") || v.has("isolated") || v.has("home") || v.has("parks") || v.has("solo"))) {
    add(1.36, v.has("solo") ? "Hey. Tourists. You like single life, not a group photo." : "Hey. Tourists. You didn't order a lobby.");
  }
  if (persona === "fun" && (v.has("isolated") || v.has("home") || v.has("family") || v.has("couch"))) {
    add(1.34, "Hey. Fun lives here. You wanted it quiet.");
  }
  if (persona === "poor" && (v.has("party") || v.has("terrace") || v.has("loud"))) {
    add(1.28, "Hey. Too broke for a Friday. The night went home.");
  }
  if (persona === "quiet" && (v.has("party") || v.has("loud") || v.has("terrace"))) {
    add(1.32, v.has("solo") ? "Hey. Too quiet. You like single life, and a plan." : "Hey. Too quiet. You are the plan.");
  }
  if (v.has("solo") && s.night < 0.22 && s.traffic < 0.42) {
    add(1.15, "Hey. You like single life. This street has a group chat.");
  }
  if (v.has("family") && s.night > 0.4) {
    add(1.15, "Hey. You brought a family. Friday already lives here.");
  }
  if (v.has("pets") && s.traffic > 0.6) {
    add(1.1, "Hey. Your dog did not sign for scooters.");
  }
  if (v.has("party") && s.night < 0.2) {
    add(1.2, "Hey. You are the plan. This neighborhood went to bed.");
  }
  if ((v.has("home") || v.has("couch")) && s.night > 0.45) {
    add(1.1, "Hey. RSVP is not closed here. Ever.");
  }
  if (v.has("isolated") && (s.night > 0.4 || s.traffic > 0.62)) {
    add(1.12, "Hey. You wanted to hear your keys. You'll hear a horn.");
  }
  if (v.has("loud") && s.night < 0.18 && s.traffic < 0.35) {
    add(1.1, "Hey. Too quiet. You get suspicious.");
  }
  if (v.has("dirt") && s.air < 0.32) {
    add(0.7, "Hey. Too clean. You like a little dirt.");
  }
  if ((v.has("clean-air") || v.has("no-air")) && s.air > 0.7) {
    add(s.air, "Hey. You can taste the air. You said you'd move.");
  }
  if ((v.has("parks") || v.has("bench")) && s.traffic > 0.62) {
    add(1.05, "Hey. You wanted a park. This is a lane.");
  }
  if (v.has("no-parks") && s.traffic < 0.28 && s.air < 0.36) {
    add(0.66, "Hey. Too many trees. You called parks slow streets.");
  }
  if ((v.has("bag-tight") || v.has("no-hands")) && s.theft > 0.65) {
    add(s.theft, "Hey. Hold the bag. Both hands.");
  }
  if (v.has("bag-loose") && s.theft < 0.3) {
    add(0.5, "Hey. Your bag will be bored. Nothing to socialize with.");
  }
  if (v.has("terrace") && s.night < 0.16 && s.traffic < 0.35) {
    add(1.05, "Hey. No terrace. No strangers. Just a hill.");
  }
  if (v.has("no-scooters") && s.traffic > 0.62) {
    add(s.traffic, "Hey. Scooters as a personality. You said no.");
  }

  lines.sort((a, b) => b.score - a.score);
  if (lines[0]) return lines[0].line;
  return you ? `Hey. Not your street. ${you}` : "Hey. Not your street. Keep dragging.";
}
