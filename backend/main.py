"""
Pamtomaca — FastAPI Backend
Serves Barcelona neighborhood GeoJSON, metrics from local SQLite (both historical 2018–2024
and current extra dimensions: culture, transit, green areas, ground-floor venues),
and a weighted neighborhood recommendation engine.
"""

import json
import sqlite3
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = ROOT_DIR / "data" / "pamtomaca.db"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

app = FastAPI(
    title="Pamtomaca BCN — Recomendador de Barrios",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn() -> sqlite3.Connection:
    if not DB_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="Base de datos local no encontrada. Ejecuta primero: python backend/ingest.py",
        )
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _has_extras_table(conn: sqlite3.Connection) -> bool:
    row = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='barrio_extras_current'"
    ).fetchone()
    return row is not None


def _has_events_table(conn: sqlite3.Connection) -> bool:
    row = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='barrio_events'"
    ).fetchone()
    return row is not None


def _norm_inverse(val: float, vmin: float, vmax: float) -> float:
    """Lower raw value = higher score (0..100)."""
    if vmax <= vmin:
        return 50.0
    ratio = (val - vmin) / (vmax - vmin)
    return round(max(0.0, min(100.0, (1.0 - ratio) * 100.0)), 1)


def _norm_direct(val: float, vmin: float, vmax: float) -> float:
    """Higher raw value = higher score (0..100)."""
    if vmax <= vmin:
        return 50.0
    ratio = (val - vmin) / (vmax - vmin)
    return round(max(0.0, min(100.0, ratio * 100.0)), 1)


def _enrich_row(row_dict: dict) -> dict:
    raw_types = row_dict.get("top_event_types")
    if isinstance(raw_types, str):
        try:
            row_dict["top_event_types"] = json.loads(raw_types)
        except json.JSONDecodeError:
            row_dict["top_event_types"] = []
    elif raw_types is None:
        row_dict["top_event_types"] = []

    for col in (
        "cultural_events",
        "transit_stations",
        "parks_count",
        "park_trees_count",
        "venues_total",
        "venues_active",
        "venues_food_drink",
        "venues_nightlife",
        "population",
    ):
        if row_dict.get(col) is None:
            row_dict[col] = 0
    for col, default_v in (
        ("avg_age", 44.0),
        ("pct_under_15", 0.0),
        ("pct_young_20_34", 0.0),
        ("pct_senior_65_plus", 0.0),
    ):
        if row_dict.get(col) is None:
            row_dict[col] = default_v
    return row_dict


@app.get("/api/health")
def health():
    return {"status": "ok", "db_exists": DB_PATH.exists()}


@app.get("/api/meta")
def get_meta():
    conn = get_conn()
    try:
        meta_rows = dict(conn.execute("SELECT key, value FROM metadata").fetchall())
        years = json.loads(meta_rows.get("years", "[2018,2019,2020,2021,2022,2023,2024]"))
        sources = json.loads(meta_rows.get("sources", "[]"))

        bounds = dict(
            conn.execute(
                """
                SELECT
                    MIN(rent_eur_month) AS rent_min, MAX(rent_eur_month) AS rent_max,
                    MIN(no2_ugm3) AS no2_min, MAX(no2_ugm3) AS no2_max,
                    MIN(noise_db) AS noise_min, MAX(noise_db) AS noise_max,
                    MIN(incidents_total) AS inc_min, MAX(incidents_total) AS inc_max,
                    MIN(incidents_security) AS sec_min, MAX(incidents_security) AS sec_max,
                    MIN(huts_count) AS huts_min, MAX(huts_count) AS huts_max,
                    MIN(income_eur) AS income_min, MAX(income_eur) AS income_max
                FROM barrio_metrics_yearly
                """
            ).fetchone()
        )

        if _has_extras_table(conn):
            extra_bounds = dict(
                conn.execute(
                    """
                    SELECT
                        MIN(cultural_events) AS cultural_min, MAX(cultural_events) AS cultural_max,
                        MIN(transit_stations) AS transit_min, MAX(transit_stations) AS transit_max,
                        MIN(parks_count) AS parks_min, MAX(parks_count) AS parks_max,
                        MIN(park_trees_count) AS trees_min, MAX(park_trees_count) AS trees_max,
                        MIN(venues_active) AS venues_min, MAX(venues_active) AS venues_max,
                        MIN(venues_food_drink) AS food_min, MAX(venues_food_drink) AS food_max,
                        MIN(avg_age) AS age_min, MAX(avg_age) AS age_max,
                        MIN(population) AS pop_min, MAX(population) AS pop_max
                    FROM barrio_extras_current
                    """
                ).fetchone()
            )
            bounds.update(extra_bounds)

        city_avg_rows = conn.execute(
            """
            SELECT
                year,
                ROUND(AVG(rent_eur_month), 0) AS rent_eur_month,
                ROUND(AVG(no2_ugm3), 1) AS no2_ugm3,
                ROUND(AVG(noise_db), 1) AS noise_db,
                ROUND(AVG(incidents_total), 0) AS incidents_total,
                ROUND(AVG(incidents_security), 0) AS incidents_security,
                ROUND(AVG(income_eur), 0) AS income_eur
            FROM barrio_metrics_yearly
            GROUP BY year
            ORDER BY year
            """
        ).fetchall()

        return {
            "updated_at": meta_rows.get("updated_at"),
            "extras_updated_at": meta_rows.get("extras_updated_at"),
            "years": years,
            "barrios_count": int(meta_rows.get("barrios_count", 73)),
            "sources": sources,
            "bounds": bounds,
            "city_averages": [dict(r) for r in city_avg_rows],
        }
    finally:
        conn.close()


@app.get("/api/barrios/geojson")
def get_barrios_geojson():
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT codi_barri, nom_barri, codi_districte, nom_districte,
                   centroid_lat, centroid_lng, geojson_geometry
            FROM barrios
            ORDER BY codi_barri
            """
        ).fetchall()
        features = []
        for r in rows:
            features.append(
                {
                    "type": "Feature",
                    "id": r["codi_barri"],
                    "properties": {
                        "codi_barri": r["codi_barri"],
                        "nom_barri": r["nom_barri"],
                        "codi_districte": r["codi_districte"],
                        "nom_districte": r["nom_districte"],
                        "centroid_lat": r["centroid_lat"],
                        "centroid_lng": r["centroid_lng"],
                    },
                    "geometry": json.loads(r["geojson_geometry"]),
                }
            )
        return {"type": "FeatureCollection", "features": features}
    finally:
        conn.close()


@app.get("/api/metrics/all")
def get_all_metrics():
    """Returns all 73 barrios x all years joined with current extra dimensions."""
    conn = get_conn()
    try:
        if _has_extras_table(conn):
            rows = conn.execute(
                """
                SELECT m.*, b.nom_barri, b.nom_districte, b.codi_districte,
                       e.cultural_events, e.top_event_types, e.transit_stations,
                       e.parks_count, e.park_trees_count,
                       e.venues_total, e.venues_active, e.venues_food_drink, e.venues_nightlife,
                       e.population, e.avg_age, e.pct_under_15, e.pct_young_20_34, e.pct_senior_65_plus
                FROM barrio_metrics_yearly m
                JOIN barrios b ON b.codi_barri = m.codi_barri
                LEFT JOIN barrio_extras_current e ON e.codi_barri = m.codi_barri
                ORDER BY m.year, m.codi_barri
                """
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT m.*, b.nom_barri, b.nom_districte, b.codi_districte
                FROM barrio_metrics_yearly m
                JOIN barrios b ON b.codi_barri = m.codi_barri
                ORDER BY m.year, m.codi_barri
                """
            ).fetchall()

        by_year = {}
        for r in rows:
            d = _enrich_row(dict(r))
            y = str(d["year"])
            if y not in by_year:
                by_year[y] = {}
            by_year[y][str(d["codi_barri"])] = d
        return {"by_year": by_year}
    finally:
        conn.close()


@app.get("/api/recommend")
def recommend(
    year: int = Query(2024, ge=2018, le=2025),
    w_price: float = Query(25.0, ge=0, le=100),
    w_pollution: float = Query(15.0, ge=0, le=100),
    w_noise: float = Query(15.0, ge=0, le=100),
    w_safety: float = Query(15.0, ge=0, le=100),
    w_transit: float = Query(10.0, ge=0, le=100),
    w_green: float = Query(10.0, ge=0, le=100),
    w_culture: float = Query(5.0, ge=0, le=100),
    w_venues: float = Query(5.0, ge=0, le=100),
    max_rent: Optional[float] = Query(None, ge=400, le=5000),
    districte: Optional[str] = Query(None),
):
    conn = get_conn()
    try:
        has_extras = _has_extras_table(conn)
        if has_extras:
            rows = conn.execute(
                """
                SELECT m.*, b.nom_barri, b.nom_districte, b.codi_districte,
                       b.centroid_lat, b.centroid_lng,
                       e.cultural_events, e.top_event_types, e.transit_stations,
                       e.parks_count, e.park_trees_count,
                       e.venues_total, e.venues_active, e.venues_food_drink, e.venues_nightlife,
                       e.population, e.avg_age, e.pct_under_15, e.pct_young_20_34, e.pct_senior_65_plus
                FROM barrio_metrics_yearly m
                JOIN barrios b ON b.codi_barri = m.codi_barri
                LEFT JOIN barrio_extras_current e ON e.codi_barri = m.codi_barri
                WHERE m.year = ?
                ORDER BY m.codi_barri
                """,
                (year,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT m.*, b.nom_barri, b.nom_districte, b.codi_districte,
                       b.centroid_lat, b.centroid_lng
                FROM barrio_metrics_yearly m
                JOIN barrios b ON b.codi_barri = m.codi_barri
                WHERE m.year = ?
                ORDER BY m.codi_barri
                """,
                (year,),
            ).fetchall()

        if not rows:
            raise HTTPException(status_code=404, detail=f"No hay datos para el año {year}")

        records = [_enrich_row(dict(r)) for r in rows]

        bounds = dict(
            conn.execute(
                """
                SELECT
                    MIN(rent_eur_month) AS rent_min, MAX(rent_eur_month) AS rent_max,
                    MIN(no2_ugm3) AS no2_min, MAX(no2_ugm3) AS no2_max,
                    MIN(noise_db) AS noise_min, MAX(noise_db) AS noise_max,
                    MIN(incidents_total) AS inc_min, MAX(incidents_total) AS inc_max
                FROM barrio_metrics_yearly
                """
            ).fetchone()
        )
        if has_extras:
            bounds.update(
                dict(
                    conn.execute(
                        """
                        SELECT
                            MIN(cultural_events) AS cultural_min, MAX(cultural_events) AS cultural_max,
                            MIN(transit_stations) AS transit_min, MAX(transit_stations) AS transit_max,
                            MIN(park_trees_count) AS trees_min, MAX(park_trees_count) AS trees_max,
                            MIN(venues_active) AS venues_min, MAX(venues_active) AS venues_max
                        FROM barrio_extras_current
                        """
                    ).fetchone()
                )
            )

        weights_raw = [w_price, w_pollution, w_noise, w_safety, w_transit, w_green, w_culture, w_venues]
        total_w = sum(weights_raw)
        if total_w <= 0:
            wp = wpo = wn = ws = wt = wg = wc = wv = 1.0 / 8.0
        else:
            wp, wpo, wn, ws, wt, wg, wc, wv = [w / total_w for w in weights_raw]

        scored = []
        for rec in records:
            s_price = _norm_inverse(rec["rent_eur_month"] or 1100, bounds["rent_min"], bounds["rent_max"])
            s_poll = _norm_inverse(rec["no2_ugm3"] or 30, bounds["no2_min"], bounds["no2_max"])
            s_noise = _norm_inverse(rec["noise_db"] or 58, bounds["noise_min"], bounds["noise_max"])
            s_safety = _norm_inverse(rec["incidents_total"] or 1500, bounds["inc_min"], bounds["inc_max"])
            s_transit = _norm_direct(rec["transit_stations"], bounds.get("transit_min", 0), bounds.get("transit_max", 20))
            s_green = _norm_direct(rec["park_trees_count"], bounds.get("trees_min", 0), bounds.get("trees_max", 5000))
            s_culture = _norm_direct(rec["cultural_events"], bounds.get("cultural_min", 0), bounds.get("cultural_max", 500))
            s_venues = _norm_direct(rec["venues_active"], bounds.get("venues_min", 0), bounds.get("venues_max", 2500))

            score = round(
                wp * s_price
                + wpo * s_poll
                + wn * s_noise
                + ws * s_safety
                + wt * s_transit
                + wg * s_green
                + wc * s_culture
                + wv * s_venues,
                1,
            )
            over_budget = bool(max_rent is not None and (rec["rent_eur_month"] or 0) > max_rent)
            matches_district = bool(not districte or rec["nom_districte"] == districte)

            scored.append(
                {
                    **rec,
                    "score": score,
                    "score_price": s_price,
                    "score_pollution": s_poll,
                    "score_noise": s_noise,
                    "score_safety": s_safety,
                    "score_transit": s_transit,
                    "score_green": s_green,
                    "score_culture": s_culture,
                    "score_venues": s_venues,
                    "over_budget": over_budget,
                    "eligible": (not over_budget) and matches_district,
                }
            )

        scored.sort(key=lambda x: (not x["eligible"], -x["score"]))
        for idx, item in enumerate(scored, start=1):
            item["rank"] = idx

        return {
            "year": year,
            "rankings": scored,
        }
    finally:
        conn.close()


@app.get("/api/barrios/{codi_barri}/history")
def get_barrio_history(codi_barri: int):
    conn = get_conn()
    try:
        barrio = conn.execute(
            "SELECT codi_barri, nom_barri, codi_districte, nom_districte, centroid_lat, centroid_lng FROM barrios WHERE codi_barri = ?",
            (codi_barri,),
        ).fetchone()
        if not barrio:
            raise HTTPException(status_code=404, detail="Barrio no encontrado")

        series = conn.execute(
            """
            SELECT * FROM barrio_metrics_yearly
            WHERE codi_barri = ?
            ORDER BY year
            """,
            (codi_barri,),
        ).fetchall()

        city_avg = conn.execute(
            """
            SELECT
                year,
                ROUND(AVG(rent_eur_month), 0) AS city_rent,
                ROUND(AVG(no2_ugm3), 1) AS city_no2,
                ROUND(AVG(noise_db), 1) AS city_noise,
                ROUND(AVG(incidents_total), 0) AS city_incidents
            FROM barrio_metrics_yearly
            GROUP BY year
            ORDER BY year
            """
        ).fetchall()
        city_map = {r["year"]: dict(r) for r in city_avg}

        extras = None
        if _has_extras_table(conn):
            erow = conn.execute(
                "SELECT * FROM barrio_extras_current WHERE codi_barri = ?", (codi_barri,)
            ).fetchone()
            if erow:
                extras = _enrich_row(dict(erow))

        history = []
        for r in series:
            d = dict(r)
            c = city_map.get(r["year"], {})
            d.update(c)
            history.append(d)

        return {
            "barrio": dict(barrio),
            "extras": extras,
            "history": history,
        }
    finally:
        conn.close()


@app.get("/api/barrios/{codi_barri}/events")
def get_barrio_events(codi_barri: int, limit: int = Query(10, ge=1, le=30)):
    conn = get_conn()
    try:
        if not _has_events_table(conn):
            return {"codi_barri": codi_barri, "events": []}
        today = date.today().isoformat()
        rows = conn.execute(
            """
            SELECT id, title, start_date, end_date, price, is_free, venue, address, category, url
            FROM barrio_events
            WHERE codi_barri = ?
            """,
            (codi_barri,),
        ).fetchall()

        upcoming = []
        past = []
        for r in rows:
            ev = dict(r)
            ref_date = (ev.get("end_date") or ev.get("start_date") or "").strip()
            if ref_date and ref_date >= today:
                ev["is_upcoming"] = True
                upcoming.append(ev)
            else:
                ev["is_upcoming"] = False
                past.append(ev)

        upcoming.sort(key=lambda e: e.get("start_date") or "9999-99-99")
        past.sort(key=lambda e: e.get("start_date") or "", reverse=True)
        ordered = (upcoming + past)[:limit]
        return {
            "codi_barri": codi_barri,
            "today": today,
            "events": ordered,
        }
    finally:
        conn.close()


# Serve built frontend bundle when available (single-command hackathon demo mode)
if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/logo-idealisto.svg")
def serve_logo():
    logo_file = FRONTEND_DIST / "logo-idealisto.svg"
    if logo_file.exists():
        return FileResponse(logo_file, media_type="image/svg+xml")
    raise HTTPException(status_code=404, detail="Logo not found")


@app.get("/")
def serve_index():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"message": "Pamtomaca API activa. Arranca el frontend en frontend/ con npm run dev."}
