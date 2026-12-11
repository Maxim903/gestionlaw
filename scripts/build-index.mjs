// Extrait le texte et les métadonnées de chaque PDF de documents_pdf/,
// copie les fichiers dans public/documents/ et écrit data/index.json.
import { readdir, readFile, mkdir, copyFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "documents_pdf");
const PUB = path.join(ROOT, "public", "documents");
const OUT = path.join(ROOT, "data", "index.json");

const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
const stripRole = (s) => clean(s).replace(/\s*\((demand|défend)[^)]*\)\s*$/i, "");
const norm = (s) => stripRole(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const pick = (text, re) => clean(text.match(re)?.[1]);

function amounts(text) {
  return [...text.matchAll(/(\d{1,3}(?:[   ]\d{3})*|\d+)\s*euros/gi)]
    .map((m) => Number(m[1].replace(/\D/g, "")));
}

function parse(file, text) {
  const t = clean(text);
  const juridiction = pick(t, /((?:Tribunal|Cour|Conseil)\s+(?:judiciaire|de commerce|d'appel|de prud'hommes)\s+(?:de |d')?[A-ZÀ-Ý][\wÀ-ÿ'-]+)/);
  const all = amounts(t);
  const base = {
    id: path.basename(file, ".pdf"),
    fichier: file,
    juridiction: juridiction || "Non précisée",
    montantMax: all.length ? Math.max(...all) : null,
    texte: t,
  };

  if (/^ASSIGNATION/.test(t)) {
    const demandeur = pick(t, /À la requête de (.+?), ayant pour avocat/);
    const defendeur = pick(t, /donné assignation à (.+?) d'avoir à comparaître/);
    const objet = pick(t, /devant le .+? – (.+?) L'AN/);
    return { ...base, type: "Assignation", titre: `Assignation – ${objet}`, objet, demandeur, defendeur, rg: null };
  }
  if (/^CONCLUSIONS/.test(t)) {
    const nature = pick(t, /^(CONCLUSIONS[A-ZÀ-Ý' ]*?) (?:Tribunal|Cour|Conseil)/);
    const rg = pick(t, /(RG n° [\w/]+)/);
    const pour = pick(t, /POUR : (.+?), ayant pour avocat/);
    const contre = pick(t, /CONTRE : (.+?), ayant pour avocat/);
    const pourDemande = /\(demand/i.test(pour);
    return {
      ...base, type: "Conclusions",
      titre: nature.charAt(0) + nature.slice(1).toLowerCase(),
      objet: null, rg, pourPartie: stripRole(pour),
      demandeur: stripRole(pourDemande ? pour : contre),
      defendeur: stripRole(pourDemande ? contre : pour),
    };
  }
  return { ...base, type: "Autre", titre: base.id, objet: null, demandeur: "", defendeur: "", rg: null };
}

const files = (await readdir(SRC)).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
await mkdir(PUB, { recursive: true });
await mkdir(path.dirname(OUT), { recursive: true });

const docs = [];
for (const file of files) {
  const buf = await readFile(path.join(SRC, file));
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  const { size } = await stat(path.join(SRC, file));
  await copyFile(path.join(SRC, file), path.join(PUB, file));
  docs.push({ ...parse(file, text), pages: totalPages, taille: size });
}

// Regroupe les documents d'une même affaire (mêmes parties).
const affaires = new Map();
for (const d of docs) {
  if (!d.demandeur) { d.affaire = d.id; continue; }
  const key = `${norm(d.demandeur)}|${norm(d.defendeur)}`;
  if (!affaires.has(key)) affaires.set(key, `AFF-${String(affaires.size + 1).padStart(3, "0")}`);
  d.affaire = affaires.get(key);
}
// Propage le RG des conclusions à toute l'affaire.
for (const d of docs) {
  if (!d.rg) d.rg = docs.find((o) => o.affaire === d.affaire && o.rg)?.rg ?? null;
}

await writeFile(OUT, JSON.stringify({ genereLe: new Date().toISOString(), documents: docs }, null, 1));
console.log(`Index : ${docs.length} documents, ${affaires.size} affaires → data/index.json`);
