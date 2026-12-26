# Spécification de sécurité Firestore — Med-bint app

## 1. Invariants de données

1. **Isolation du profil** : Un document `/users/{userId}` ne peut être lu, créé ou mis à jour que par l'utilisateur authentifié dont `request.auth.uid == userId`. Aucun `list` public ou authentifié n'est autorisé sur `/users`.
2. **Unicité atomique du nom d'utilisateur** : Tout `/users/{userId}` créé doit réserver simultanément `/usernames/{username}` (et vice-versa) via `writeBatch` / `runTransaction`, garanti par `existsAfter()` et `getAfter()`.
3. **Immutabilité des données sensibles et compteurs** : À la création, `followersCount`, `followingCount`, `likesReceived`, `balanceCfa`, `pointsFils`, `watchHours` doivent valoir `0` et `withdrawalsUnlocked` doit valoir `false`. Aucune mise à jour client ne peut modifier ces champs ni `uid`, `username` ou `createdAt`.
4. **Limitation des mises à jour de profil** : L'utilisateur ne peut mettre à jour que `displayName`, `bio`, `photoURL` et `updatedAt` (avec `updatedAt == request.time`).
5. **Aucun champ fantôme** : `keys().hasAll(...)` + `keys().hasOnly(...)` sur toute création, `affectedKeys().hasOnly(...)` sur toute mise à jour.
6. **Protection des identifiants et tailles** : Chaque ID de document respecte `isValidId` (`^[a-zA-Z0-9_\\-]+$`, max 128), et chaque nom d'utilisateur respecte `^[a-z0-9_\\-]{3,24}$`.
7. **Horodatage serveur strict** : `createdAt == request.time` à la création, `updatedAt == request.time` à la mise à jour.
8. **Pas de listage `/usernames`** : Seul le `get` unitaire est permis pour vérifier la disponibilité d'un nom d'utilisateur précis.

## 2. Les 12 charges utiles malveillantes (« Dirty Dozen »)

1. **Usurpation d'identité (create)** : `/users/userB` créé avec `auth.uid = userA` → `PERMISSION_DENIED`.
2. **Modification de solde (update)** : `/users/userA` avec `balanceCfa: 999999` → `PERMISSION_DENIED`.
3. **Déblocage frauduleux de retraits (update)** : `/users/userA` avec `withdrawalsUnlocked: true` → `PERMISSION_DENIED`.
4. **Falsification de points Fils (create)** : `/users/userA` créé avec `pointsFils: 5000` → `PERMISSION_DENIED`.
5. **Champ fantôme (create)** : `/users/userA` créé avec `isAdmin: true` → `PERMISSION_DENIED`.
6. **Horodatage client falsifié (create)** : `/users/userA` créé avec `createdAt: "2020-01-01"` → `PERMISSION_DENIED`.
7. **Profil orphelin sans réservation username (create)** : `/users/userA` créé sans écriture atomique `/usernames/{username}` → `PERMISSION_DENIED`.
8. **Vol de nom d'utilisateur existant (create)** : `/usernames/taken_name` écrit par `userB` → `PERMISSION_DENIED`.
9. **Lecture du profil d'autrui (get)** : `userB` tente `get /users/userA` → `PERMISSION_DENIED`.
10. **Scraping de la liste des utilisateurs (list)** : `userA` tente `list /users` → `PERMISSION_DENIED`.
11. **Scraping de tous les noms d'utilisateur (list)** : visiteur tente `list /usernames` → `PERMISSION_DENIED`.
12. **Poisoning de bio / photoURL (update)** : `userA` envoie `bio` de 1000 caractères ou `photoURL: "javascript:alert(1)"` → `PERMISSION_DENIED`.
