# GestionLaw — Console documentaire

Console de recherche dans les actes du cabinet (assignations, conclusions…), en Next.js, prête pour Vercel.

## Fonctionnalités

- **Recherche plein texte** dans le contenu des PDF : insensible aux accents, tolérante aux fautes de frappe (« leroi » trouve « Leroy »), recherche par préfixe, mots surlignés dans un extrait.
- **Métadonnées extraites automatiquement** : type d'acte, juridiction, parties, n° RG, montant le plus élevé cité.
- **Regroupement par affaire** : les conclusions sont rattachées à l'assignation des mêmes parties, avec le n° RG partagé.
- **Filtres** par type, juridiction et affaire, avec compteurs, et **tri** par pertinence, montant ou affaire.
- **Aperçu** du PDF intégré, ouverture, téléchargement, liste des pièces de la même affaire.
- URL partageable (la recherche et le document sélectionné sont dans l'adresse).
- Raccourcis : `/` pour chercher, `↑` `↓` pour parcourir, `Échap` pour effacer.
- **Protection par mot de passe** (optionnelle) sur toute l'application, PDF compris.

## Ajouter des documents

Déposez les PDF dans `documents_pdf/`, puis committez. Au build, `scripts/build-index.mjs` extrait le texte, génère `data/index.json` et copie les fichiers dans `public/documents/`.
Les PDF sont reconnus comme assignation ou conclusions à partir de leur premier mot. Les autres sont indexés avec le type « Autre » : la recherche plein texte fonctionne aussi pour eux.

## Développement local

```bash
npm install
npm run dev
```

## Déploiement sur Vercel

1. Sur vercel.com : **Add New… → Project**, puis importez le dépôt GitHub `gestionlaw`.
2. Le framework Next.js est détecté automatiquement, aucun réglage de build n'est nécessaire.
3. Dans **Settings → Environment Variables**, ajoutez :
   - `CONSOLE_PASSWORD` : mot de passe d'accès (fortement recommandé, sinon la console et les PDF sont publics) ;
   - `CONSOLE_USER` : identifiant (facultatif, `cabinet` par défaut).
4. Déployez. Chaque push sur la branche de production redéploie et réindexe les documents.

Les pages envoient un en-tête `X-Robots-Tag: noindex` pour ne pas être référencées par les moteurs de recherche.
