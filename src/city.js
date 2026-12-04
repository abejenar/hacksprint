import { learn } from "./model.js";
import { rankBarris } from "./match.js";

function unit(values, value) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return 0;
  return (value - min) / (max - min);
}

function perThousand(count, population) {
  return ((count || 0) / (population || 1)) * 1000;
}

function shape(records) {
  const rows = records.map((row) => {
    const population = row.population || 1;
    return {
      id: String(row.codi_barri),
      name: row.nom_barri,
      district: row.nom_districte,
      lat: row.centroid_lat,
      lng: row.centroid_lng,
      income: row.income_eur,
      rent: row.rent_eur_month,
      tourists: perThousand(row.huts_count, population),
      night: perThousand(row.venues_nightlife, population),
      nightlife: row.venues_nightlife || 0,
      traffic: row.noise_db || 0,
      airRaw: row.no2_ugm3 || 0,
      theftRaw: perThousand(row.incidents_total, population),
      parks: row.parks_count || 0,
      population,
      db: {
        income_eur: row.income_eur,
        rent_eur_month: row.rent_eur_month,
        noise_db: row.noise_db,
        no2_ugm3: row.no2_ugm3,
        incidents_total: row.incidents_total,
        huts_count: row.huts_count,
        venues_nightlife: row.venues_nightlife,
        venues_active: row.venues_active,
        parks_count: row.parks_count,
        park_trees_count: row.park_trees_count,
        cultural_events: row.cultural_events,
        transit_stations: row.transit_stations,
        population: row.population,
        avg_age: row.avg_age,
        pct_under_15: row.pct_under_15,
        pct_young_20_34: row.pct_young_20_34,
        pct_senior_65_plus: row.pct_senior_65_plus,
        venues_food_drink: row.venues_food_drink,
        top_event_types: row.top_event_types || [],
        score: row.score,
        rank: row.rank,
        score_price: row.score_price,
        score_pollution: row.score_pollution,
        score_noise: row.score_noise,
        score_safety: row.score_safety,
        score_transit: row.score_transit,
        score_green: row.score_green,
        score_culture: row.score_culture,
        score_venues: row.score_venues,
      },
    };
  });

  const money = rows.map((row) => row.income);
  const tourist = rows.map((row) => row.tourists);
  const night = rows.map((row) => row.night);
  const traffic = rows.map((row) => row.traffic);
  const air = rows.map((row) => row.airRaw);
  const theft = rows.map((row) => row.theftRaw);

  return rows.map((row) => ({
    ...row,
    scores: {
      money: unit(money, row.income),
      tourist: unit(tourist, row.tourists),
      night: unit(night, row.night),
      traffic: unit(traffic, row.traffic),
      air: unit(air, row.airRaw),
      theft: unit(theft, row.theftRaw),
    },
  }));
}

export async function loadCity(profile) {
  const response = await fetch("/api/recommend?year=2024");
  if (!response.ok) throw new Error("The local model did not answer.");
  const data = await response.json();
  const shaped = shape(data.rankings || []);
  learn(shaped);
  return rankBarris(profile, shaped);
}

export async function loadBarrioEvents(codi) {
  const response = await fetch(`/api/barrios/${codi}/events?limit=10`);
  if (!response.ok) return [];
  const data = await response.json();
  const today = data.today || new Date().toISOString().slice(0, 10);
  const mapped = (data.events || []).map((event) => {
    const refDate = (event.end_date || event.start_date || "").trim();
    const isUpcoming =
      typeof event.is_upcoming === "boolean"
        ? event.is_upcoming
        : Boolean(refDate && refDate >= today);
    return {
      id: event.id,
      title: event.title,
      place: event.venue || event.address || "",
      venue: event.venue || "",
      address: event.address || "",
      when: event.start_date || "",
      end: event.end_date || "",
      category: event.category || "",
      price: event.price || "",
      free: event.is_free === 1 || event.is_free === true,
      url: event.url || "",
      isUpcoming,
    };
  });
  const upcoming = mapped
    .filter((e) => e.isUpcoming)
    .sort((a, b) => (a.when || "9999-99-99").localeCompare(b.when || "9999-99-99"));
  const past = mapped
    .filter((e) => !e.isUpcoming)
    .sort((a, b) => (b.when || "").localeCompare(a.when || ""));
  return [...upcoming, ...past];
}
