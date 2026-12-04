const AGENDA =
  "https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json";
const COURSES =
  "https://analisi.transparenciacatalunya.cat/resource/qv5z-dgk3.json";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function isLate(text) {
  const blob = `${text}`.toLowerCase();
  return /2[0-3]:|nit|noche|club|concert|dj|festa|bar /.test(blob);
}

function isCalm(text) {
  const blob = `${text}`.toLowerCase();
  return /bibliotec|curs|taller|exposic|lectura|museu|familiar|infantil/.test(blob);
}

function isOdd(text) {
  const blob = `${text}`.toLowerCase();
  return /circ|perform|experimental|dansa|poesia|cabaret|rar/.test(blob);
}

export async function loadWeek() {
  const start = todayIso();
  const agendaUrl = `${AGENDA}?$select=denominaci,espai,municipi,data_inici,horari,gratuita,tags_categor_es,tags_mbits,latitud,longitud&$where=data_inici >= '${start}T00:00:00.000'&$order=data_inici&$limit=120`;
  const courseUrl = `${COURSES}?$select=denominacio,nom_municipi,data_inici,modalitat,familia_professional&$where=data_inici >= '${start}' AND upper(nom_municipi) = 'BARCELONA'&$order=data_inici&$limit=40`;

  const [agendaRes, courseRes] = await Promise.all([
    fetch(agendaUrl),
    fetch(courseUrl),
  ]);
  if (!agendaRes.ok) throw new Error("agenda");
  const agenda = await agendaRes.json();
  const courses = courseRes.ok ? await courseRes.json() : [];

  const events = [];
  for (const row of agenda) {
    const lat = Number(row.latitud);
    const lng = Number(row.longitud);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < 41.3 || lat > 41.5 || lng < 2.05 || lng > 2.25) continue;
    const tags = `${row.tags_categor_es || ""} ${row.tags_mbits || ""} ${row.denominaci || ""}`;
    events.push({
      id: `a-${row.denominaci}-${row.data_inici}`,
      title: row.denominaci || "Something is on",
      place: row.espai || row.municipi || "Barcelona",
      when: formatWhen(row.data_inici, row.horari),
      lat,
      lng,
      free: String(row.gratuita).toLowerCase() === "true" || row.gratuita === true,
      late: isLate(`${row.horari} ${tags}`),
      calm: isCalm(tags),
      odd: isOdd(tags),
      kind: "agenda",
    });
  }

  for (const row of courses) {
    events.push({
      id: `c-${row.denominacio}-${row.data_inici}`,
      title: row.denominacio || "A free course",
      place: "Barcelona",
      when: formatWhen(row.data_inici, row.modalitat),
      lat: 41.387,
      lng: 2.17,
      free: true,
      late: false,
      calm: true,
      odd: false,
      kind: "course",
      citywide: true,
    });
  }

  return events;
}

function formatWhen(date, extra) {
  const day = date ? String(date).slice(0, 10) : "";
  const note = extra ? String(extra).replace(/<[^>]+>/g, "").slice(0, 80) : "";
  return [day, note].filter(Boolean).join(" · ");
}
