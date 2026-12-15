/* Six very different medieval towns. Every island = one subject, every subject = one look. */

export type Style = "timber" | "nordic" | "desert" | "forge" | "fey" | "royal";
export type TreeKind = "oak" | "pine" | "palm" | "dead" | "shroom" | "cypress";
export type Turret = "cone" | "dome" | "spike" | "crystal" | "flat";
export type WorkKind = "windmill" | "forge" | "dome" | "orb";

export type Theme = {
  id: string;
  name: string;
  epithet: string;
  subject: string;
  blurb: string;
  seed: number;
  style: Style;
  tree: TreeKind;
  turret: Turret;
  work: WorkKind;
  /** angle (rad) in the plane where this island wants to sit around the hub */
  angle: number;
  ui: string;
  // terrain
  topA: string;
  topB: string;
  lip: string;
  rock1: string;
  rock2: string;
  shallow: string;
  road: string;
  roadB: string;
  glowRock?: string;
  // architecture
  wall: string;
  wall2: string;
  timber: string;
  roof: string;
  roof2: string;
  trim: string;
  stone: string;
  banner: string;
  banner2: string;
  glass: string;
  leaf: string;
  leaf2: string;
  trunk: string;
  // fields
  soil: string;
  crop1: string;
  crop2: string;
  names: { work: string[] };
  lectures: string[];
};

export const THEMES: Theme[] = [
  {
    id: "oak",
    name: "Oakhollow",
    epithet: "Meadow Village",
    subject: "Mathematics",
    blurb: "Half-timbered cottages, windmills and a red-bannered keep.",
    seed: 11,
    style: "timber",
    tree: "oak",
    turret: "cone",
    work: "windmill",
    angle: 0,
    ui: "#6fd35b",
    topA: "#72d65c",
    topB: "#8fe56a",
    lip: "#3f9d43",
    rock1: "#a98562",
    rock2: "#6a523f",
    shallow: "#4fe3c6",
    road: "#d3ae74",
    roadB: "#b88f58",
    wall: "#f6e8c9",
    wall2: "#e2cfa4",
    timber: "#7b4b2a",
    roof: "#dc5b3d",
    roof2: "#e8893f",
    trim: "#fff4d8",
    stone: "#bdb7aa",
    banner: "#ef4a5a",
    banner2: "#ffd25e",
    glass: "#4a6a8f",
    leaf: "#3ea74f",
    leaf2: "#74d65a",
    trunk: "#7a4f2d",
    soil: "#8b5a35",
    crop1: "#f2c53d",
    crop2: "#e8a92a",
    names: { work: ["Windmill"] },
    lectures: ["Counting & Number Sense", "Addition & Subtraction", "Multiplication Magic", "Division & Sharing", "Fractions Fun", "Shapes & Geometry", "Measuring the World", "Patterns & Algebra"],
  },
  {
    id: "frost",
    name: "Frostholm",
    epithet: "Nordic Highlands",
    subject: "Physics",
    blurb: "Log longhouses, snow-capped roofs and a glacier-blue citadel.",
    seed: 23,
    style: "nordic",
    tree: "pine",
    turret: "spike",
    work: "forge",
    angle: 1.25,
    ui: "#6cc8ff",
    topA: "#eef7fd",
    topB: "#d5eaf8",
    lip: "#9fcbe6",
    rock1: "#8a9cc2",
    rock2: "#4b5a86",
    shallow: "#9be4ff",
    road: "#b6cde0",
    roadB: "#8fb0cc",
    wall: "#a8714a",
    wall2: "#8a5a38",
    timber: "#5b3a22",
    roof: "#46689f",
    roof2: "#5b86c4",
    trim: "#ffffff",
    stone: "#aeb9d0",
    banner: "#4cc9f0",
    banner2: "#ffffff",
    glass: "#ffd98a",
    leaf: "#2c7a68",
    leaf2: "#3f9d86",
    trunk: "#5a3b24",
    soil: "#9ab3c8",
    crop1: "#dff4ff",
    crop2: "#9fd7f5",
    names: { work: ["Sawmill"] },
    lectures: ["Motion & Speed", "Forces", "Energy & Work", "Heat & Temperature", "Waves & Sound", "Light & Optics", "Electricity", "Magnetism"],
  },
  {
    id: "sun",
    name: "Sunspire",
    epithet: "Desert Emirate",
    subject: "History",
    blurb: "Sandstone terraces, golden domes and palm-fringed bazaars.",
    seed: 37,
    style: "desert",
    tree: "palm",
    turret: "dome",
    work: "dome",
    angle: 2.5,
    ui: "#ffc94d",
    topA: "#f3d38a",
    topB: "#f8e1a6",
    lip: "#d7a954",
    rock1: "#cf9660",
    rock2: "#8c5a3a",
    shallow: "#5ff1da",
    road: "#e9cf98",
    roadB: "#cfae6c",
    wall: "#f7e3b9",
    wall2: "#e6c993",
    timber: "#9a6a3b",
    roof: "#1fb9a8",
    roof2: "#e9b43a",
    trim: "#fff2cf",
    stone: "#e2c791",
    banner: "#e94b7a",
    banner2: "#ffd25e",
    glass: "#2b4f6d",
    leaf: "#2f9d57",
    leaf2: "#69cf67",
    trunk: "#8a5f33",
    soil: "#a8703f",
    crop1: "#58b85c",
    crop2: "#8fd860",
    names: { work: ["Observatory"] },
    lectures: ["Ancient Rivers", "The First Cities", "Writing & Law", "Empires Rise", "Trade Routes", "Faith & Philosophy", "Plague & Renewal", "The Age of Discovery"],
  },
  {
    id: "ember",
    name: "Emberforge",
    epithet: "Volcanic Dwarfhold",
    subject: "Chemistry",
    blurb: "Basalt halls, glowing forges and rivers of molten rock.",
    seed: 53,
    style: "forge",
    tree: "dead",
    turret: "spike",
    work: "forge",
    angle: 3.75,
    ui: "#ff7a45",
    topA: "#4f4358",
    topB: "#62546b",
    lip: "#2d2433",
    rock1: "#3f3445",
    rock2: "#1d1722",
    shallow: "#ff7a45",
    road: "#6c5a68",
    roadB: "#ff7a2f",
    glowRock: "#ff7a2f",
    wall: "#7a7283",
    wall2: "#5e5768",
    timber: "#3a2b2a",
    roof: "#2d2b3b",
    roof2: "#463c52",
    trim: "#ff9a3c",
    stone: "#6f6879",
    banner: "#ff4d2e",
    banner2: "#ffb23c",
    glass: "#ff9a3c",
    leaf: "#3a2f36",
    leaf2: "#ff7a2f",
    trunk: "#2a2128",
    soil: "#2f2530",
    crop1: "#ff8a2e",
    crop2: "#ffc247",
    names: { work: ["Forge"] },
    lectures: ["Atoms & Elements", "The Periodic Table", "Bonding", "Reactions", "Acids & Bases", "Solutions", "Thermochemistry", "Organic Chemistry"],
  },
  {
    id: "mist",
    name: "Mistwood",
    epithet: "Enchanted Glade",
    subject: "Literature",
    blurb: "Mushroom-cap cottages, crystal spires and glowing groves.",
    seed: 71,
    style: "fey",
    tree: "shroom",
    turret: "crystal",
    work: "orb",
    angle: 5.0,
    ui: "#b88bff",
    topA: "#8f72e6",
    topB: "#a98cf3",
    lip: "#5a43b2",
    rock1: "#6a56ad",
    rock2: "#33285e",
    shallow: "#c39cff",
    road: "#d6c4ff",
    roadB: "#a98cf3",
    wall: "#f5ebff",
    wall2: "#dac5f7",
    timber: "#6a4aa8",
    roof: "#ff6fb1",
    roof2: "#35d9c3",
    trim: "#ffffff",
    stone: "#cdbbf0",
    banner: "#35e0c8",
    banner2: "#ff9ad0",
    glass: "#8ffbea",
    leaf: "#35d9c3",
    leaf2: "#b9fff1",
    trunk: "#e6d6ff",
    soil: "#4b3a86",
    crop1: "#7cf7e4",
    crop2: "#ff9ad0",
    names: { work: ["Wizard's Spire"] },
    lectures: ["Myths & Legends", "Poetry", "The Short Story", "Drama", "The Novel", "Rhetoric", "Essays", "World Literature"],
  },
  {
    id: "crown",
    name: "Crownhaven",
    epithet: "Royal Capital",
    subject: "Philosophy",
    blurb: "Marble avenues, sapphire roofs and a gilded palace.",
    seed: 89,
    style: "royal",
    tree: "cypress",
    turret: "cone",
    work: "orb",
    angle: 6.2,
    ui: "#f5c542",
    topA: "#dcd8cf",
    topB: "#ece8df",
    lip: "#a8a59c",
    rock1: "#8e96ad",
    rock2: "#555c78",
    shallow: "#8fd0ff",
    road: "#cdb27a",
    roadB: "#b3965c",
    wall: "#f1ede3",
    wall2: "#d8d2c3",
    timber: "#7a6a4f",
    roof: "#2f62c4",
    roof2: "#4a7fe0",
    trim: "#f5c542",
    stone: "#c9c6bd",
    banner: "#7b3fe4",
    banner2: "#f5c542",
    glass: "#3b5a9a",
    leaf: "#2f8f5a",
    leaf2: "#58c27f",
    trunk: "#6b4a2d",
    soil: "#4d7a4a",
    crop1: "#2f8f5a",
    crop2: "#ff6f8f",
    names: { work: ["Clock Tower"] },
    lectures: ["Logic", "Ethics", "Metaphysics", "Epistemology", "Political Theory", "Aesthetics", "Existentialism", "Philosophy of Mind"],
  },
];

export const MAX_ISLANDS = THEMES.length;

/* ───────── naming ───────── */
export type Kind = "keep" | "house" | "tower" | "market" | "chapel" | "work" | "farm" | "tree" | "rock" | "bush" | "road" | "empty";

const NAMES: Record<string, string[]> = {
  keep: ["Watchtower", "Fort", "Stronghold", "Castle", "Citadel"],
  house: ["Hut", "Cottage", "Townhouse", "Manor", "Grand Manor"],
  tower: ["Lookout", "Watchtower", "Guard Tower", "Bastion", "Beacon Tower"],
  market: ["Stall", "Market Stalls", "Market Square", "Trade Hall", "Grand Bazaar"],
  chapel: ["Shrine", "Chapel", "Church", "Abbey", "Cathedral"],
  farm: ["Seedbed", "Field", "Farmstead", "Granary Farm", "Great Estate"],
  tree: ["Sapling", "Tree", "Grand Tree"],
  rock: ["Boulder", "Boulder", "Boulder"],
  bush: ["Shrubs", "Shrubs", "Shrubs"],
  road: ["Dirt Road", "Dirt Road", "Cobbled Road", "Cobbled Road", "Paved Avenue"],
};

export function occupantName(th: Theme, kind: Kind, tier: number) {
  if (kind === "work") return tier <= 1 ? "Workshop" : th.names.work[0];
  if (kind === "tree") {
    const t = { oak: "Oak", pine: "Pine", palm: "Palm", dead: "Charred Tree", shroom: "Glow Shroom", cypress: "Cypress" }[th.tree];
    return t;
  }
  const arr = NAMES[kind];
  if (!arr) return "";
  return arr[Math.min(arr.length, tier) - 1];
}
