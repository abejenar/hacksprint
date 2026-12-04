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
    select = urllib.parse.quote("denominaci,latitud,longitud,tags_categor_es,tags_mbits,data_inici")
    url = f"https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?$select={select}&$where={where}&$limit=25000"
    rows = fetch_json(url)
    print(f"      Fetched {len(rows)} Barcelona cultural events (2024+)")

    counts = defaultdict(int)
    cat_counters = defaultdict(Counter)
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
        for tag in raw_tags.split(","):
            slug = tag.strip().split("/")[-1]
            if slug:
                label = CATEGORY_LABELS.get(slug, slug.replace("-", " ").capitalize())
                cat_counters[cb][label] += 1

    top_types = {
        cb: [{"category": cat, "count": cnt} for cat, cnt in counter.most_common(4)]
        for cb, counter in cat_counters.items()
    }
    print(f"      Mapped {sum(counts.values())} events across {len(counts)} barrios.")
    return counts, top_types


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


def main():
    if not DB_PATH.exists():
        raise SystemExit(f"Database not found at {DB_PATH}. Run backend/ingest.py first.")

    conn = sqlite3.connect(DB_PATH)
    polys = load_barrio_polygons_wgs84(conn)

    cultural_counts, top_event_types = load_agenda_cultural(polys)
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
