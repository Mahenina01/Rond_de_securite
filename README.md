# Rond de sécurité

Firmware embarqué pour un boîtier de pointage de rondes de sécurité basé sur
ESP32. Ce README décrit l’architecture, les fonctions présentes dans le dépôt,
les procédures de test et les éléments qui restent à intégrer avant une
utilisation de production.

> **État du projet :** les modules de stockage, modem, MQTT, RTC, RFID, SoftAP
> et gestion d’énergie sont présents, mais ils ne sont pas tous raccordés au
> parcours normal de `firmware/src/main.cpp`. Le test de publication MQTT
> déclenché par le moniteur série est, lui, intégré pour valider la connexion
> et l’échange avec le backend sur matériel.

## Architecture

- **ESP32** : exécute le firmware, le serveur du dashboard local et le stockage
  LittleFS.
- **Wi-Fi SoftAP** : réseau local de maintenance du boîtier. L’adresse du
  dashboard est `http://192.168.4.1`. Ce réseau ne fournit pas Internet.
- **SIM7600** : fournit l’accès cellulaire. TinyGSM gère l’initialisation et
  la connexion de données ; les commandes AT MQTT/TLS natives du modem servent
  à la connexion au broker et à l’échange des messages.
- **HiveMQ Cloud** : reçoit les logs publiés sur le sujet de données. Le
  firmware s’abonne également au sujet ACK correspondant.
- **LittleFS** : conserve les logs localement tant qu’ils n’ont pas été
  acquittés par le backend.
- **RTC DS3231** : fournit l’heure des logs et peut être réglé depuis le
  dashboard.
- **Lecteur RFID** : le pilote actuellement compilé utilise la bibliothèque
  Adafruit PN532 en SPI, malgré les noms de certains fichiers et commentaires
  qui mentionnent RC522. Vérifier le modèle de lecteur réel et le câblage avant
  l’intégration.

Le SoftAP local et le réseau cellulaire sont indépendants : les appareils
connectés au dashboard ne passent pas par le SIM7600 pour accéder à Internet.

## Fonctionnalités présentes

### Démarrage et réseau cellulaire

Le `main.cpp` démarre le RTC, monte LittleFS, lance le SoftAP, puis exécute les
étapes d’alimentation du SIM7600, d’initialisation TinyGSM, d’attente du réseau
mobile et de connexion APN. Le moniteur série signale les états et erreurs
rencontrés. Le gestionnaire MQTT retente la connexion avec un délai progressif
quand le broker est indisponible.

Le fonctionnement cellulaire nécessite un modem compatible, une antenne, une
carte SIM active, un APN correct et une couverture réseau suffisante. Les
paramètres de broches et de temporisation se trouvent dans
[`firmware/include/pins_config.h`](firmware/include/pins_config.h) et
[`firmware/include/system_config.h`](firmware/include/system_config.h).

### Connexion MQTT/TLS et messages

Le gestionnaire MQTT configure le profil TLS du modem, démarre son client MQTT
natif, se connecte au broker, s’abonne au sujet ACK et publie les logs au format
JSON.

Les sujets sont définis par les formats suivants, où `<DEVICE_ID>` est
l’identifiant configuré du boîtier :

- Données : `ronde/boitier/<DEVICE_ID>/data`
- Accusés de réception : `ronde/boitier/<DEVICE_ID>/ack`

Le message de données comprend `id`, `device_id`, `timestamp`, `id_agent` et
`id_checkpoint`. Pour acquitter un message, le backend doit publier sur le
sujet ACK un JSON contenant le même identifiant numérique, par exemple :

```json
{"id": 0}
```

Un résultat positif de publication par le modem ne suffit pas à supprimer un
log. Seul l’ACK applicatif correspondant entraîne sa suppression. Le certificat
CA n’est pas inclus dans le firmware : la configuration désigne seulement le
fichier CA qui doit déjà être provisionné dans le modem. Confirmer le nom du
fichier et la prise en charge des commandes TLS par le firmware exact du
SIM7600. Ne pas ajouter de certificat au dépôt ni désactiver la validation TLS.

### Test manuel de publication

Après téléversement du firmware principal et connexion au broker, envoyer la
lettre `p` dans le moniteur série à 115200 bauds. Le firmware :

1. vérifie la connexion MQTT et la validité de l’heure RTC ;
2. ajoute un log de test à `/logs.csv` dans LittleFS ;
3. publie ce log via le gestionnaire MQTT ;
4. attend l’ACK du backend ;
5. supprime le log après ACK, ou le conserve avec le statut d’erreur si la
   publication échoue ou si l’ACK n’arrive pas à temps.

Le log de test utilise les valeurs d’agent et de checkpoint prévues pour le
test. Cette procédure modifie le fichier de production `/logs.csv` : ne
l’exécuter que sur un appareil de test ou après avoir vérifié que la création
et la suppression éventuelle de ce log sont acceptables.

### Stockage LittleFS

Les logs sont écrits dans `/logs.csv` sous forme de lignes CSV de taille fixe
(44 octets) :

```text
TIMESTAMP_ISO,ID_AGENT,ID_CHECKPOINT,STATUT_ENVOI
```

Le statut utilise un caractère pour limiter l’espace occupé :

- `0` : en attente d’envoi ou d’ACK ;
- `2` : dernier envoi en échec ; le log est conservé ;
- `1` : valeur transitoire après ACK, avant suppression par compaction.

La compaction retire les lignes acquittées et préserve celles en attente ou en
erreur. L’API réutilisable est déclarée dans
[`firmware/include/log_format.h`](firmware/include/log_format.h) et implémentée
dans [`firmware/src/storage/storage_manager.cpp`](firmware/src/storage/storage_manager.cpp).
Le test LittleFS affiche l’espace utilisé, la capacité totale et le pourcentage
d’occupation.

**Partition actuelle :** `firmware/partitions.csv` réserve `0x150000` octets
à LittleFS, soit moins que les 2 Mio visés dans le cahier des charges. Modifier
le partitionnement peut affecter les données flash existantes ; coordonner
toute modification avec l’équipe firmware/matériel.

### Dashboard local

Le SoftAP sert une interface de connexion et un serveur HTTP local. Les routes
disponibles dans le gestionnaire actuel comprennent :

- `/` et `/login` : écran et authentification du dashboard ;
- `/dashboard` : sert `/dashboard.html` depuis LittleFS si le fichier existe ;
- `/download` : téléchargement de `/logs.csv` ;
- `/api/status` : état présenté par l’interface ;
- `/sync-rtc` : mise à l’heure du DS3231 ;
- `/purge` : suppression des logs locaux.

L’accès au dashboard utilise un mot de passe distinct du mot de passe Wi-Fi.
La session HTTP expire après cinq minutes ; après cinq échecs de connexion,
l’accès est temporairement bloqué. Le SoftAP lui-même n’est pas arrêté
automatiquement par cette expiration.

> **Données de démonstration :** `/api/status` renvoie actuellement des valeurs
> codées en dur pour l’heure, la batterie et les compteurs pending/sent/failed.
> Seule l’occupation de LittleFS est calculée depuis le système de fichiers.
> Ne pas interpréter les autres valeurs comme des mesures réelles.

### RTC, RFID et gestion d’énergie

- **RTC DS3231** : lecture de l’heure ISO 8601, vérification de validité et
  synchronisation depuis une chaîne fournie par le dashboard.
- **RFID PN532** : initialisation SPI, détection et lecture de l’UID en
  hexadécimal. Les fonctions de réveil et de mise en veille RFID ne sont pas
  implémentées dans ce pilote.
- **Gestion d’énergie** : fonctions disponibles pour identifier la source de
  réveil, configurer les sources ext1, entrer en deep sleep, ajuster la
  fréquence CPU, mesurer la tension batterie et détecter un seuil critique.
  La conversion du pourcentage batterie renvoie actuellement une valeur
  aléatoire de démonstration.

Ces modules ne sont pas encore reliés à une séquence de pointage complète dans
la boucle principale.

### Application Web d’administration

Le dossier `frontend/` contient une application React/Vite distincte du
dashboard HTTP servi par l’ESP32. Elle propose :

- connexion, déconnexion, vérification de code, oubli et réinitialisation du
  mot de passe ;
- tableau de bord avec cartes de synthèse, graphique hebdomadaire, alertes et
  derniers logs ;
- gestion des agents, appareils et emplacements/points de contrôle ;
- consultation et export des rapports de logs en CSV, Excel ou PDF ;
- mise à jour du profil et du mot de passe ;
- réception de nouveaux logs par REST et WebSocket/STOMP.

L’application Web s’appuie sur une API backend séparée : URL configurable par
`VITE_API_BASE_URL` (par défaut `http://localhost:8022/api/v1`) et WebSocket
configurable par `VITE_WS_URL` (par défaut `http://localhost:8022/ws-alerts`).
Elle ne se connecte pas directement au SoftAP de l’ESP32. Le tableau de bord et
les alertes contiennent encore des données de démonstration ; les réglages
visuels (thème, langue, notifications, logo) sont actuellement locaux à la page
et ne sont pas persistés côté serveur.

Les étapes de développement de l’application sont documentées dans
[`frontend/README.md`](frontend/README.md).

## Parcours restant à intégrer

Le parcours métier attendu est :

1. réveiller le boîtier et identifier la cause du réveil ;
2. lire l’UID du badge et l’associer à un agent/checkpoint ;
3. obtenir une heure valide du RTC ;
4. enregistrer le pointage dans LittleFS ;
5. connecter le SIM7600 au réseau cellulaire puis au broker MQTT ;
6. publier les logs en attente ou en erreur ;
7. supprimer uniquement les logs ayant reçu leur ACK applicatif ;
8. revenir au mode basse consommation selon les règles du cahier des charges.

À ce jour, l’initialisation réseau et le test manuel de publication sont
intégrés, mais la lecture RFID, l’association UID-agent/checkpoint, la création
automatique de pointages, la reprise automatique des lots de logs stockés et le
cycle complet de deep sleep ne sont pas encore raccordés dans `main.cpp`.

## Configuration et protection des secrets

Les paramètres matériels et fonctionnels sont centralisés dans
[`firmware/include/pins_config.h`](firmware/include/pins_config.h) et
[`firmware/include/system_config.h`](firmware/include/system_config.h).

Avant de partager ou déployer le firmware :

- ne pas publier de mot de passe Wi-Fi, dashboard, broker ou de carte SIM dans
  un README ou dans l’historique Git ;
- remplacer les valeurs de démonstration/configuration par une méthode de
  configuration adaptée au déploiement ;
- renouveler tout identifiant qui aurait déjà été exposé ;
- vérifier le fichier CA déjà installé dans le SIM7600 sans le copier dans le
  code ;
- garder la validation TLS activée.

## Compilation et tests

Depuis le dossier `firmware/` :

```sh
# Compiler le firmware principal
pio run -e esp32dev

# Téléverser le firmware principal
pio run -e esp32dev -t upload

# Ouvrir le moniteur série
pio device monitor -e esp32dev --baud 115200

# Compiler le test LittleFS
pio run -e littlefs_test

# Téléverser le test LittleFS
pio run -e littlefs_test -t upload

# Ouvrir le moniteur série du test LittleFS
pio device monitor -e littlefs_test --baud 115200
```

Le test LittleFS est un firmware dédié qui exerce le stockage local ; il ne
teste ni le modem ni HiveMQ. En mode `littlefs_test`, le formatage est autorisé
si le montage échoue et peut effacer toute la partition LittleFS. Ne l’utiliser
que sur un appareil de test ou si l’effacement des données est acceptable. Les
détails et résultats attendus sont décrits dans
[`firmware/test/README`](firmware/test/README).

Pour le test MQTT sur matériel, utiliser `esp32dev`, attendre le message de
connexion HiveMQ, puis envoyer `p` dans le moniteur série. Le broker/backend
doit être accessible et renvoyer l’ACK décrit plus haut pour valider le cycle
complet. La compilation et le test physique doivent être exécutés sur une
machine disposant de PlatformIO et du matériel requis.

## Organisation du dépôt

```text
firmware/
├── include/       # Configuration, formats de logs et interfaces des modules
├── src/
│   ├── main.cpp   # Séquence actuelle de démarrage et test MQTT manuel
│   ├── modules/   # SIM, MQTT, SoftAP, RTC, RFID et énergie
│   ├── storage/   # Gestion LittleFS et cycle de vie des logs
│   └── littlefs_test.cpp
├── test/          # Instructions de validation du stockage et du MQTT
├── partitions.csv
└── platformio.ini
frontend/          # Application Web React/Vite d’administration
```

## Collaboration

- Garder les modules réutilisables et leurs interfaces documentés dans
  `firmware/include/`.
- Ajouter ou mettre à jour les tests lorsqu’un comportement de stockage ou de
  communication change.
- Documenter clairement si une valeur est mesurée, calculée ou simulée.
- Tester tout changement de partition ou de brochage sur le matériel concerné
  avant déploiement.
- Indiquer dans les demandes de changement le matériel, le firmware du
  SIM7600 et les résultats du moniteur série utilisés pour valider le
  comportement.
