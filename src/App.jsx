import { useMemo, useState } from "react";
import { QUESTIONS, TRAITS } from "./questions.js";
import {
  captionFor,
  eventReason,
  percentile,
  rankBarris,
  rankEvents,
  scoreAnswers,
  twinFor,
} from "./match.js";
import { loadWeek } from "./events.js";
import { loadBarrioEvents, loadCity } from "./city.js";
import HoodScreen from "./HoodMap.jsx";

const TRAIT_META = Object.fromEntries(TRAITS.map((trait) => [trait.id, trait]));

export default function App() {
  const [screen, setScreen] = useState("intro");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventsNote, setEventsNote] = useState("");
  const [card, setCard] = useState(0);
  const [city, setCity] = useState(null);
  const [live, setLive] = useState(false);

  const profile = useMemo(
    () => (answers.length === QUESTIONS.length ? scoreAnswers(answers) : null),
    [answers]
  );
  const ranked = city || [];
  const winner = ranked[0];
  const picks = useMemo(() => {
    if (!winner || !profile) return [];
    const local = rankEvents(
      events.filter((event) => !event.citywide),
      winner,
      profile
    );
    const extra = events.filter((event) => event.citywide).slice(0, 2);
    return [...local, ...extra].slice(0, 3);
  }, [events, winner, profile]);

  function choose(option) {
    const next = [...answers, option];
    setAnswers(next);
    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
      return;
    }
    const profileNow = scoreAnswers(next);
    setScreen("map");
    setCity(null);
    setLive(false);
    setEvents([]);
    setEventsNote("");
    loadCity(profileNow)
      .then((rankedNow) => {
        setCity(rankedNow);
        setLive(true);
        return loadBarrioEvents(rankedNow[0].id).then((plans) => {
          if (plans.length) {
            setEvents(plans);
            setEventsNote("Plans in that neighborhood.");
            return;
          }
          return loadWeek().then((week) => {
            setEvents(week);
            setEventsNote(week.length ? "This week, from the public agenda." : "Quiet week.");
          });
        });
      })
      .catch(() => {
        setCity(rankBarris(profileNow));
        loadWeek()
          .then((week) => setEvents(week))
          .catch(() => setEventsNote("Quiet week."));
      });
  }

  function restart() {
    setScreen("intro");
    setStep(0);
    setAnswers([]);
    setEvents([]);
    setEventsNote("");
    setCard(0);
    setCity(null);
    setLive(false);
  }

  return (
    <main
      className={`app trait-${profile?.dominant || "earplugs"}${screen === "map" && winner ? " is-map" : ""}${screen === "quiz" ? " is-quiz" : ""}`}
    >
      {screen === "intro" && <Intro onStart={() => setScreen("quiz")} />}
      {screen === "quiz" && (
        <Quiz step={step} total={QUESTIONS.length} onChoose={choose} />
      )}
      {screen === "map" && !winner && (
        <section className="panel">
          <p className="kicker">Barcelona</p>
          <h1>Reading the neighborhoods.</h1>
        </section>
      )}
      {screen === "map" && winner && (
        <HoodScreen
          winner={winner}
          ranked={ranked}
          profile={profile}
          picks={picks}
          note={eventsNote}
          live={live}
          onWrapped={() => {
            setCard(0);
            setScreen("wrapped");
          }}
          onRestart={restart}
        />
      )}
      {screen === "wrapped" && winner && (
        <Wrapped
          card={card}
          setCard={setCard}
          winner={winner}
          profile={profile}
          picks={picks}
          answerCount={answers.length}
          onRestart={restart}
        />
      )}
    </main>
  );
}

function Intro({ onStart }) {
  return (
    <section className="panel intro">
      <p className="kicker">Barcelona</p>
      <h1>Where should you live?</h1>
      <p className="lede">
        Six questions. Then the map tells you where.
      </p>
      <button className="go" onClick={onStart}>
        Start
      </button>
    </section>
  );
}

function Quiz({ step, total, onChoose }) {
  const question = QUESTIONS[step];
  return (
    <section className="panel quiz" key={question.id}>
      <div className="progress" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={index <= step ? "on" : ""} />
        ))}
      </div>
      <p className="kicker">
        {step + 1} / {total}
      </p>
      <h1>{question.prompt}</h1>
      <div className="options">
        {question.options.map((option, index) => (
          <button
            key={option.text}
            style={{ animationDelay: `${80 + index * 70}ms` }}
            onClick={() => onChoose(option)}
          >
            {option.text}
          </button>
        ))}
      </div>
    </section>
  );
}

function Wrapped({ card, setCard, winner, profile, picks, answerCount, onRestart }) {
  const twin = twinFor(profile, winner, answerCount);
  const best = picks[0];
  const mix = Object.entries(profile.mix)
    .sort((a, b) => b[1] - a[1])
    .filter(([, value]) => value > 0)
    .slice(0, 3);
  const cards = [
    {
      kicker: "Your mix",
      title: mix.map(([trait, value]) => `${value}% ${TRAIT_META[trait].label}`).join(". ") + ".",
      body: TRAIT_META[profile.dominant].line,
    },
    {
      kicker: winner.name,
      title: `Louder at night than ${percentile(winner, "night")}% of Barcelona, and traffic sits at ${percentile(winner, "traffic")}%.`,
      body:
        profile.weights.theft === 2
          ? "You refused to negotiate with your bag. This district is the compromise."
          : "The street numbers come from the noise map, the nearest air, and the district police area.",
    },
    {
      kicker: "Your secret twin",
      title: twin.line,
      body: "They are not a real person. They are you, with a door already.",
    },
    {
      kicker: "Their week",
      title: best
        ? `${twin.name} is going to ${best.title}.`
        : `${twin.name} has a quiet week and is not apologizing.`,
      body: best
        ? `${best.place}. ${eventReason(best, profile)}`
        : "The public agenda had nothing in range. The twin is reading at home.",
    },
    {
      kicker: "The one you'd both attend",
      title: best ? best.title : winner.name,
      body: best
        ? `${winner.name} · ${best.place}`
        : captionFor(winner, winner, profile),
    },
  ];
  const current = cards[card];
  const last = card === cards.length - 1;

  return (
    <section className="panel wrapped" onClick={() => !last && setCard(card + 1)}>
      <p className="kicker">
        {current.kicker} · {card + 1}/{cards.length}
      </p>
      <h1>{current.title}</h1>
      <p className="lede">{current.body}</p>
      <div className={`mascot ${profile.dominant}`} aria-hidden="true" />
      {last ? (
        <div className="row">
          <button
            className="go"
            onClick={(event) => {
              event.stopPropagation();
              onRestart();
            }}
          >
            Ask me again
          </button>
        </div>
      ) : (
        <p className="fine">Tap for the next card.</p>
      )}
    </section>
  );
}
