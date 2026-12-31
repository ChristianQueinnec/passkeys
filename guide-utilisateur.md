---
title: "Guide de l'utilisateur"
---

# Guide de l'utilisateur Passkeys

**Version 0.1.34** | décembre 2026

Passkeys conserve vos mots de passe dans un coffre chiffré et déchiffré dans
votre navigateur. Le serveur ne voit jamais la clé de votre coffre.

## Deux mots de passe

- **Mot de passe de connexion** : vous identifie auprès du serveur (au moins
  8 caractères).
- **Clé du coffre** (mot de passe maître) : déchiffre le coffre. Elle n'est
  jamais transmise. **Si vous la perdez, le coffre est irrécupérable.**

## Se connecter et déverrouiller

1. Ouvrez l'adresse de votre serveur, saisissez nom d'utilisateur et mot de
   passe.
2. Ne cochez **Faire confiance à cet appareil** que sur votre propre
   appareil. Vous restez connecté jusqu'à 24 heures (sinon 2 heures) et le
   navigateur garde une copie chiffrée du coffre, même après déconnexion.
3. Saisissez la clé et cliquez sur **Déverrouiller mon coffre**. S'il
   n'existe pas encore de coffre, la clé saisie devient la sienne.

L'icône œil affiche ou masque un mot de passe.

### Verrouillage et déverrouillage rapide

Après 15 minutes sans frappe, clic ni toucher, le coffre se verrouille.
**Les modifications non enregistrées sont rétablies au déverrouillage.**
Pendant 60 minutes après le déverrouillage, le **Déverrouillage rapide**
demande seulement les premiers ou derniers caractères de la clé, en nombre
exactement égal à celui demandé (3 ou 4). Après 3 erreurs, il est désactivé
et la clé complète est demandée.

Ces deux délais se règlent dans le menu, **Délais de sécurité**. Ils ne sont
mémorisés que sur un appareil sûr.

## Trouver une entrée

- La **Vue Dossier** montre vos groupes comme des dossiers, la **Vue Liste**
  toutes les entrées. Un téléphone tenu verticalement démarre en vue liste.
- La recherche porte sur les **titres et les tags**, sans tenir compte de la
  casse. Cochez **Recherche étendue** dans le menu pour chercher aussi dans les
  noms d'utilisateur, les URL et les notes (ce choix est mémorisé sur un
  appareil sûr). En vue dossier, après un clic sur un dossier, elle se limite à
  celui-ci.

Dans une liste, des boutons copient le nom d'utilisateur ou le mot de passe,
ou affichent les détails. Un titre souligné ouvre le site.

Dans les détails, cliquez sur le mot de passe masqué pour le voir pendant
5 secondes. Le presse-papier est effacé 10 secondes après une copie.

## Modifier les entrées

- **+ Ajouter une entrée** : seul le titre est obligatoire.
- Dans les détails : **Modifier les détails** ou **Supprimer
  définitivement**.
- **Groupe / Dossier** est un chemin comme `travail/emails`. Saisir un
  nouveau chemin crée les dossiers.
- Les **tags** sont séparés par des virgules. Les **notes** acceptent le
  Markdown.
- Le champ nom d'utilisateur suggère les adresses e-mail employées par au
  moins 3 autres entrées ; vous pouvez saisir autre chose.
- **Générer un mot de passe** produit `XXXX-XXXX.XXXX;XXXX=XXXX`, sans
  caractères ambigus (`O`, `0`, `I`, `l`, `1`, `i`). L'éditeur affiche le mot
  de passe en clair.

### Organiser les dossiers

Glissez une entrée sur un dossier pour la déplacer (sur **Coffre Principal**
pour la sortir de tout groupe). Sélectionnez un dossier puis **Renommer le
groupe** pour le renommer avec ses sous-dossiers. Reprendre un nom existant
fusionne les deux, après avertissement.

## Enregistrer

Après un changement, cliquez sur **Enregistrer les modifications**. Rien
n'est enregistré sur le serveur auparavant.

Passkeys demande confirmation avant que vous perdiez votre travail : à la
déconnexion, en quittant ou rechargeant la page, en fermant une entrée en
cours de modification, et avant d'écraser une version plus récente enregistrée
ailleurs. Certains navigateurs mobiles n'affichent pas l'avertissement à la
fermeture de la page.

Le verrouillage automatique et l'expiration de la session ne font pas perdre
votre travail : déverrouillez (après vous être reconnecté si demandé) et vos
modifications reviennent, y compris la saisie en cours dans une entrée. Elles
ne sont conservées qu'en mémoire : recharger ou fermer la page, ou vous
déconnecter, les abandonne.

Si un bandeau signale une version plus récente, **Synchroniser maintenant**
la charge et abandonne vos modifications, après confirmation.

## Historique

L'**Historique du coffre** liste les versions enregistrées (date, taille).
Pour chacune, vous pouvez :

- la **télécharger** (bouton flèche) : vous obtenez le fichier tel qu'il est
  enregistré sur le serveur, toujours chiffré ;
- la **supprimer**.

L'application ne permet pas de restaurer une version. Une version marquée ⚠️
n'est **pas chiffrée** : le fichier téléchargé montre vos mots de passe en
clair. Supprimez-la après avoir enregistré votre coffre.

## Menu utilisateur

Cliquez sur votre nom :

- **Changer le mot de passe de connexion**
- **Synchroniser avec le serveur**
- **Recherche étendue** : voir ci-dessus, « Trouver une entrée »
- **Délais de sécurité**
- **Changer le mot de passe du coffre** : saisissez la clé actuelle, puis deux
  fois la nouvelle. Une connexion au serveur est nécessaire. Les anciennes
  versions de l'historique restent chiffrées avec l'ancienne clé.
- **Importer un coffre** : ajoute les entrées d'un fichier JSON. Importer
  deux fois le même fichier peut créer des doublons. Enregistrez ensuite.
- **Exporter vers KeePass** : télécharge un fichier CSV. **Il contient tous
  vos mots de passe en clair** ; détruisez-le après usage.
- **Aide & Documentation**, **À propos de Passkeys**, **Se déconnecter**

## Hors ligne

Si la connexion tombe alors que Passkeys est ouvert, vous pouvez continuer ;
un bandeau signale le mode hors ligne.

- Gardez la page ouverte : elle ne peut pas être chargée sans réseau.
- Rien n'est envoyé automatiquement. De retour en ligne, cliquez sur
  **Enregistrer les modifications**. Recharger la page avant cela fait
  perdre les changements.

## Messages

Chaque message temporaire a un bouton de fermeture. Le bandeau hors ligne
reste affiché tant que la situation dure.

## Dépannage

- **Coffre impossible à déverrouiller** : vérifiez la clé (casse comprise).
- **Trop de tentatives** : après 5 échecs de connexion, attendez 15 minutes.
- **Copie restée sur un appareil partagé** : effacez les données du site dans
  les réglages du navigateur.

## Installer un serveur

Voir [LISEZ-MOI](https://github.com/ChristianQueinnec/passkeys/blob/main/LISEZ-MOI.md).
