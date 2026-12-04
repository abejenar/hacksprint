export const QUESTIONS = [
  {
    id: "who",
    kicker: "The move",
    prompt: "Who's moving in with the bad decisions?",
    options: [
      {
        text: "Just me. The decisions packed themselves.",
        traits: { pigeon: 1, nightbus: 1 },
        tolerance: { night: 0.62, theft: 0.55 },
      },
      {
        text: "Family. They packed the Tupperware.",
        traits: { earplugs: 2, pocket: 1 },
        tolerance: { night: 0.12, traffic: 0.22, theft: 0.18 },
      },
      {
        text: "A pet. I am the employee.",
        traits: { earplugs: 1, pigeon: 1 },
        tolerance: { traffic: 0.2, air: 0.28, night: 0.3 },
      },
    ],
  },
  {
    id: "party",
    kicker: "Friday",
    prompt: "Friday. Be honest.",
    options: [
      {
        text: "I am the party. Send the pin.",
        traits: { nightbus: 3 },
        tolerance: { night: 0.95 },
      },
      {
        text: "Two drinks. Then I ghost myself.",
        traits: { nightbus: 1, pigeon: 1 },
        tolerance: { night: 0.55 },
      },
      {
        text: "Home. The group chat can suffer.",
        traits: { earplugs: 2 },
        tolerance: { night: 0.08 },
      },
    ],
  },
  {
    id: "hang",
    kicker: "Hang",
    prompt: "Where does your evening actually happen?",
    options: [
      {
        text: "A terrace. I'll befriend a stranger's dog.",
        traits: { nightbus: 2 },
        tolerance: { night: 0.8, traffic: 0.6 },
      },
      {
        text: "A bench. One friend. Maybe a pigeon.",
        traits: { earplugs: 2 },
        tolerance: { traffic: 0.18, air: 0.25, night: 0.28 },
      },
      {
        text: "The couch. It has tenure.",
        traits: { earplugs: 1, pigeon: 1 },
        tolerance: { night: 0.15, traffic: 0.3 },
      },
    ],
  },
  {
    id: "air",
    kicker: "The air",
    prompt: "The air. No lying.",
    options: [
      {
        text: "A little dirt. It's seasoning.",
        traits: { pigeon: 2 },
        tolerance: { air: 0.95 },
      },
      {
        text: "Fine until my tongue files a complaint.",
        traits: { pigeon: 1 },
        tolerance: { air: 0.5 },
      },
      {
        text: "If I can chew it, I change postal codes.",
        traits: { earplugs: 2 },
        tolerance: { air: 0.08 },
      },
    ],
  },
  {
    id: "quiet",
    kicker: "The street",
    prompt: "How quiet is too alive?",
    options: [
      {
        text: "So quiet my keys can judge me.",
        traits: { earplugs: 3 },
        tolerance: { night: 0.05, traffic: 0.08 },
      },
      {
        text: "Calm, plus a bakery that knows too much.",
        traits: { earplugs: 1, pigeon: 1 },
        tolerance: { night: 0.35, traffic: 0.4 },
      },
      {
        text: "Loud. Silence feels like a setup.",
        traits: { nightbus: 2 },
        tolerance: { night: 0.9, traffic: 0.85 },
      },
    ],
  },
  {
    id: "parks",
    kicker: "Outside",
    prompt: "Parks. What's the deal?",
    options: [
      {
        text: "Daily. The dog signed a contract.",
        traits: { earplugs: 2 },
        tolerance: { traffic: 0.12, air: 0.2 },
      },
      {
        text: "If I trip over one, lovely.",
        traits: { pigeon: 1 },
        tolerance: { traffic: 0.5, air: 0.5 },
      },
      {
        text: "Parks are streets that gave up.",
        traits: { nightbus: 1, pigeon: 1 },
        tolerance: { traffic: 0.75, air: 0.7 },
      },
    ],
  },
];

export const TRAITS = [
  {
    id: "earplugs",
    label: "Earplugs",
    line: "Quiet street. You came here to hear yourself think.",
  },
  {
    id: "nightbus",
    label: "Night bus",
    line: "You want the street awake when you get home.",
  },
  {
    id: "pocket",
    label: "Pocket",
    line: "Your bag does not go on adventures without you.",
  },
  {
    id: "pigeon",
    label: "Pigeon",
    line: "Noise and bad air are just weather.",
  },
];

export const TWIN_NAMES = {
  earplugs: ["Nina", "Pau", "Clara"],
  nightbus: ["Roc", "Júlia", "Leo"],
  pocket: ["Marta", "Andreu", "Laia"],
  pigeon: ["Pol", "Ona", "Nil"],
};
