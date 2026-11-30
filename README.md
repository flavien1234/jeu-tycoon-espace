# Astrofab — usine spatiale

Jeu de construction et d'automatisation d'usine en 2D vue du dessus, conçu pour être joué **au doigt sur iPad** (fonctionne aussi à la souris).

Vous débarquez sur Kepler-7b avec une petite base. Il faut extraire les minerais, les transporter sur des tapis, les fondre, assembler des composants et débloquer des technologies, jusqu'à construire une plateforme de lancement et le vaisseau qui vous ramènera dans l'espace. Après le lancement, la partie continue en mode libre.

## Jouer

Aucune installation ni compilation : c'est du HTML/JavaScript pur.

- **En local** : ouvrez `index.html` dans un navigateur.
- **Sur iPad** : hébergez le dossier (par exemple avec GitHub Pages : *Settings → Pages → Deploy from branch*), ouvrez l'URL dans Safari, puis *Partager → Sur l'écran d'accueil* pour jouer en plein écran.

La partie est sauvegardée automatiquement dans le navigateur (toutes les 20 s et à la fermeture).

## Commandes

| Geste | Action |
|---|---|
| Deux doigts | Déplacer la carte |
| Pincer | Zoomer |
| Toucher (sans outil) | Sélectionner un bâtiment : état, recettes, cadences |
| Toucher (avec outil) | Poser l'aperçu ; glisser pour l'ajuster ; ✓ ou toucher l'aperçu pour construire |
| Glisser (tapis) | Tracer une ligne de tapis, les virages sont automatiques |
| ⟳ / ✕ | Pivoter / annuler |
| ⛏ Démolir | Toucher ou glisser, puis ✓ (matériaux remboursés) |
| ❚❚ 1× 2× 4× | Pause et vitesse de simulation |

Au clavier : `R` pivoter, `Entrée` valider, `Échap` annuler, `Espace` pause, molette pour zoomer, clic droit pour déplacer la carte.

## Contenu

- **13 bâtiments** : tapis, tapis rapide, répartiteur, croisement, foreuse, foreuse lourde, four, assembleur, assembleur avancé, pylône, panneau solaire, accumulateur, plateforme de lancement (+ la base).
- **Chaînes de production** : fer, cuivre, silicate → plaques et silicium ; engrenages, câbles, circuits, batteries, processeurs ; puis plaques de coque, propulseurs et modules de navigation pour le vaisseau.
- **Électricité** : réseaux de pylônes, cycle jour/nuit de 5 min, panneaux solaires (rendement réduit dans la poussière), accumulateurs pour la nuit.
- **Exploration** : brouillard levé autour des constructions, gisements qui s'épuisent, lithium et titane dans des zones éloignées, avec roches et crevasses.
- **10 technologies**, **14 objectifs** guidés et un tutoriel pas à pas.
- **Lisibilité** : icônes d'état sur les machines (manque d'électricité, ingrédient manquant, sortie bloquée, gisement épuisé), tapis saturés bordés d'orange, cadences par minute dans les panneaux.

## Structure

```
index.html        page et interface
css/style.css     styles (adaptés tablette, paysage et portrait)
js/data.js        objets, recettes, bâtiments, technologies
js/world.js       génération de la carte et brouillard
js/sim.js         simulation : tapis, machines, électricité, statistiques
js/render.js      rendu Canvas : terrain, bâtiments, animations, nuit
js/input.js       gestes tactiles, aperçus, tracé des tapis
js/ui.js          panneaux, barre d'outils, fenêtres
js/progress.js    recherche, objectifs, tutoriel
js/main.js        sauvegarde, sons, boucle de jeu
```
