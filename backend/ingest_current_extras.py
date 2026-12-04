"""
Pamtomaca — Incremental ETL for Current Extra Dimensions
Adds 4 current datasets into `barrio_extras_current` inside `data/pamtomaca.db`
WITHOUT modifying or deleting existing historical tables (`barrio_metrics_yearly`).

Dimensions added:
1. Agenda Cultural (Barcelona) — Generalitat Socrata `rhpv-yr4f`
2. Transporte público — Open Data BCN `transports`
3. Zonas verdes — Open Data BCN `culturailleure-parcsjardins` + `arbrat-parcs`
4. Censo de locales en planta baja (2024) — Open Data BCN `cens-locals-planta-baixa-act-economica`
"""

import csv
import io
import json
import sqlite3
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = ROOT_DIR / "data" / "pamtomaca.db"
SSL_CTX = ssl._create_unverified_context()


def fetch_bytes(url: str, timeout: int = 90, retries: int = 4) -> bytes:
    last_err = None
    for attempt in range(retries):
        try:
            if attempt > 0:
                time.sleep(2.0 * attempt)
            else:
                time.sleep(0.3)
            req = urllib.request.Request(url, headers={"User-Agent": "PamtomacaHackathon/1.0"})
            with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
                return resp.read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as e:
            last_err = e
            if isinstance(e, urllib.error.HTTPError) and e.code not in (429, 500, 502, 503, 504):
                raise
    raise last_err


def decode_text(raw: bytes) -> str:
    if raw.startswith(b"\xff\xfe") or raw.startswith(b"\xfe\xff"):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("latin-1")


def fetch_csv_rows(url: str, timeout: int = 90):
    text = decode_text(fetch_bytes(url, timeout=timeout))
    first_line = text.splitlines()[0] if text else ""
    delim = ";" if first_line.count(";") > first_line.count(",") else ","
    return list(csv.DictReader(io.StringIO(text), delimiter=delim))


def fetch_json(url: str, timeout: int = 60):
    return json.loads(decode_text(fetch_bytes(url, timeout=timeout)))


def safe_int(val):
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        return int(float(s.replace(",", ".")))
    except ValueError:
        return None


def safe_float(val):
    if val is None:
        return None
    s = str(val).strip().replace(",", ".")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


# Pure-Python point-in-polygon on WGS84 barrio polygons already in SQLite
def _extract_outer_rings(geojson_geom):
    if geojson_geom["type"] == "Polygon":
        return [geojson_geom["coordinates"][0]]
    elif geojson_geom["type"] == "MultiPolygon":
        return [poly[0] for poly in geojson_geom["coordinates"]]
    return []


def _ring_bbox(ring):
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return (min(xs), min(ys), max(xs), max(ys))


def _point_in_ring(lng: float, lat: float, ring) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lng < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def load_barrio_polygons_wgs84(conn: sqlite3.Connection):
    rows = conn.execute("SELECT codi_barri, geojson_geometry FROM barrios").fetchall()
    polys = {}
    for cb, geom_str in rows:
        geom = json.loads(geom_str)
        rings = _extract_outer_rings(geom)
        polys[cb] = [(r, _ring_bbox(r)) for r in rings]
    return polys


def locate_barrio_wgs84(lng: float, lat: float, polys):
    for cb, ring_list in polys.items():
        for ring, (minx, miny, maxx, maxy) in ring_list:
            if minx <= lng <= maxx and miny <= lat <= maxy:
                if _point_in_ring(lng, lat, ring):
                    return cb
    return None


# ---------------------------------------------------------------------------
# 1. Agenda Cultural (Barcelona)
# ---------------------------------------------------------------------------

CATEGORY_LABELS = {
    "concerts": "Conciertos",
    "musica": "Música",
    "teatre": "Teatro",
    "exposicions": "Exposiciones",
    "conferencies": "Conferencias",
    "infantil": "Infantil / Familiar",
    "dansa": "Danza",
    "cinema": "Cine",
    "festivals-i-mostres": "Festivales",
    "arts-visuals": "Artes visuales",
    "rutes-i-visites": "Rutas y visitas",
    "cursos-i-tallers": "Talleres",
    "festes": "Fiestas populares",
    "llibres-i-lletres": "Literatura",
    "circ": "Circo",
    "fires-i-mercats": "Ferias y mercados",
}


def load_agenda_cultural(polys):
    print("[1/4] Downloading Agenda Cultural de Barcelona (Generalitat Socrata)...")
    where = urllib.parse.quote(
        "comarca_i_municipi='agenda:ubicacions/barcelona/barcelones/barcelona' AND data_inici >= '2024-01-01T00:00:00.000'"
    )
    select = urllib.parse.quote(
        "denominaci,latitud,longitud,tags_categor_es,data_inici,data_fi,entrades,gratuita,espai,adre_a,url,enlla_os,linkbotoentrades"
    )
    url = f"https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?$select={select}&$where={where}&$order=data_inici%20DESC&$limit=25000"
    rows = fetch_json(url)
    print(f"      Fetched {len(rows)} Barcelona cultural events (2024+)")

    counts = defaultdict(int)
    cat_counters = defaultdict(Counter)
    events_by_barri = defaultdict(list)
    coord_cache = {}

    for row in rows:
        lat = safe_float(row.get("latitud"))
        lng = safe_float(row.get("longitud"))
        if lat is None or lng is None:
            continue
        key = (round(lng, 4), round(lat, 4))
        if key in coord_cache:
            cb = coord_cache[key]
        else:
            cb = locate_barrio_wgs84(lng, lat, polys)
            coord_cache[key] = cb
        if cb is None:
            continue
        counts[cb] += 1
        raw_tags = row.get("tags_categor_es") or ""
        first_cat = ""
        for tag in raw_tags.split(","):
            slug = tag.strip().split("/")[-1]
            if slug:
                label = CATEGORY_LABELS.get(slug, slug.replace("-", " ").capitalize())
                if not first_cat:
                    first_cat = label
                cat_counters[cb][label] += 1

        title = (row.get("denominaci") or "").strip()
        if title:
            start_d = (row.get("data_inici") or "")[:10]
            end_d = (row.get("data_fi") or "")[:10]
            raw_price = (row.get("entrades") or "").strip()
            grat = str(row.get("gratuita") or "").strip().lower()
            is_free = 1 if (grat in ("1", "true", "si", "sí") or "gratu" in raw_price.lower()) else 0
            price_short = raw_price[:90] + ("…" if len(raw_price) > 90 else "")
            if not price_short and is_free:
                price_short = "Gratuït"

            raw_url = (row.get("linkbotoentrades") or row.get("url") or row.get("enlla_os") or "").strip()
            event_url = raw_url.split(",")[0].strip() if raw_url else ""
            if event_url and not event_url.startswith("http"):
                event_url = ""

            events_by_barri[cb].append(
                {
                    "codi_barri": cb,
                    "title": title,
                    "start_date": start_d,
                    "end_date": end_d,
                    "price": price_short,
                    "is_free": is_free,
                    "venue": (row.get("espai") or "").strip(),
                    "address": (row.get("adre_a") or "").strip(),
                    "category": first_cat or "Cultura",
                    "url": event_url,
                }
            )

    top_types = {
        cb: [{"category": cat, "count": cnt} for cat, cnt in counter.most_common(4)]
        for cb, counter in cat_counters.items()
    }
    print(f"      Mapped {sum(counts.values())} events across {len(counts)} barrios.")
    return counts, top_types, events_by_barri


# ---------------------------------------------------------------------------
# 2. Transporte público (Metro, FGC, Tram, Renfe)
# ---------------------------------------------------------------------------

def load_transports():
    print("[2/4] Downloading Public Transport stations (Open Data BCN)...")
    url = "https://opendata-ajuntament.barcelona.cat/data/dataset/e0c34739-823f-470d-8045-e10f28e80f2d/resource/e07dec0d-4aeb-40f3-b987-e1f35e088ce2/download"
    rows = fetch_csv_rows(url)
    counts = defaultdict(int)
    for row in rows:
        cb = safe_int(row.get("BARRI") or row.get("Codi_Barri"))
        if cb and 1 <= cb <= 73:
            counts[cb] += 1
    print(f"      Mapped {sum(counts.values())} transit access points across {len(counts)} barrios.")
    return counts


# ---------------------------------------------------------------------------
# 3. Zonas verdes (Parcs i Jardins + Arbrat Parcs)
# ---------------------------------------------------------------------------

def load_green_areas():
    print("[3/4] Downloading Green Areas (Parcs i Jardins + Park Trees)...")
    parks_url = "https://opendata-ajuntament.barcelona.cat/data/dataset/5d43ed16-f93a-442f-8853-4bf2191b2d39/resource/b64d32a8-aea5-47a8-9826-479b211f5d46/download"
    park_rows = fetch_csv_rows(parks_url)
    parks_count = defaultdict(int)
    for row in park_rows:
        cb = safe_int(row.get("addresses_neighborhood_id"))
        if cb and 1 <= cb <= 73:
            parks_count[cb] += 1

    trees_url = "https://opendata-ajuntament.barcelona.cat/data/dataset/99ce00b1-36ab-4e06-b1bc-c60c5f7a811d/resource/23076aaa-4f0e-4045-b4e5-61d5e651b5a6/download"
    tree_rows = fetch_csv_rows(trees_url)
    trees_count = defaultdict(int)
    for row in tree_rows:
        cb = safe_int(row.get("codi_barri"))
        if cb and 1 <= cb <= 73:
            trees_count[cb] += 1

    print(
        f"      Mapped {sum(parks_count.values())} parks ({len(parks_count)} barrios) "
        f"and {sum(trees_count.values())} park trees ({len(trees_count)} barrios)."
    )
    return parks_count, trees_count


# ---------------------------------------------------------------------------
# 4. Censo de locales en planta baja (2024)
# ---------------------------------------------------------------------------

def load_censo_locales():
    print("[4/4] Downloading Censo de Locales en Planta Baja 2024 (Open Data BCN)...")
    url = (
        "https://opendata-ajuntament.barcelona.cat/data/dataset/"
        "fe177673-0f83-42e7-b35a-ddea901be8bc/resource/"
        "38babeec-5c47-43d3-84e7-b13a4b89004f/download/"
        "241021_censcomercialbcn_opendata_2024_v5.csv"
    )
    rows = fetch_csv_rows(url, timeout=120)
    stats = defaultdict(lambda: {"total": 0, "active": 0, "food_drink": 0, "nightlife": 0})
    for row in rows:
        cb = safe_int(row.get("Codi_Barri") or row.get("Codi_barri"))
        if not cb or cb < 1 or cb > 73:
            continue
        entry = stats[cb]
        entry["total"] += 1
        principal = (row.get("Nom_Principal_Activitat") or "").strip().lower()
        is_active = principal == "actiu" or ("actiu" in principal and "sense" not in principal)
        if is_active:
            entry["active"] += 1
            grup = (row.get("Nom_Grup_Activitat") or "").lower()
            act = (row.get("Nom_Activitat") or "").lower()
            if (
                "restaur" in grup
                or "bar" in act
                or "cafeter" in act
                or "restaurant" in act
                or str(row.get("SN_Servei_Degustacio") or "").strip() in ("0", "Si", "SI", "True")
            ):
                # Note: in BCN census SN_* uses 0=Yes or 1=No or 1=Yes depending on edition; rely primarily on grup/act
                if "restaur" in grup or "bar" in act or "cafeter" in act or "restaurant" in act:
                    entry["food_drink"] += 1
            if "oci nocturn" in act or "discotec" in act or "bar musical" in act or "pub" in act or "cocktail" in act:
                entry["nightlife"] += 1
    print(f"      Processed {len(rows)} ground-floor premises across {len(stats)} barrios.")
    return stats


def save_barrio_events(conn: sqlite3.Connection, events_by_barri: dict):
    conn.executescript(
        """
        DROP TABLE IF EXISTS barrio_events;
        CREATE TABLE barrio_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            codi_barri INTEGER NOT NULL,
            title TEXT NOT NULL,
            start_date TEXT,
            end_date TEXT,
            price TEXT,
            is_free INTEGER NOT NULL DEFAULT 0,
            venue TEXT,
            address TEXT,
            category TEXT,
            url TEXT,
            FOREIGN KEY (codi_barri) REFERENCES barrios(codi_barri)
        );
        CREATE INDEX idx_barrio_events_barri ON barrio_events(codi_barri, start_date);
        """
    )

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    to_insert = []
    for cb, evs in events_by_barri.items():
        # Deduplicate by (title, start_date)
        seen = set()
        unique_evs = []
        for ev in evs:
            k = (ev["title"], ev["start_date"])
            if k not in seen:
                seen.add(k)
                unique_evs.append(ev)

        upcoming = sorted(
            [e for e in unique_evs if (e["end_date"] or e["start_date"]) >= today],
            key=lambda e: e["start_date"] or "9999-99-99",
        )
        past = sorted(
            [e for e in unique_evs if (e["end_date"] or e["start_date"]) < today],
            key=lambda e: e["start_date"] or "",
            reverse=True,
        )
        # Keep up to 20 upcoming + fallback recent so every barrio with events has rich items
        selected = (upcoming + past)[:20]
        for e in selected:
            to_insert.append(
                (
                    e["codi_barri"],
                    e["title"],
                    e["start_date"],
                    e["end_date"],
                    e["price"],
                    e["is_free"],
                    e["venue"],
                    e["address"],
                    e["category"],
                    e["url"],
                )
            )

    conn.executemany(
        """
        INSERT INTO barrio_events (
            codi_barri, title, start_date, end_date, price,
            is_free, venue, address, category, url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        to_insert,
    )
    print(f"      Saved {len(to_insert)} curated upcoming/recent events in barrio_events table.")


# ---------------------------------------------------------------------------
# 5. Perfil demográfico (Padró Municipal 2026 — edad año a año)
# ---------------------------------------------------------------------------

def load_demographics():
    print("[5/5] Downloading 2026 Padró Municipal demographics (pad_mdbas_edat-1)...")
    pkg = fetch_json(
        "https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=pad_mdbas_edat-1"
    )
    csv_res = [r for r in pkg["result"]["resources"] if r.get("format", "").upper() == "CSV"][0]
    print(f"      Using resource: {csv_res.get('name')}")
    rows = fetch_csv_rows(csv_res["url"], timeout=90)
    stats = defaultdict(lambda: {"pop": 0, "age_sum": 0.0, "u15": 0, "y20_34": 0, "s65": 0})
    for row in rows:
        cb = safe_int(row.get("Codi_Barri") or row.get("codi_barri"))
        val = safe_int(row.get("Valor"))
        age = safe_int(row.get("EDAT_1"))
        if not cb or cb < 1 or cb > 73 or not val or val <= 0 or age is None:
            continue
        e = stats[cb]
        e["pop"] += val
        e["age_sum"] += val * age
        if age < 15:
            e["u15"] += val
        elif 20 <= age <= 34:
            e["y20_34"] += val
        elif age >= 65:
            e["s65"] += val

    out = {}
    for cb, e in stats.items():
        pop = e["pop"]
        if pop <= 0:
            continue
        out[cb] = {
            "population": pop,
            "avg_age": round(e["age_sum"] / pop, 1),
            "pct_under_15": round(100.0 * e["u15"] / pop, 1),
            "pct_young_20_34": round(100.0 * e["y20_34"] / pop, 1),
            "pct_senior_65_plus": round(100.0 * e["s65"] / pop, 1),
        }
    print(f"      Computed exact 2026 demographics for {len(out)} barrios (total pop: {sum(x['population'] for x in out.values()):,}).")
    return out


def ensure_demographic_columns(conn: sqlite3.Connection):
    existing = {r[1] for r in conn.execute("PRAGMA table_info(barrio_extras_current)").fetchall()}
    cols = [
        ("population", "INTEGER NOT NULL DEFAULT 0"),
        ("avg_age", "REAL NOT NULL DEFAULT 44.0"),
        ("pct_under_15", "REAL NOT NULL DEFAULT 0.0"),
        ("pct_young_20_34", "REAL NOT NULL DEFAULT 0.0"),
        ("pct_senior_65_plus", "REAL NOT NULL DEFAULT 0.0"),
    ]
    for col, col_def in cols:
        if col not in existing:
            conn.execute(f"ALTER TABLE barrio_extras_current ADD COLUMN {col} {col_def}")


def save_demographics(conn: sqlite3.Connection, demo: dict):
    ensure_demographic_columns(conn)
    for cb, d in demo.items():
        conn.execute(
            """
            UPDATE barrio_extras_current
            SET population = ?, avg_age = ?, pct_under_15 = ?, pct_young_20_34 = ?, pct_senior_65_plus = ?
            WHERE codi_barri = ?
            """,
            (
                d["population"],
                d["avg_age"],
                d["pct_under_15"],
                d["pct_young_20_34"],
                d["pct_senior_65_plus"],
                cb,
            ),
        )
    # Add source to metadata if not present
    row = conn.execute("SELECT value FROM metadata WHERE key = 'sources'").fetchone()
    sources = json.loads(row[0]) if row else []
    src = "Open Data BCN — Padró Municipal d'Habitants per edat (2026)"
    if src not in sources:
        sources.append(src)
        conn.execute("INSERT OR REPLACE INTO metadata (key, value) VALUES ('sources', ?)", (json.dumps(sources),))


def main():
    if not DB_PATH.exists():
        raise SystemExit(f"Database not found at {DB_PATH}. Run backend/ingest.py first.")

    events_only = "--events-only" in sys.argv
    demo_only = "--demographics-only" in sys.argv
    conn = sqlite3.connect(DB_PATH)

    if demo_only:
        demo = load_demographics()
        save_demographics(conn, demo)
        conn.commit()
        conn.close()
        print(f"\nDONE! Updated 2026 demographics in {DB_PATH}.")
        return

    polys = load_barrio_polygons_wgs84(conn)

    cultural_counts, top_event_types, events_by_barri = load_agenda_cultural(polys)
    save_barrio_events(conn, events_by_barri)

    if events_only:
        conn.commit()
        conn.close()
        print(f"\nDONE! Updated barrio_events in {DB_PATH}.")
        return

    transit_counts = load_transports()
    parks_count, trees_count = load_green_areas()
    venues_stats = load_censo_locales()

    conn.executescript(
        """
        DROP TABLE IF EXISTS barrio_extras_current;
        CREATE TABLE barrio_extras_current (
            codi_barri INTEGER PRIMARY KEY,
            cultural_events INTEGER NOT NULL DEFAULT 0,
            top_event_types TEXT NOT NULL DEFAULT '[]',
            transit_stations INTEGER NOT NULL DEFAULT 0,
            parks_count INTEGER NOT NULL DEFAULT 0,
            park_trees_count INTEGER NOT NULL DEFAULT 0,
            venues_total INTEGER NOT NULL DEFAULT 0,
            venues_active INTEGER NOT NULL DEFAULT 0,
            venues_food_drink INTEGER NOT NULL DEFAULT 0,
            venues_nightlife INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (codi_barri) REFERENCES barrios(codi_barri)
        );
        """
    )

    rows = []
    for cb in range(1, 74):
        v = venues_stats[cb]
        rows.append(
            (
                cb,
                cultural_counts.get(cb, 0),
                json.dumps(top_event_types.get(cb, []), ensure_ascii=False),
                transit_counts.get(cb, 0),
                parks_count.get(cb, 0),
                trees_count.get(cb, 0),
                v["total"],
                v["active"],
                v["food_drink"],
                v["nightlife"],
            )
        )

    conn.executemany(
        """
        INSERT INTO barrio_extras_current (
            codi_barri, cultural_events, top_event_types, transit_stations,
            parks_count, park_trees_count,
            venues_total, venues_active, venues_food_drink, venues_nightlife
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows,
    )

    demo = load_demographics()
    save_demographics(conn, demo)

    # Update sources list in metadata without removing existing ones
    existing_sources_row = conn.execute("SELECT value FROM metadata WHERE key = 'sources'").fetchone()
    sources = json.loads(existing_sources_row[0]) if existing_sources_row else []
    new_sources = [
        "Transparència Catalunya — Agenda Cultural de Barcelona (2024+)",
        "Open Data BCN — Transports públics (Metro, FGC, Tram, Renfe)",
        "Open Data BCN — Parcs i Jardins + Arbrat de Parcs",
        "Open Data BCN — Cens de locals en planta baja (2024)",
    ]
    for s in new_sources:
        if s not in sources:
            sources.append(s)

    conn.execute("INSERT OR REPLACE INTO metadata (key, value) VALUES ('sources', ?)", (json.dumps(sources),))
    conn.execute(
        "INSERT OR REPLACE INTO metadata (key, value) VALUES ('extras_updated_at', ?)",
        (datetime.now(timezone.utc).isoformat(),),
    )
    conn.commit()
    conn.close()
    print(f"\nDONE! Added 4 current dimensions for 73 barrios into {DB_PATH} (historical table untouched).")


if __name__ == "__main__":
    main()
