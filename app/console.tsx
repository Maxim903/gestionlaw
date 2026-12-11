"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Facet, SearchHit, SearchResponse } from "@/lib/types";

const EXEMPLES = ["vices cachés", "Leroy", "26/01234", "astreinte", "Tribunal de commerce"];
const FILTRES = [
  { cle: "type", label: "Type d'acte" },
  { cle: "juridiction", label: "Juridiction" },
  { cle: "affaire", label: "Affaire" },
] as const;
type CleFiltre = (typeof FILTRES)[number]["cle"];

const euros = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const ko = (n: number) => `${(n / 1024).toFixed(1).replace(".", ",")} Ko`;

export default function Console({ corpus, affaires }: { corpus: number; affaires: number }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [q, setQ] = useState(params.get("q") ?? "");
  const [filtres, setFiltres] = useState<Record<CleFiltre, string[]>>({
    type: params.getAll("type"),
    juridiction: params.getAll("juridiction"),
    affaire: params.getAll("affaire"),
  });
  const [tri, setTri] = useState(params.get("tri") ?? "pertinence");
  const [data, setData] = useState<SearchResponse | null>(null);
  const [selId, setSelId] = useState<string | null>(params.get("doc"));
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const qs = useMemo(() => {
    const s = new URLSearchParams();
    if (q.trim()) s.set("q", q.trim());
    for (const { cle } of FILTRES) filtres[cle].forEach((v) => s.append(cle, v));
    if (tri !== "pertinence") s.set("tri", tri);
    return s;
  }, [q, filtres, tri]);

  // Recherche (avec anti-rebond) + synchronisation de l'URL.
  useEffect(() => {
    const ctrl = new AbortController();
    const h = setTimeout(async () => {
      setChargement(true);
      try {
        const r = await fetch(`/api/search?${qs}`, { signal: ctrl.signal });
        if (!r.ok) throw new Error(`Erreur ${r.status}`);
        setData(await r.json());
        setErreur(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setErreur("La recherche a échoué. Réessayez.");
      } finally {
        setChargement(false);
      }
      const url = new URLSearchParams(qs);
      if (selId) url.set("doc", selId);
      router.replace(`${pathname}${url.size ? `?${url}` : ""}`, { scroll: false });
    }, 140);
    return () => { clearTimeout(h); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  const resultats = data?.resultats ?? [];
  const sel: SearchHit | undefined = resultats.find((r) => r.doc.id === selId) ?? resultats[0];

  const choisir = useCallback(
    (id: string) => {
      setSelId(id);
      const url = new URLSearchParams(qs);
      url.set("doc", id);
      router.replace(`${pathname}?${url}`, { scroll: false });
    },
    [qs, pathname, router],
  );

  // Raccourcis clavier : « / » pour chercher, ↑ ↓ pour parcourir, Échap pour effacer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dansChamp = document.activeElement === input.current;
      if (e.key === "/" && !dansChamp) { e.preventDefault(); input.current?.focus(); return; }
      if (e.key === "Escape" && dansChamp) { setQ(""); return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && resultats.length) {
        if (!dansChamp && (document.activeElement as HTMLElement)?.tagName === "SELECT") return;
        e.preventDefault();
        const i = Math.max(0, resultats.findIndex((r) => r.doc.id === sel?.doc.id));
        const j = e.key === "ArrowDown" ? Math.min(resultats.length - 1, i + 1) : Math.max(0, i - 1);
        choisir(resultats[j].doc.id);
        document.getElementById(`res-${resultats[j].doc.id}`)?.scrollIntoView({ block: "nearest" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resultats, sel, choisir]);

  const basculer = (cle: CleFiltre, v: string) =>
    setFiltres((f) => ({ ...f, [cle]: f[cle].includes(v) ? f[cle].filter((x) => x !== v) : [...f[cle], v] }));
  const nbFiltres = FILTRES.reduce((n, { cle }) => n + filtres[cle].length, 0);
  const toutEffacer = () => { setQ(""); setFiltres({ type: [], juridiction: [], affaire: [] }); setTri("pertinence"); };

  const libelleAffaire = (code: string) => {
    const d = resultats.find((r) => r.doc.affaire === code)?.doc;
    return d?.demandeur ? `${code} · ${d.demandeur.split(" ").slice(-1)[0]} c/ ${d.defendeur.split(" ").slice(-1)[0]}` : code;
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="sceau" aria-hidden>§</span>
          <div>
            <h1>GestionLaw</h1>
            <p>Console documentaire du cabinet</p>
          </div>
        </div>
        <dl className="stats">
          <div><dt>Documents</dt><dd>{corpus}</dd></div>
          <div><dt>Affaires</dt><dd>{affaires}</dd></div>
        </dl>
      </header>

      <section className="recherche">
        <div className="champ">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Partie, juridiction, n° RG, article de loi, mot du texte…"
            aria-label="Rechercher dans les documents"
            autoFocus
            spellCheck={false}
          />
          {q ? (
            <button className="effacer" onClick={() => { setQ(""); input.current?.focus(); }} aria-label="Effacer">×</button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
        <div className="exemples">
          <span>Essayez :</span>
          {EXEMPLES.map((ex) => (
            <button key={ex} onClick={() => setQ(ex)}>{ex}</button>
          ))}
        </div>
      </section>

      <main className="grille">
        <aside className="filtres" aria-label="Filtres">
          <div className="filtres-tete">
            <h2>Filtres</h2>
            {(nbFiltres > 0 || q) && <button className="lien" onClick={toutEffacer}>Tout réinitialiser</button>}
          </div>
          {FILTRES.map(({ cle, label }) => (
            <fieldset key={cle}>
              <legend>{label}</legend>
              {(data?.facettes[cle] ?? []).map((f: Facet) => (
                <label key={f.valeur} className={filtres[cle].includes(f.valeur) ? "on" : ""}>
                  <input type="checkbox" checked={filtres[cle].includes(f.valeur)} onChange={() => basculer(cle, f.valeur)} />
                  <span className="nom">{cle === "affaire" ? libelleAffaire(f.valeur) : f.valeur}</span>
                  <span className="nb">{f.nombre}</span>
                </label>
              ))}
              {/* filtres actifs absents des facettes courantes */}
              {filtres[cle].filter((v) => !data?.facettes[cle].some((f) => f.valeur === v)).map((v) => (
                <label key={v} className="on">
                  <input type="checkbox" checked onChange={() => basculer(cle, v)} />
                  <span className="nom">{v}</span><span className="nb">0</span>
                </label>
              ))}
            </fieldset>
          ))}
        </aside>

        <section className="resultats" aria-live="polite">
          <div className="resultats-tete">
            <p>
              {erreur ? <span className="erreur">{erreur}</span> : data ? (
                <><strong>{data.total}</strong> document{data.total > 1 ? "s" : ""}{q.trim() && <> pour « {q.trim()} »</>}
                  <span className="duree"> · {data.dureeMs} ms</span></>
              ) : "Chargement…"}
            </p>
            <label className="tri">
              Trier par
              <select value={tri} onChange={(e) => setTri(e.target.value)}>
                <option value="pertinence">Pertinence</option>
                <option value="montant">Montant</option>
                <option value="nom">Affaire</option>
              </select>
            </label>
          </div>

          <ol className={chargement ? "liste charge" : "liste"}>
            {resultats.map((r) => (
              <li key={r.doc.id} id={`res-${r.doc.id}`}>
                <button className={`carte ${sel?.doc.id === r.doc.id ? "active" : ""}`} onClick={() => choisir(r.doc.id)}>
                  <div className="carte-tete">
                    <span className={`badge ${r.doc.type.toLowerCase()}`}>{r.doc.type}</span>
                    <span className="aff">{r.doc.affaire}</span>
                    {r.doc.rg && <span className="rg">{r.doc.rg}</span>}
                  </div>
                  <h3>{r.doc.titre}</h3>
                  {r.doc.demandeur && <p className="parties">{r.doc.demandeur} <em>c/</em> {r.doc.defendeur}</p>}
                  <p className="extrait">
                    {r.extrait.map((s, i) => (s.hit ? <mark key={i}>{s.t}</mark> : <span key={i}>{s.t}</span>))}
                  </p>
                  <p className="pied">{r.doc.juridiction}</p>
                </button>
              </li>
            ))}
          </ol>
          {data && !resultats.length && (
            <div className="vide">
              <p>Aucun document ne correspond.</p>
              <p>Vérifiez l'orthographe, retirez un filtre ou essayez un terme plus général.</p>
              {(nbFiltres > 0 || q) && <button className="bouton" onClick={toutEffacer}>Réinitialiser la recherche</button>}
            </div>
          )}
        </section>

        <aside className="apercu" aria-label="Aperçu du document">
          {sel ? <Apercu hit={sel} freres={resultats} onChoisir={choisir} /> : <p className="muet">Sélectionnez un document.</p>}
        </aside>
      </main>
    </div>
  );
}

function Apercu({ hit, freres, onChoisir }: {
  hit: SearchHit; freres: SearchHit[]; onChoisir: (id: string) => void;
}) {
  const d = hit.doc;
  const [lies, setLies] = useState<SearchHit[]>([]);
  useEffect(() => {
    // Va chercher les pièces de l'affaire même si la recherche courante les exclut.
    const ctrl = new AbortController();
    fetch(`/api/search?affaire=${encodeURIComponent(d.affaire)}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j: SearchResponse) => setLies(j.resultats.filter((r) => r.doc.id !== d.id)))
      .catch(() => {});
    return () => ctrl.abort();
  }, [d.id, d.affaire]);

  const url = `/documents/${d.fichier}`;
  return (
    <div className="fiche">
      <div className="fiche-tete">
        <span className={`badge ${d.type.toLowerCase()}`}>{d.type}</span>
        <h2>{d.titre}</h2>
        <div className="actions">
          <a className="bouton" href={url} target="_blank" rel="noreferrer">Ouvrir</a>
          <a className="bouton secondaire" href={url} download>Télécharger</a>
        </div>
      </div>
      <dl className="meta">
        <dt>Affaire</dt><dd>{d.affaire}{d.rg && ` · ${d.rg}`}</dd>
        <dt>Juridiction</dt><dd>{d.juridiction}</dd>
        {d.demandeur && <><dt>Demandeur</dt><dd>{d.demandeur}</dd></>}
        {d.defendeur && <><dt>Défendeur</dt><dd>{d.defendeur}</dd></>}
        {d.pourPartie && <><dt>Pour</dt><dd>{d.pourPartie}</dd></>}
        <dt>Montant max. cité</dt><dd>{euros(d.montantMax)}</dd>
        <dt>Fichier</dt><dd>{d.fichier} · {d.pages} p. · {ko(d.taille)}</dd>
      </dl>
      {lies.length > 0 && (
        <div className="lies">
          <h3>Dans la même affaire</h3>
          <ul>
            {lies.map((l) => (
              <li key={l.doc.id}>
                <button onClick={() => onChoisir(l.doc.id)} disabled={!freres.some((f) => f.doc.id === l.doc.id)}
                  title={freres.some((f) => f.doc.id === l.doc.id) ? "" : "Exclu par la recherche en cours"}>
                  <span className={`badge petit ${l.doc.type.toLowerCase()}`}>{l.doc.type}</span> {l.doc.titre}
                </button>
                <a href={`/documents/${l.doc.fichier}`} target="_blank" rel="noreferrer" aria-label={`Ouvrir ${l.doc.titre}`}>↗</a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <iframe key={d.id} className="pdf" src={`${url}#view=FitH&toolbar=0`} title={d.titre} />
    </div>
  );
}
