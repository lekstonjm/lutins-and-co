# Lutins & Co

Jeu de poche LCD façon années 80, en PWA (HTML/CSS/JS, sans dépendance).

Un tuyau d'usine envoie des cadeaux à un rythme aléatoire sur le tapis du haut.
Deux lutins montent et descendent sur une échelle à chaque bout des tapis. Ils
doivent attraper les cadeaux avant qu'ils tombent. Un cadeau attrapé est posé
automatiquement sur le tapis du dessous. Au bout du dernier tapis, il part dans
le traîneau. Chaque tapis a sa propre vitesse.

## Commandes
| | Lutin gauche | Lutin droit |
|---|---|---|
| Mobile (paysage) | stick vertical gauche | stick vertical droit |
| Clavier | W (ou Z) / S | ↑ / ↓ (ou O / L) |

START (Espace/Entrée) : jouer · P : pause · M : son.
Sur l'écran titre, les sticks choisissent le niveau parmi ceux débloqués.

## Règles
- +1 point par cadeau attrapé, +3 par cadeau livré dans le traîneau.
- 3 cadeaux cassés = GAME OVER. Finir un niveau efface une faute.
- Niveau 1 : 4 tapis, cadeaux réguliers, par vagues (tuto).
- Niveau 2 : 4 tapis, arrivées imprévisibles, cadeaux souvent coup sur coup.
- Niveau 3 : 4 tapis + bombes. Niveaux 4 à 8 : 6 tapis + bombes, de plus en plus vite.
- Bombes : ne pas les attraper ! Une bombe non attrapée tombe sur le tapis du dessous
  (+1 point à chaque bout de tapis évité). Un lutin qui la touche la fait exploser (= 1 faute).
- 8 niveaux en tout. Ensuite ils recommencent, plus vite.
  Les réglages sont dans `LEVELS` (`game.js`).

## Lancer
```bash
python3 -m http.server 8000
```
Ouvrir http://localhost:8000. Pour l'installer sur mobile, il faut un hébergement en HTTPS (GitHub Pages par exemple).
