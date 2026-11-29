# MIKA.VO2

Application web pour créer sa propre vidéo publicitaire : brief, scénario écrit par l'IA, montage scène par scène, agent IA, export MP4 ou WebM.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | L'application complète (une seule page) |
| `server.js` | Petit serveur : affiche l'application et relaie les demandes IA avec ta clé |
| `Dockerfile` | Permet à Google Cloud de lancer le serveur |
| `package.json` | Informations du projet (aucune dépendance à installer) |

## Étape 1 : mettre les fichiers sur GitHub

1. Sur github.com, clique sur **New repository**, nomme-le `mika-vo2`, puis **Create repository**.
2. Clique sur **uploading an existing file**, glisse les 5 fichiers (`index.html`, `server.js`, `Dockerfile`, `package.json`, `README.md`) puis **Commit changes**.
   Si tu as le fichier ZIP, extrais-le d'abord : GitHub ne lit pas le contenu d'un ZIP.

## Étape 2 : obtenir une clé pour l'IA

1. Crée un compte sur console.anthropic.com et ajoute un moyen de paiement.
2. Dans **API keys**, crée une clé et garde-la de côté.
3. Fixe une limite de dépense mensuelle dans les réglages de la console. C'est ta protection principale : toute personne qui ouvre ton site utilise ta clé.

## Étape 3 : déployer sur Google Cloud depuis GitHub

1. Va sur console.cloud.google.com, crée un projet et active la facturation (Cloud Run a une offre gratuite, vérifie les conditions actuelles).
2. Ouvre **Cloud Run** puis **Create service**.
3. Choisis **Continuously deploy from a repository**, puis **Set up with Cloud Build**. Autorise GitHub et sélectionne ton dépôt `mika-vo2`, branche `main`, type de build **Dockerfile**.
4. Région : `europe-west1` (ou la plus proche de tes clients). Authentication : **Allow unauthenticated invocations**.
5. Ouvre **Container(s), Volumes, Networking, Security**, onglet **Variables & Secrets**, et ajoute :
   - `ANTHROPIC_API_KEY` = ta clé (idéalement via Secret Manager, option « Reference a secret »).
   - facultatif : `DAILY_LIMIT` (500 par défaut, demandes IA par jour pour tout le site) et `RATE_LIMIT` (40 par défaut, par visiteur et par 10 minutes).
6. Clique sur **Create**. Google te donne une adresse en `.run.app`. Chaque modification poussée sur GitHub redéploie l'application.

Les noms des boutons peuvent changer légèrement dans la console Google.

## Sans serveur (sans IA)

`index.html` fonctionne aussi seul sur un hébergement statique (Firebase Hosting, GitHub Pages…). L'IA est alors désactivée : il reste « Scénario de base », le montage manuel, l'aperçu et l'export vidéo.

## Tester sur ton ordinateur

```
ANTHROPIC_API_KEY=ta_cle node server.js
```
puis ouvre http://localhost:8080 (Node 20 ou plus récent).

## Bon à savoir

- Le projet est enregistré dans le navigateur de chaque visiteur, pas sur le serveur.
- La musique est générée dans le navigateur. La voix off se joue dans l'aperçu mais n'est pas incluse dans le fichier exporté.
- L'export se fait en temps réel : l'onglet doit rester visible pendant toute la durée de la vidéo.
- Les modèles utilisés se changent avec `MODEL_QUICK`, `MODEL_DEFAULT` et `MODEL_COMPLEX`.
- Le serveur limite le nombre de demandes, mais n'a pas de comptes utilisateurs. Si tu veux un accès réservé à tes clients, il faut ajouter une connexion.
