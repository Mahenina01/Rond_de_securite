# Interface Web — Rond de sécurité

Application d’administration et de supervision développée avec React et Vite.
Elle est séparée du dashboard local embarqué sur l’ESP32 et communique avec un
backend HTTP/WebSocket distinct.

## Fonctionnalités

- **Authentification** : connexion, déconnexion, récupération et
  réinitialisation de mot de passe, vérification de code et protection des
  routes.
- **Dashboard** : cartes de synthèse, graphique des passages sur la semaine,
  alertes et derniers logs.
- **Agents** : consultation, création, modification et suppression des agents,
  avec mise à jour de statut prévue par l’API.
- **Appareils** : consultation, création, modification et suppression des
  dispositifs.
- **Emplacements** : gestion des lieux et points de contrôle.
- **Rapports** : lecture des logs et export des données en CSV, Excel (XLSX)
  ou PDF.
- **Profil** : modification des informations personnelles, avatar et
  changement du mot de passe.
- **Logs en direct** : chargement initial par REST puis réception de nouveaux
  événements via WebSocket/STOMP.

## Routes de l’application

- Publiques : `/signin`, `/forgot-password`, `/verify-email`,
  `/reset-password`.
- Protégées : `/dashboard`, `/agents`, `/devices`, `/locations`, `/reports`,
  `/settings`.

## Backend et configuration

L’URL de l’API REST est réglée avec `VITE_API_BASE_URL`. Par défaut :
`http://localhost:8022/api/v1`.

L’URL du WebSocket/STOMP est réglée avec `VITE_WS_URL`. Par défaut :
`http://localhost:8022/ws-alerts`.

L’application envoie le jeton d’authentification aux requêtes REST et à la
connexion STOMP. Le backend doit fournir les routes d’authentification, agents,
logs, notifications, emplacements et appareils utilisées dans
`src/api/endpoints.js`, ainsi que le flux de logs `/topic/logs`. Cette
application n’est pas actuellement servie par le SoftAP et ne communique pas
directement avec le firmware ESP32.

## Démarrage et validation

Depuis `frontend/` :

```sh
npm install
npm run dev
npm run build
npm run lint
```

Le tableau de bord contient encore des cartes et alertes de démonstration. Les
options thème, langue, notifications et logo sont actuellement gérées dans
l’état local de la page Paramètres et ne sont pas persistées côté backend.
