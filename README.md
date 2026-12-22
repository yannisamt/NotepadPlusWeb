# NotepadPlusWeb

Éditeur de texte et de code 100 % côté client. Aucun serveur, aucun envoi de fichiers, aucune dépendance en ligne.

## Lancer
- **Simple** : ouvrir `index.html` dans le navigateur.
- **Recommandé** (installation et mode hors ligne) : servir le dossier, puis ouvrir http://localhost:8000

      python3 -m http.server 8000

## Fonctions
- Menus : Fichier, Édition, Recherche, Affichage, Encodage, Langage, Paramètres, Outils, Macro, Exécution, Modules, Fenêtre, ?
- Onglets, deux vues (déplacer, cloner), session restaurée avec les documents non enregistrés
- Coloration syntaxique, pliage, multi-curseur, mode colonne, auto-complétion, langage défini par l'utilisateur
- Rechercher / remplacer (normal, étendu, regex), dossiers, marques, styles, signets
- Encodages (ANSI, UTF-8, UCS-2, pages de codes) et fins de ligne
- Macros, raccourcis configurables, thèmes clair / sombre / système, couleur d'accent, import / export
- Liste des fonctions, carte du document, espace de travail, historique du presse-papiers, table ASCII
- Modules intégrés : MIME, convertisseur, JSON / XML, comparaison ; empreintes MD5 et SHA

## Limites dues au navigateur
- Enregistrement direct, renommage, suppression et surveillance d'un fichier : Chrome ou Edge.
  Ailleurs, « Enregistrer » télécharge le fichier.
- Ctrl+N, Ctrl+W et Ctrl+T sont réservés : utiliser Alt+N et Alt+W.
- La lecture du presse-papiers par les menus demande une autorisation ; Ctrl+V fonctionne toujours.
- Les extensions natives de l'éditeur de bureau ne peuvent pas être chargées ; « Exécuter » ouvre une adresse web
  ou lance du JavaScript isolé.
- Pas de correcteur orthographique intégré ni de « toujours au premier plan ».
- « Remplacer dans un dossier » ouvre les fichiers modifiés ; ils sont écrits avec « Enregistrer tout ».

## Structure
    index.html          page
    css/metro.css       thème de base
    css/app.css         extensions
    css/icons.css       icônes (générées depuis img/icons)
    js/                 code de l'application, un fichier par domaine
    img/                icône de l'application et icônes SVG
    vendor/ace/         moteur d'édition Ace 1.45.2 (BSD, voir LICENSE)
    manifest.webmanifest, sw.js   installation et hors ligne
