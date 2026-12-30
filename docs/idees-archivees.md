# Idées archivées

Des idées gardées pour plus tard. Rien ici n'est commencé ni décidé.

## Partie payante sur le même appareil

Archivée le 30 décembre 2026.

### L'idée

Aujourd'hui, seules les parties en ligne peuvent être payantes. On voudrait aussi
jouer pour des points à plusieurs sur le même téléphone ou le même ordinateur.
Chacun est reconnu par son nom d'utilisateur, accepte le retrait de ses points,
et la partie se comporte ensuite comme une partie en ligne.

### Pourquoi ce n'est pas possible tel quel

Sur le même écran, c'est l'appareil qui calcule la partie : quelqu'un pourrait
tricher sur le résultat. Pour une partie payante, le serveur de jeu doit lancer
le dé et vérifier les coups, comme en ligne.

### Comment ça marcherait

1. Celui qui crée la partie choisit « Même écran », le prix, puis écrit le nom
   d'utilisateur de chaque ami.
2. Chaque ami reçoit la question sur son propre compte : « Aline veut jouer au
   Ludo avec toi sur son appareil. 100 points seront retirés de ton compte.
   Tu acceptes ? »
3. La partie commence quand tout le monde a accepté. Les points sont alors
   retenus, comme en ligne.
4. À la fin, le serveur partage les points et chacun voit le résultat sur son
   compte.

### Conditions proposées

- L'accord vaut pour une seule partie, à ce prix et avec ces joueurs.
- Un refus, ou pas de réponse après quelques minutes : personne ne paie.
- L'appareil s'éteint et ne revient pas à temps : chacun récupère ses points.
- On accepte sur son propre téléphone, jamais en tapant son mot de passe sur
  l'appareil d'un autre.

### Risque qui reste

Celui qui tient l'appareil peut jouer à la place d'un autre. L'écran d'accord
doit le dire clairement.

### Travail à prévoir

- Serveur de jeu : une seule connexion doit pouvoir jouer pour plusieurs places.
  Aujourd'hui, une connexion correspond à un joueur
  (`server-games/src/rooms/base-game-room.ts`).
- Site : l'écran d'accord, l'invitation par nom d'utilisateur et le choix du prix
  dans « Même écran ».
- Base de données : sans doute rien à ajouter, à vérifier. Le paiement par place
  existe déjà (`src/lib/wallet/paid-matches.ts`).
- Commencer par le Ludo.

### À décider avant de commencer

- Les conditions ci-dessus conviennent-elles ?
- Combien de minutes pour répondre à l'invitation ?
- Que faire pour un ami qui n'a pas son téléphone avec lui ?
