# Le projet Passkeys

## Présentation

Un gestionnaire de mots de passe inspiré de KeePass. Un serveur alimente les
navigateurs de tous les appareils (ordinateur, tablette, téléphone) et de
toutes les plates-formes. Il conserve les coffres-forts chiffrés sans jamais
connaître leurs clés : le déchiffrement n'a lieu que dans le navigateur.

## Mise en œuvre rapide

Avec Node.js 22.13 ou plus récent :

```bash
git clone https://github.com/ChristianQueinnec/passkeys.git
cd passkeys/
npm install
node scripts/quickstart.mjs
```

Le script crée un compte si `data/users.json` n'existe pas et imprime les
informations de connexion : notez-les. Ouvrez l'URL indiquée (normalement
`http://localhost:3000/`), connectez-vous, puis inventez la clé de votre
coffre.

Pour une version construite : `npm run build` puis `make run`. **Attention**,
`make run` écrase `data/users.json` et `.env`. De même, les tests de bout en
bout (`npm run test:e2e`, `npm run tests`) effacent le contenu de `data/`.

## Stockage des coffres-forts

Par défaut, les versions des coffres-forts sont stockées dans le répertoire
`data/` du serveur. Il est possible d'utiliser Google Drive avec
`STORAGE_PROVIDER=google-drive`, `GOOGLE_DRIVE_CLIENT_ID`,
`GOOGLE_DRIVE_CLIENT_SECRET` et `GOOGLE_DRIVE_REFRESH_TOKEN` ;
`GOOGLE_DRIVE_FOLDER_ID` choisit un dossier parent.

Passkeys crée un sous-dossier par utilisateur et y conserve les fichiers
`.vault`. Le fichier local `data/users.json` reste nécessaire.

## Import depuis KeePass

Exportez vos informations en CSV, disons `pass.csv`, puis :

```bash
cd KeePass2Passkeys/
npm install
npm run convert -- ../pass.csv ../data/VOTRE_LOGIN/init.vault
```

Supprimez `pass.csv`. Dans le navigateur, synchronisez (ou déverrouillez) le
coffre, **enregistrez-le** pour le chiffrer, puis supprimez `init.vault`
depuis l'historique.

## Limites connues

- Le changement de clé d'un coffre déjà enregistré échoue, malgré le message
  de succès.
- La recherche ne porte que sur les titres et les tags.
- La page ne peut pas être chargée sans réseau.
- Le verrouillage automatique abandonne les modifications non enregistrées.

Voir le [guide de l'utilisateur](guide-utilisateur.md) et le
[README](README.md).
