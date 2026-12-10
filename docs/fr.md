# Happiest Baby Snoo

Berceau connecté Snoo : niveau de bercement, bruit blanc, états de sommeil

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Happiest Baby Snoo** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'**e-mail** et le **mot de passe** du compte de l'application Happiest Baby (Snoo). Ils restent dans votre Gladys et ne sont envoyés qu'à Happiest Baby (connexion cloud, internet requis). Vous pouvez aussi régler la **durée du bruit blanc** utilisée quand il est lancé depuis Gladys (5 à 180 minutes). Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration indique le nombre de Snoo trouvés.

## Utilisation

Chaque Snoo du compte apparaît dans l'onglet Découverte : ajoutez-le à Gladys. Il expose :

- **Bercement** (marche/arrêt) et **Niveau de bercement** (0 arrêté, 1 base, 2 à 5 = niveaux 1 à 4) ;
- **Maintenir le niveau**, pour garder le niveau actuel (le Snoo doit être en marche) ;
- **Bruit blanc** (marche/arrêt) ;
- **État de sommeil** (baseline, level1, timeout...) et **Temps restant** en secondes ;
- **Clip de sécurité gauche / droit ouvert** (1 = le clip est détaché).

L'état est en direct (l'intégration écoute le Snoo via le cloud) et le Snoo est interrogé chaque minute. Les commandes demandent que le Snoo soit en ligne.

## Scènes et tableaux de bord

- **Déclencheurs** : _État de sommeil modifié_ (filtre sur le Snoo et le nouvel état), _Bébé pleure_, _Clip de sécurité ouvert_ (filtre sur le côté).
- **Actions** : _Régler le niveau de bercement_ (arrêt, base, niveaux 1 à 4), _Régler le bruit blanc_ (marche/arrêt et durée), _Rafraîchir l'état_. Chacune renvoie `sent`.
- **Widget** _Berceau Snoo_ : niveau, état de sommeil et bruit blanc, avec boutons démarrer / arrêter et bruit blanc.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-happiest-baby-snoo/issues).

Intégration non officielle, sans lien avec Happiest Baby. Elle utilise la même API cloud que l'application Snoo, que Happiest Baby peut modifier à tout moment.
