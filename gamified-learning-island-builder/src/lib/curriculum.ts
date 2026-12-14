export type Palette = {
  grass: string;
  grassAlt: string;
  lip: string;
  rock: string;
  sand: string;
  accent: string;
  roof: string;
  wall: string;
  leaf: string;
  leaf2: string;
};

export type Lesson = { id: string; title: string; mins: number };
export type Course = {
  id: string;
  name: string;
  island: string;
  tagline: string;
  emoji: string;
  pos: [number, number];
  pal: Palette;
  lessons: Lesson[];
};

const L = (course: string, titles: string[]): Lesson[] =>
  titles.map((t, i) => ({ id: `${course}-${i + 1}`, title: t, mins: 8 + ((i * 7 + course.length * 3) % 9) }));

// Seven islands laid out as a hex ring around the centre island.
const R = 18;
const ring = (k: number): [number, number] => {
  const a = (Math.PI / 3) * k;
  return [Math.round(R * Math.cos(a)), Math.round(R * Math.sin(a))];
};

export const COURSES: Course[] = [
  {
    id: "math",
    name: "Mathematics",
    island: "Numeria",
    tagline: "Numbers, shapes & patterns",
    emoji: "➗",
    pos: [0, 0],
    pal: { grass: "#58d46a", grassAlt: "#7fe36e", lip: "#2fa84f", rock: "#9a7456", sand: "#f6e3a6", accent: "#10b981", roof: "#ef4a5a", wall: "#fff3d6", leaf: "#2f9e5a", leaf2: "#63d36f" },
    lessons: L("math", ["Counting & Number Sense", "Addition & Subtraction", "Multiplication Magic", "Division & Sharing", "Fractions Fun", "Shapes & Geometry", "Measuring the World", "Patterns & Algebra"]),
  },
  {
    id: "science",
    name: "Science",
    island: "Labora",
    tagline: "Questions about everything",
    emoji: "🔬",
    pos: ring(0),
    pal: { grass: "#36d9be", grassAlt: "#62ead0", lip: "#17a58c", rock: "#5f7aa6", sand: "#f1ebc8", accent: "#06b6d4", roof: "#3b82f6", wall: "#ecf8ff", leaf: "#14937f", leaf2: "#4fe0c4" },
    lessons: L("science", ["The Scientific Method", "Living Things", "Plants & Photosynthesis", "Matter & Materials", "Forces & Motion", "Weather & Climate", "Earth & Space", "Energy Everywhere"]),
  },
  {
    id: "languages",
    name: "Languages",
    island: "Lingua",
    tagline: "Words that build bridges",
    emoji: "💬",
    pos: ring(1),
    pal: { grass: "#f2b04a", grassAlt: "#f8c960", lip: "#d28a22", rock: "#a65c3d", sand: "#fde6b5", accent: "#f97316", roof: "#dc2f3f", wall: "#fff0e0", leaf: "#e0732b", leaf2: "#f6b34d" },
    lessons: L("languages", ["Alphabet & Sounds", "First Words", "Greetings & Intros", "Simple Sentences", "Questions & Answers", "Reading Short Stories", "Writing a Postcard", "Conversation Practice"]),
  },
  {
    id: "history",
    name: "History",
    island: "Chronos",
    tagline: "Stories of people & places",
    emoji: "🏛️",
    pos: ring(2),
    pal: { grass: "#bfd35a", grassAlt: "#d4e46c", lip: "#93a63a", rock: "#bd8a5e", sand: "#f4dca5", accent: "#eab308", roof: "#b9581b", wall: "#f8e8c4", leaf: "#7f9a2c", leaf2: "#b7d04b" },
    lessons: L("history", ["What is History?", "Ancient River Valleys", "Egypt & the Pharaohs", "Greece & Rome", "Silk Roads & Trade", "Age of Exploration", "Revolutions", "The Modern World"]),
  },
  {
    id: "art",
    name: "Art",
    island: "Chroma",
    tagline: "Colour, line & imagination",
    emoji: "🎨",
    pos: ring(3),
    pal: { grass: "#ff9fd0", grassAlt: "#ffb7e0", lip: "#e0629f", rock: "#9b6bab", sand: "#ffe5f0", accent: "#ec4899", roof: "#8b5cf6", wall: "#fff0f7", leaf: "#e2559b", leaf2: "#ff9ccf" },
    lessons: L("art", ["Lines & Shapes", "The Colour Wheel", "Light & Shadow", "Texture & Pattern", "Perspective Basics", "Portraits", "Landscapes", "Your Own Gallery"]),
  },
  {
    id: "music",
    name: "Music",
    island: "Melodia",
    tagline: "Rhythm, pitch & harmony",
    emoji: "🎵",
    pos: ring(4),
    pal: { grass: "#a98dff", grassAlt: "#c1aaff", lip: "#7c5ce0", rock: "#5d4c93", sand: "#f0e7ff", accent: "#8b5cf6", roof: "#f43f6e", wall: "#f4efff", leaf: "#7c5ce0", leaf2: "#b79cff" },
    lessons: L("music", ["Beat & Rhythm", "Notes on a Staff", "Pitch & Scales", "Melody Making", "Harmony & Chords", "Tempo & Dynamics", "Instruments of the World", "Compose a Song"]),
  },
  {
    id: "code",
    name: "Coding",
    island: "Bytea",
    tagline: "Teach machines to think",
    emoji: "💻",
    pos: ring(5),
    pal: { grass: "#5db4ff", grassAlt: "#85caff", lip: "#2b86d8", rock: "#3c4c82", sand: "#e3f1ff", accent: "#3b82f6", roof: "#22d3ee", wall: "#e9f3ff", leaf: "#2b86d8", leaf2: "#6fd0ff" },
    lessons: L("code", ["What is an Algorithm?", "Sequences & Commands", "Loops", "Conditions", "Variables", "Functions", "Debugging", "Build a Tiny Game"]),
  },
];

export const courseById = (id: string): Course => COURSES.find((c) => c.id === id) ?? COURSES[0];
export const ALL_LESSONS = COURSES.flatMap((c) => c.lessons.map((l) => ({ ...l, courseId: c.id })));
export const lessonById = (id: string) => ALL_LESSONS.find((l) => l.id === id);

export const REWARD = { xp: 40, coins: 25, tiles: 3, masteryCoins: 100 };

export const levelFromXp = (xp: number) => 1 + Math.floor(Math.sqrt(xp / 50));
export const xpForLevel = (lvl: number) => 50 * (lvl - 1) * (lvl - 1);
export const LEVEL_TITLES = ["Castaway", "Beachcomber", "Settler", "Builder", "Navigator", "Cartographer", "Architect", "Governor", "Archipelago Master", "Legend"];
export const levelTitle = (lvl: number) => LEVEL_TITLES[Math.min(lvl - 1, LEVEL_TITLES.length - 1)];
