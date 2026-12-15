/* Six very different medieval realms. Every island = one subject, every subject = one look. */

export type Style = "timber" | "nordic" | "desert" | "forge" | "pagoda" | "arcane";
export type Turret = "cone" | "dome" | "pagoda" | "crystal";

export type Theme = {
  id: string;
  name: string;
  epithet: string;
  subject: string;
  blurb: string;
  seed: number;
  style: Style;
  turret: Turret;
  /** square towers instead of round */
  sq: boolean;
  snow?: boolean;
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
  speck: string;
  speck2: string;
  // architecture
  wall: string;
  wall2: string;
  timber: string;
  roof: string;
  roof2: string;
  trim: string;
  stone: string;
  stone2: string;
  banner: string;
  banner2: string;
  glass: string;
  leaf: string;
  leaf2: string;
  trunk: string;
  crop1: string;
  crop2: string;
  soil: string;
  bridge: string;
  keepNames: string[];
  names: Record<string, string>;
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
    turret: "cone",
    sq: false,
    ui: "#6fd35b",
    topA: "#6fcf5a",
    topB: "#92e56c",
    lip: "#3d9a3f",
    rock1: "#b48c64",
    rock2: "#6c5440",
    shallow: "#5ff0d0",
    road: "#dcbb82",
    roadB: "#bf9560",
    speck: "#4fae48",
    speck2: "#b8f58a",
    wall: "#f6e9ca",
    wall2: "#e0cba0",
    timber: "#7a4a2a",
    roof: "#d9553a",
    roof2: "#f08a45",
    trim: "#c9a46a",
    stone: "#bdb7aa",
    stone2: "#8f897d",
    banner: "#e5483c",
    banner2: "#ffd25e",
    glass: "#ffd98a",
    leaf: "#3fae4a",
    leaf2: "#66d05e",
    trunk: "#7a5232",
    crop1: "#f0c64a",
    crop2: "#7ad04f",
    soil: "#8a5a36",
    bridge: "#a9763f",
    keepNames: ["Watch Hall", "Stone Manor", "Fortified Keep", "Great Keep", "Royal Castle", "Grand Citadel"],
    names: { house: "Hamlet", farm: "Windmill Farm", tower: "Watchtower", library: "Library", market: "Market Square", forge: "Smithy", chapel: "Chapel", hall: "Barracks", harbor: "Harbour" },
  },
  {
    id: "frost",
    name: "Frostmere",
    epithet: "Nordic Fjord Hold",
    subject: "Science",
    blurb: "Snow-capped longhouses, pine forests and a glacier keep.",
    seed: 23,
    style: "nordic",
    turret: "cone",
    sq: true,
    snow: true,
    ui: "#6cc8ff",
    topA: "#f2f9ff",
    topB: "#d6eaf8",
    lip: "#9cc8e4",
    rock1: "#a9c2d8",
    rock2: "#5d748e",
    shallow: "#a6f3ff",
    road: "#c3d1e0",
    roadB: "#92a6bd",
    speck: "#b6d6ec",
    speck2: "#ffffff",
    wall: "#b0794c",
    wall2: "#8c5c38",
    timber: "#4e3320",
    roof: "#3f72b0",
    roof2: "#6aa3dc",
    trim: "#eaf4fc",
    stone: "#b4bfcc",
    stone2: "#7f8b9c",
    banner: "#3aa3ff",
    banner2: "#ffffff",
    glass: "#ffe4a0",
    leaf: "#2d7a5a",
    leaf2: "#4fa880",
    trunk: "#5a3d2a",
    crop1: "#cfe9f5",
    crop2: "#8fd0e8",
    soil: "#7c6a5e",
    bridge: "#8a6a4a",
    keepNames: ["Longhouse", "Jarl's Hall", "Frost Fort", "Ice Keep", "Winter Castle", "Glacier Citadel"],
    names: { house: "Fisher Huts", farm: "Windmill Croft", tower: "Beacon Tower", library: "Rune Library", market: "Trading Post", forge: "Rune Forge", chapel: "Stave Church", hall: "Mead Hall", harbor: "Longship Dock" },
  },
  {
    id: "sun",
    name: "Sunspire",
    epithet: "Desert Sultanate",
    subject: "History",
    blurb: "Golden domes, sandstone palaces and palm-lined bazaars.",
    seed: 37,
    style: "desert",
    turret: "dome",
    sq: false,
    ui: "#ffc94d",
    topA: "#f1d086",
    topB: "#ffe3a3",
    lip: "#d4a24f",
    rock1: "#dba768",
    rock2: "#9c6b3d",
    shallow: "#4fe8d8",
    road: "#c8a064",
    roadB: "#a68044",
    speck: "#d6b062",
    speck2: "#fff1c4",
    wall: "#f8e8c6",
    wall2: "#e4c996",
    timber: "#8a5a2b",
    roof: "#1fb5ad",
    roof2: "#ffcf5a",
    trim: "#e0a83c",
    stone: "#e6d0a2",
    stone2: "#b99e6c",
    banner: "#1fb5ad",
    banner2: "#ffcf5a",
    glass: "#3b6fb0",
    leaf: "#47a548",
    leaf2: "#7ccc5a",
    trunk: "#8d6538",
    crop1: "#7cc65a",
    crop2: "#4fa84a",
    soil: "#b17e4a",
    bridge: "#c79a58",
    keepNames: ["Oasis Villa", "Emir's Tower", "Sand Palace", "Grand Palace", "Sultan's Fortress", "Golden Citadel"],
    names: { house: "Merchant Homes", farm: "Date Grove", tower: "Minaret", library: "House of Wisdom", market: "Grand Bazaar", forge: "Brass Foundry", chapel: "Great Mosque", hall: "Guard Barracks", harbor: "Spice Harbour" },
  },
  {
    id: "ember",
    name: "Emberforge",
    epithet: "Dwarven Foundry",
    subject: "Physics",
    blurb: "Basalt halls, glowing forges and an obsidian fortress.",
    seed: 51,
    style: "forge",
    turret: "cone",
    sq: true,
    ui: "#ff6a3d",
    topA: "#6f5d5b",
    topB: "#85716c",
    lip: "#3c3030",
    rock1: "#54464a",
    rock2: "#2b2226",
    shallow: "#ff8f5a",
    road: "#9a857a",
    roadB: "#74605a",
    speck: "#4c3e3e",
    speck2: "#ff7b3a",
    wall: "#76697a",
    wall2: "#564c5a",
    timber: "#2e2528",
    roof: "#3d3644",
    roof2: "#ff6a2b",
    trim: "#c0a48e",
    stone: "#847886",
    stone2: "#544b58",
    banner: "#ff5a2b",
    banner2: "#ffb347",
    glass: "#ffb347",
    leaf: "#5a3f3a",
    leaf2: "#ff7a3a",
    trunk: "#2c2224",
    crop1: "#ff8a3a",
    crop2: "#d4482a",
    soil: "#3a2c2c",
    bridge: "#54464a",
    keepNames: ["Forge Hall", "Dwarven Hold", "Iron Bastion", "Iron Keep", "Magma Castle", "Obsidian Citadel"],
    names: { house: "Miner Lodges", farm: "Mushroom Farm", tower: "Signal Spire", library: "Rune Archive", market: "Ore Exchange", forge: "Great Forge", chapel: "Fire Temple", hall: "War Hall", harbor: "Lava Dock" },
  },
  {
    id: "sakura",
    name: "Blossom Reach",
    epithet: "Cherry Highlands",
    subject: "Languages",
    blurb: "Pagoda towers, cherry blossoms and a tiered imperial castle.",
    seed: 64,
    style: "pagoda",
    turret: "pagoda",
    sq: true,
    ui: "#ff7eb0",
    topA: "#9ce490",
    topB: "#bbf2a4",
    lip: "#4fb05c",
    rock1: "#d8c4b8",
    rock2: "#8e7a72",
    shallow: "#7ff0e0",
    road: "#eadbc8",
    roadB: "#c9b39d",
    speck: "#ffb8d2",
    speck2: "#ffffff",
    wall: "#fbf3e6",
    wall2: "#ead9c2",
    timber: "#6b3a2c",
    roof: "#c93a50",
    roof2: "#f58aa0",
    trim: "#ffd27a",
    stone: "#d3caca",
    stone2: "#9e9494",
    banner: "#ff5b7e",
    banner2: "#ffffff",
    glass: "#ffe4a8",
    leaf: "#f7a0c4",
    leaf2: "#ffd0e2",
    trunk: "#6a4a3a",
    crop1: "#ff9fbd",
    crop2: "#8fd67a",
    soil: "#8a6a54",
    bridge: "#c4453d",
    keepNames: ["Shrine Hall", "Tea House Keep", "Castle Tower", "Shogun Keep", "Blossom Castle", "Imperial Citadel"],
    names: { house: "Machiya Homes", farm: "Rice Terraces", tower: "Bell Tower", library: "Scroll Library", market: "Night Market", forge: "Swordsmith", chapel: "Grand Pagoda", hall: "Dojo Hall", harbor: "Koi Harbour" },
  },
  {
    id: "arcane",
    name: "Arcanum",
    epithet: "Crystal Citadel",
    subject: "Art & Music",
    blurb: "Floating crystals, glowing spires and a celestial citadel.",
    seed: 78,
    style: "arcane",
    turret: "crystal",
    sq: false,
    ui: "#a98bff",
    topA: "#7de2c9",
    topB: "#a4f2dc",
    lip: "#3aa89a",
    rock1: "#8c7bcb",
    rock2: "#4d4388",
    shallow: "#b79bff",
    road: "#d4c8f4",
    roadB: "#a698da",
    speck: "#c8a8ff",
    speck2: "#e8fff8",
    wall: "#e8deff",
    wall2: "#cbbef2",
    timber: "#5b4a96",
    roof: "#7b4fd6",
    roof2: "#c07bff",
    trim: "#ffe27a",
    stone: "#bdb3e4",
    stone2: "#8a7ec4",
    banner: "#b06bff",
    banner2: "#5ff0d0",
    glass: "#9ff6ff",
    leaf: "#8a5fe0",
    leaf2: "#c79bff",
    trunk: "#5a4a8a",
    crop1: "#5ff0d0",
    crop2: "#c07bff",
    soil: "#5a4a7a",
    bridge: "#8a7ec4",
    keepNames: ["Mage Hut", "Spire Keep", "Crystal Hall", "Arcane Keep", "Star Castle", "Celestial Citadel"],
    names: { house: "Dreamer Homes", farm: "Glow Gardens", tower: "Wizard Spire", library: "Grand Athenaeum", market: "Charm Market", forge: "Rune Forge", chapel: "Crystal Temple", hall: "Guild Hall", harbor: "Sky Dock" },
  },
];

export const MAX_ISLANDS = THEMES.length;
