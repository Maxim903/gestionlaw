import MiniSearch, { type SearchResult } from "minisearch";
import index from "../data/index.json";
import type { Facet, LegalDoc, SearchHit, SearchResponse, Segment } from "./types";

export const documents = (index as { documents: LegalDoc[] }).documents;

const STOP = new Set(
  "le la les de des du un une et en au aux a à l d que qui sur par pour dans ce ces son sa ses est il elle ne pas se ou".split(" "),
);

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const engine = new MiniSearch<LegalDoc>({
  fields: ["titre", "objet", "demandeur", "defendeur", "juridiction", "rg", "affaire", "texte"],
  storeFields: ["id"],
  processTerm: (term) => {
    const t = fold(term);
    return t.length < 2 || STOP.has(t) ? null : t;
  },
  tokenize: (s) => s.split(/[\s\p{P}]+/u).filter(Boolean),
  searchOptions: {
    boost: { titre: 3, demandeur: 3, defendeur: 3, rg: 3, objet: 2, juridiction: 2 },
    prefix: true,
    fuzzy: (term) => (term.length > 4 ? 0.2 : false),
    combineWith: "AND",
  },
});
engine.addAll(documents);

const byId = new Map(documents.map((d) => [d.id, d]));

function extrait(texte: string, termes: string[]): Segment[] {
  const plain = fold(texte); // même longueur que texte pour les caractères latins usuels
  const re = termes.length
    ? new RegExp(termes.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g")
    : null;
  const first = re ? plain.search(re) : -1;
  const start = Math.max(0, (first < 0 ? 0 : first) - 90);
  const end = Math.min(texte.length, start + 260);
  const win = texte.slice(start, end);
  const winPlain = plain.slice(start, end);
  const segs: Segment[] = [];
  let last = 0;
  if (re) {
    for (const m of winPlain.matchAll(re)) {
      if (m.index! > last) segs.push({ t: win.slice(last, m.index), hit: false });
      segs.push({ t: win.slice(m.index, m.index! + m[0].length), hit: true });
      last = m.index! + m[0].length;
    }
  }
  segs.push({ t: win.slice(last), hit: false });
  if (start > 0) segs[0].t = "… " + segs[0].t;
  if (end < texte.length) segs[segs.length - 1].t += " …";
  return segs;
}

function facet(docs: LegalDoc[], key: "type" | "juridiction" | "affaire"): Facet[] {
  const m = new Map<string, number>();
  for (const d of docs) m.set(d[key], (m.get(d[key]) ?? 0) + 1);
  return [...m].map(([valeur, nombre]) => ({ valeur, nombre })).sort((a, b) => b.nombre - a.nombre || a.valeur.localeCompare(b.valeur));
}

export interface Query {
  q?: string;
  type?: string[];
  juridiction?: string[];
  affaire?: string[];
  tri?: "pertinence" | "montant" | "nom";
}

export function search({ q = "", type = [], juridiction = [], affaire = [], tri = "pertinence" }: Query): SearchResponse {
  const t0 = performance.now();
  const query = q.trim();
  let hits: { doc: LegalDoc; score: number | null; terms: string[] }[];

  if (query) {
    let res: SearchResult[] = engine.search(query);
    if (!res.length) res = engine.search(query, { combineWith: "OR" }); // repli tolérant
    hits = res.map((r) => ({ doc: byId.get(r.id)!, score: r.score, terms: r.terms }));
  } else {
    hits = documents.map((doc) => ({ doc, score: null, terms: [] }));
  }

  // Les facettes reflètent la requête texte, avant filtrage.
  const pool = hits.map((h) => h.doc);
  const keep = (vals: string[], v: string) => !vals.length || vals.includes(v);
  hits = hits.filter((h) => keep(type, h.doc.type) && keep(juridiction, h.doc.juridiction) && keep(affaire, h.doc.affaire));

  if (tri === "montant") hits.sort((a, b) => (b.doc.montantMax ?? 0) - (a.doc.montantMax ?? 0));
  else if (tri === "nom" || !query) hits.sort((a, b) => a.doc.affaire.localeCompare(b.doc.affaire) || a.doc.type.localeCompare(b.doc.type));

  return {
    total: hits.length,
    corpus: documents.length,
    resultats: hits.map(({ doc: { texte, ...meta }, score, terms }) => ({
      doc: meta,
      score: score === null ? null : Math.round(score * 10) / 10,
      extrait: extrait(texte, terms),
    })) satisfies SearchHit[],
    facettes: { type: facet(pool, "type"), juridiction: facet(pool, "juridiction"), affaire: facet(pool, "affaire") },
    dureeMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}
