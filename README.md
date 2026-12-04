# Pamtomaca — Guía de conexión a APIs de Datos Abiertos

No necesitas crear usuario ni darte de alta para consumir ninguna de estas APIs en un sprint de 2,5 horas: tanto **Open Data BCN (CKAN)** como **Dades Obertes de la Generalitat (Socrata)** son abiertas y devuelven JSON o CSV directamente por HTTP.

---

## Cómo funciona el acceso (sin registro)

| Portal | Autenticación | Límites | Cuándo SÍ hace falta darse de alta |
| --- | --- | --- | --- |
| **Open Data BCN (Ajuntament)** | Ninguna para la API del catálogo y `datastore_search`. | 30 peticiones/min en API y 60/min en descargas. | Solo en datasets marcados con icono de llave (*Token requerit*), donde se pasa el token en el header `Authorization`. |
| **Transparència Catalunya (Generalitat / Socrata)** | Ninguna para hacer `GET` directo al `.json` o `.csv`. | Límite compartido por IP sin token (sobra para una demo). | Solo si vas a hacer miles de llamadas seguidas: creas cuenta gratis en Socrata y envías tu `X-App-Token` en la cabecera. |
| **opendata.cat (Agregador + MCP)** | Ninguna. | Uso público. | No requiere alta para consultar `/api/datasets.php` ni el servidor MCP (`POST https://opendata.cat/api/mcp`). |

---

## Cómo consultar cualquier dataset de Open Data BCN en 2 pasos

1. **Pide los metadatos del dataset** para ver la lista de archivos y copiar el `resource_id` más reciente:

```text
https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id={DATASET_ID}
```

2. **Consulta sus filas por API o por SQL** usando ese `resource_id`:

```text
https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id={RESOURCE_ID}&limit=50
https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search_sql?sql=SELECT * FROM "{RESOURCE_ID}" LIMIT 50
```

> **Consejo para el sprint:** En Open Data BCN, para datasets estáticos (HUTs, locales, alquiler), es mucho más rápido descargar el `.csv` una vez al empezar y hacer los filtros en memoria en Python/Node. Así no tocas el límite de 30 req/min ni dependes del Wi-Fi en la demo.

---

## Listado de APIs específicas por proyecto

### 1. «Radiografía de Piso» (Open Data BCN)

- **Pisos turísticos legales (HUTs)** — *Token requerit: No*
  - Dataset: `habitatges-us-turistic`
  - Recurso más reciente (octubre 2026):
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=2214883c-3a56-43f8-b7c5-9ddc42c2ebbe&limit=100
    ```

- **Alquiler medio oficial por barrio**
  - Dataset: `est-mercat-immobiliari-lloguer-mitja-mensual`
  - Metadatos y `resource_id` del último año:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=est-mercat-immobiliari-lloguer-mitja-mensual
    ```

- **Censo de locales en planta baja (bares, ocio nocturno, comercios)**
  - Dataset: `cens-locals-planta-baixa-act-economica`
  - Recurso CSV (`2024_CensComercial_BCN.csv`) *(también disponible el recurso actualizado `99764d55-b1be-4281-b822-4277442cc721`)*:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=38babeec-5c47-43d3-84e7-b13a4b89004f&limit=100
    ```

- **Mapa Estratégico de Ruido (fachadas)**
  - Dataset: `facanes-mapa-estrategic-soroll`
  - Metadatos y descarga:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=facanes-mapa-estrategic-soroll
    ```
  - **Nota:** Evita el dataset ràster (`rasters-mapa-estrategic-soroll`), porque ese formato pesado sí puede requerir token y es lento de parsear en un sprint.

- **Mercados municipales**
  - Dataset: `mercats-municipals`
  - Metadatos:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=mercats-municipals
    ```

- **Extra — Geocodificación (dirección a coordenadas):**
  - **Nominatim (OpenStreetMap)**, gratuito sin registro (pasando un header `User-Agent`):
    ```text
    https://nominatim.openstreetmap.org/search?q=Carrer+...&format=json
    ```

---

### 2. «Contra-Algoritmo BCN» (Generalitat + Open Data BCN)

- **Agenda Cultural de Catalunya (eventos reales, fechas, precios y coordenadas)**
  - API JSON directa (Socrata, soporta filtros en URL como `?$limit=100`):
    ```text
    https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json
    ```
  - Exportación CSV directa:
    ```text
    https://analisi.transparenciacatalunya.cat/api/v3/views/rhpv-yr4f/export.csv
    ```

- **Actividades de formación en Centres Cívics de Barcelona**
  - Dataset: `centres-civics-formacio`
  - Endpoint directo:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=f478efa1-55b5-418b-958a-7c209fa6b354&limit=100
    ```

- **Entidades usuarias de Centres Cívics**
  - Dataset: `centres-civics-entitats`
  - Endpoint directo:
    ```text
    https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=7a1b31b5-6381-494c-8253-6ee4ee8d6e5b&limit=100
    ```

- **Mercados municipales:** mismo dataset `mercats-municipals` indicado arriba.

---

### 3. «El Dinero Que Dejas en la Mesa» (Generalitat Socrata)

- **Convocatorias del RAISC (Registre de Subvencions i Ajuts de Catalunya)**
  - Ficha del dataset: https://analisi.transparenciacatalunya.cat/d/khxn-nv6a
  - API JSON directa (Socrata):
    ```text
    https://analisi.transparenciacatalunya.cat/resource/khxn-nv6a.json
    ```
  - Dataset alternativo/complementario de convocatorias y ayudas:
    ```text
    https://analisi.transparenciacatalunya.cat/resource/wj9c-j6vf.json
    ```

---

## Verificación rápida en 10 segundos antes de empezar

Para comprobar desde la terminal que las dos APIs principales responden sin credenciales:

```bash
curl -s "https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=2214883c-3a56-43f8-b7c5-9ddc42c2ebbe&limit=1"
curl -s "https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?\$limit=1"
```

Si ambos comandos devuelven un bloque JSON con `"success": true` (Open Data BCN) y un objeto de evento cultural (Generalitat), tienes acceso completo y listo para construir.
