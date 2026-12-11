export type DocType = "Assignation" | "Conclusions" | "Autre";

export interface LegalDoc {
  id: string;
  fichier: string;
  type: DocType;
  titre: string;
  objet: string | null;
  juridiction: string;
  demandeur: string;
  defendeur: string;
  pourPartie?: string;
  rg: string | null;
  affaire: string;
  montantMax: number | null;
  pages: number;
  taille: number;
  texte: string;
}

export type Segment = { t: string; hit: boolean };

export interface SearchHit {
  doc: Omit<LegalDoc, "texte">;
  score: number | null;
  extrait: Segment[];
}

export interface Facet { valeur: string; nombre: number }

export interface SearchResponse {
  total: number;
  corpus: number;
  resultats: SearchHit[];
  facettes: { type: Facet[]; juridiction: Facet[]; affaire: Facet[] };
  dureeMs: number;
}
