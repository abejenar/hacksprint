import hood from "./data/hood.json" with { type: "json" };

// Crowd tags from the Hoodmaps MCP (get_city_vibes, Barcelona).
// Tags about someone's origin or sexuality stay off the map.
const SKIP = /asian|gay|pijo|emo|otaku|machete/i;

export const HOOD_AREAS = hood.areas;
export const HOOD_SOURCE = hood.source;

export function crowdLabel(area) {
  if (!area.tag || SKIP.test(area.tag)) return area.category;
  return area.tag;
}
