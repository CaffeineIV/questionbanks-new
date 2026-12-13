export type QType = "mcq" | "tf" | "saq";

export interface Section {
  id: string;
  title: string;
  mcq: number;
  tf: number;
  saq: number;
}

export interface Module {
  id: string;
  code: string;
  name: string;
  accent: string;
  blurb: string;
}

export interface Bank {
  id: string;
  module: string;
  kind: string;
  title: string;
  initials: string;
  color: string;
  dark: string;
  light: string;
  thick: number;
  sections: Section[];
}

export interface Question {
  id: string;
  bankId: string;
  sectionId: string;
  sectionTitle: string;
  type: QType;
  text: string;
  options?: string[];
  correct?: number | boolean;
  model?: string;
}

type Row = [string, number, number, number];
const S = (bankId: string, rows: Row[]): Section[] =>
  rows.map(([title, mcq, tf, saq], i) => ({ id: `${bankId}-${i}`, title, mcq, tf, saq }));

export const BANKS: Bank[] = [
  {
    id: "mdc401-past",
    module: "mdc401",
    kind: "Past papers",
    title: "MDC-401 Past Exams",
    initials: "MP",
    color: "#7c5cf0",
    dark: "#4b30b8",
    light: "#a58cff",
    thick: 52,
    sections: S("mdc401-past", [
      ["2019 Final Exam", 60, 10, 8],
      ["2020 Midterm", 45, 8, 6],
      ["2020 Final Exam", 62, 10, 8],
      ["2021 Midterm", 44, 6, 6],
      ["2021 Final Exam", 64, 12, 8],
      ["2022 Midterm", 40, 8, 5],
      ["2022 Final Exam", 66, 10, 9],
      ["2023 Final Exam", 58, 8, 7],
    ]),
  },
  {
    id: "ped402-past",
    module: "ped402",
    kind: "Past papers",
    title: "PED-402 Past Papers",
    initials: "PP",
    color: "#22a85a",
    dark: "#146b39",
    light: "#5fdc90",
    thick: 40,
    sections: S("ped402-past", [
      ["2021 Final", 50, 6, 6],
      ["2022 Midterm", 36, 4, 4],
      ["2022 Final", 52, 8, 6],
      ["2023 Midterm", 34, 6, 4],
      ["2023 Final", 54, 6, 7],
    ]),
  },
  {
    id: "ped402-dept",
    module: "ped402",
    kind: "Departments",
    title: "PED-402 Department Questions",
    initials: "PD",
    color: "#3a56e8",
    dark: "#2433a6",
    light: "#7f94ff",
    thick: 48,
    sections: S("ped402-dept", [
      ["Normal Growth and Development in Children", 17, 0, 10],
      ["Abnormal Development", 2, 0, 1],
      ["Abnormal Head Size: Microcephaly and Macrocephaly", 1, 0, 1],
      ["Vitamin D Deficiency: Rickets", 1, 0, 1],
      ["Micronutrients and Micronutrient Deficiencies", 1, 0, 1],
      ["Protein-Energy Malnutrition", 14, 1, 3],
      ["Childhood Obesity", 20, 0, 3],
      ["Neonatal Jaundice", 32, 1, 4],
      ["Immunization Schedule", 28, 0, 3],
      ["Diarrheal Diseases and Dehydration", 40, 0, 5],
      ["Congenital Heart Disease", 35, 1, 4],
      ["Pediatric Respiratory Infections", 47, 0, 4],
    ]),
  },
  {
    id: "sur301-dept",
    module: "sur301",
    kind: "Departments",
    title: "SUR-301 Department Questions",
    initials: "SD",
    color: "#e5474f",
    dark: "#a2272f",
    light: "#ff8a8f",
    thick: 44,
    sections: S("sur301-dept", [
      ["Preoperative Assessment", 18, 2, 3],
      ["Wound Healing and Care", 22, 4, 3],
      ["Acute Abdomen", 30, 3, 5],
      ["Hernias", 16, 2, 2],
      ["Trauma Principles (ATLS)", 26, 2, 4],
      ["Breast and Thyroid Surgery", 20, 2, 3],
    ]),
  },
  {
    id: "asthma",
    module: "resp220",
    kind: "Lectures",
    title: "Bronchial asthma",
    initials: "BA",
    color: "#ee6a4f",
    dark: "#b0412b",
    light: "#ffa08d",
    thick: 30,
    sections: S("asthma", [
      ["Definition and Epidemiology", 6, 2, 1],
      ["Pathophysiology", 9, 2, 2],
      ["Clinical Features", 8, 3, 1],
      ["Diagnosis and Spirometry", 10, 1, 2],
      ["Acute Exacerbation", 9, 1, 2],
      ["Chronic Management", 12, 2, 2],
    ]),
  },
  {
    id: "mdc401-lec",
    module: "mdc401",
    kind: "Lectures",
    title: "MDC-401 [Lecture Questions]",
    initials: "LQ",
    color: "#e0a02a",
    dark: "#a56f10",
    light: "#ffd27a",
    thick: 46,
    sections: S("mdc401-lec", [
      ["Lecture 1: Introduction to Medicine", 12, 2, 2],
      ["Lecture 2: Clinical Reasoning", 14, 2, 2],
      ["Lecture 3: Evidence-Based Practice", 11, 4, 2],
      ["Lecture 4: Medical Ethics", 13, 3, 3],
      ["Lecture 5: Communication Skills", 10, 2, 3],
      ["Lecture 6: Patient Safety", 15, 3, 2],
      ["Lecture 7: Public Health Basics", 12, 2, 2],
    ]),
  },
  {
    id: "cardio",
    module: "cvs210",
    kind: "Lectures",
    title: "Cardiology Essentials",
    initials: "CE",
    color: "#1fa89a",
    dark: "#12756b",
    light: "#5eebdc",
    thick: 36,
    sections: S("cardio", [
      ["ECG Basics", 14, 2, 2],
      ["Heart Failure", 16, 2, 3],
      ["Ischemic Heart Disease", 18, 3, 3],
      ["Arrhythmias", 12, 2, 2],
      ["Valvular Disease", 10, 2, 2],
    ]),
  },
  {
    id: "renal",
    module: "ren230",
    kind: "Lectures",
    title: "Renal Physiology",
    initials: "RP",
    color: "#4b9be8",
    dark: "#2a68ad",
    light: "#98ccff",
    thick: 32,
    sections: S("renal", [
      ["Glomerular Filtration", 9, 2, 2],
      ["Tubular Transport", 11, 3, 1],
      ["Acid–Base Balance", 14, 2, 2],
      ["Water and Sodium Homeostasis", 10, 2, 2],
    ]),
  },
  {
    id: "mdc401-dept",
    module: "mdc401",
    kind: "Departments",
    title: "MDC-401 Department Questions",
    initials: "MD",
    color: "#c2478f",
    dark: "#8a2a64",
    light: "#ff8fcd",
    thick: 42,
    sections: S("mdc401-dept", [
      ["Diabetes Mellitus", 24, 2, 4],
      ["Hypertension", 20, 3, 3],
      ["Anemia", 18, 2, 3],
      ["Thyroid Disorders", 16, 2, 3],
      ["Chronic Kidney Disease", 22, 2, 4],
    ]),
  },
  {
    id: "sur301-past",
    module: "sur301",
    kind: "Past papers",
    title: "SUR-301 Past Papers",
    initials: "SP",
    color: "#8a5a3c",
    dark: "#5a3722",
    light: "#d9a07a",
    thick: 36,
    sections: S("sur301-past", [
      ["2021 Final", 48, 6, 6],
      ["2022 Midterm", 34, 4, 4],
      ["2022 Final", 50, 6, 6],
      ["2023 Final", 52, 6, 7],
    ]),
  },
];

export const MODULES: Module[] = [
  { id: "mdc401", code: "MDC-401", name: "Internal Medicine", accent: "#a58cff", blurb: "Exams, lectures and department sets" },
  { id: "ped402", code: "PED-402", name: "Pediatrics", accent: "#5fdc90", blurb: "Papers and department questions" },
  { id: "sur301", code: "SUR-301", name: "General Surgery", accent: "#ff8a8f", blurb: "Papers and department questions" },
  { id: "cvs210", code: "CVS-210", name: "Cardiovascular", accent: "#5eebdc", blurb: "Lecture question banks" },
  { id: "resp220", code: "RSP-220", name: "Respiratory", accent: "#ffa08d", blurb: "Lecture question banks" },
  { id: "ren230", code: "REN-230", name: "Renal", accent: "#98ccff", blurb: "Lecture question banks" },
];

export const TYPE_LABEL: Record<QType, string> = { mcq: "MCQ", tf: "T/F", saq: "SAQ" };

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

const cache = new Map<string, Question[]>();

export function bankQuestions(bank: Bank): Question[] {
  const hit = cache.get(bank.id);
  if (hit) return hit;
  const out: Question[] = [];
  for (const sec of bank.sections) {
    const t = sec.title.replace(/^Lecture \d+: /, "");
    for (let i = 0; i < sec.mcq; i++) {
      const id = `${sec.id}-mcq-${i}`;
      const base = [
        `It is the most common presentation seen in clinical practice`,
        `It is only ever seen in elderly patients`,
        `It has no relationship to the underlying mechanism`,
        `It never requires any further evaluation`,
      ];
      const shift = hash(id) % 4;
      const options = base.map((_, k) => base[(k + shift) % 4]);
      out.push({
        id,
        bankId: bank.id,
        sectionId: sec.id,
        sectionTitle: sec.title,
        type: "mcq",
        text: `Sample question ${i + 1}: which of the following best describes a key concept in “${t}”?`,
        options,
        correct: options.indexOf(base[0]),
      });
    }
    for (let i = 0; i < sec.tf; i++) {
      const id = `${sec.id}-tf-${i}`;
      out.push({
        id,
        bankId: bank.id,
        sectionId: sec.id,
        sectionTitle: sec.title,
        type: "tf",
        text: `Sample statement ${i + 1}: “${t}” is always managed in exactly the same way in every patient.`,
        correct: hash(id) % 2 === 0,
      });
    }
    for (let i = 0; i < sec.saq; i++) {
      const id = `${sec.id}-saq-${i}`;
      out.push({
        id,
        bankId: bank.id,
        sectionId: sec.id,
        sectionTitle: sec.title,
        type: "saq",
        text: `Sample question ${i + 1}: briefly explain the main points a student should know about “${t}”.`,
        model: `A strong answer defines the topic, lists its main features, and states how it is assessed and managed.`,
      });
    }
  }
  cache.set(bank.id, out);
  return out;
}

export function bankCounts(bank: Bank) {
  let mcq = 0,
    tf = 0,
    saq = 0;
  for (const s of bank.sections) {
    mcq += s.mcq;
    tf += s.tf;
    saq += s.saq;
  }
  return { mcq, tf, saq, total: mcq + tf + saq };
}

export function sectionTotal(s: Section) {
  return s.mcq + s.tf + s.saq;
}

export function findQuestion(id: string): Question | undefined {
  for (const b of BANKS) {
    const q = bankQuestions(b).find((x) => x.id === id);
    if (q) return q;
  }
  return undefined;
}
