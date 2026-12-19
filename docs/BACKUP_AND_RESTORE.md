# Runbook : Sauvegarde, restauration et test trimestriel

Ce document formalise la stratégie de continuité d'activité **à coût zéro** pour Atelier Créateur (objectif **RPO ≤ 24 h**, **RTO ≤ 2 h**).

## 1. Sauvegarde automatisée quotidienne
- Fichier workflow : `.github/workflows/supabase-backup.yml` (dépôt **privé** GitHub, inclus dans le quota gratuit ~2 000 min Linux/mois).
- Secrets GitHub Actions requis :
  - `SUPABASE_DB_URL` : chaîne de connexion PostgreSQL (lecture seule recommandée si possible).
  - `BACKUP_PASSPHRASE` : phrase secrète longue stockée hors ligne par le fondateur (gestionnaire de mots de passe).
- Chiffrement : AES-256 via `gpg --symmetric --cipher-algo AES256` avant upload.
- Rétention : `7 jours` dans les artefacts GitHub (< 500 Mo gratuits) + copie recommandée hors GitHub (disque chiffré ou bucket privé séparé).

## 2. Procédure de restauration complète (en cas d'incident)
1. **Activer le mode maintenance** sur Cloudflare Workers (rejette les nouvelles écritures API et laisse les webhooks Chariow en réessai HTTP 503).
2. **Créer une base PostgreSQL / projet Supabase vierge** de secours.
3. **Déchiffrer la dernière archive valide** :
   - Vérifier le fichier `.sha256` (`sha256sum -c`).
   - Déchiffrer : `gpg --decrypt backup.sql.gz.gpg > backup.sql.gz && gunzip backup.sql.gz`.
4. **Restaurer le schéma puis les données** via `psql "$NEW_DB_URL" -f backup.sql`.
5. **Vérifier les 5 invariants SQL obligatoires** :
   - Comptage des lignes (`profiles`, `projects`, `contacts`, `credit_ledger`).
   - Aucun solde négatif dans `credit_wallets` ou `credit_lots`.
   - Cohérence entre somme des deltas `credit_ledger` et soldes de portefeuilles.
   - Politiques RLS activées (`relrowsecurity = true`) sur toutes les tables `public.*`.
   - Présence des clés `system_config` (`monthly_ai_budget_micro_usd`, `image_ai_enabled`).
6. **Basculer les variables** `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` côté Worker, désactiver la maintenance et vérifier les derniers événements `successful_sale` sur Chariow.

## 3. Protocole de test réel de récupération (obligatoire)
- **Fréquence** : avant l'ouverture publique (fin de Phase 0), puis **tous les 3 mois**.
- **Action** : restaurer une archive chiffrée réelle dans un **2e projet Supabase gratuit jetable**.
- **Preuve à archiver** : date, nom du fichier testé, durée totale (doit être ≤ 2 h), écart de lignes (= 0), validation de connexion d'un compte test.
- *Une sauvegarde qui n'a jamais été restaurée avec succès n'est pas considérée comme fiable.*
