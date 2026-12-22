# Modèle économique — Chariows Studio

## Accès gratuit (Freemium)

- Les outils manuels du Studio restent accessibles gratuitement, sans abonnement obligatoire.
- Trois demandes IA légères sont offertes sur une période glissante de 24 heures.
- Les demandes intermédiaires, les longues réflexions, la génération d'images et l'OCR nécessitent des quotas.
- La génération d'images n'est jamais incluse dans l'offre gratuite.
- Les exportations gratuites portent le filigrane discret du logo officiel fourni. Le fichier source importé reste intact.

## Quotas à la demande

- Achat minimum : 500 FCFA.
- Conversion : 1 FCFA payé = 1 quota.
- L'utilisateur choisit librement le montant à partir du minimum.
- Chaque lot de quotas est valable 30 jours à compter de son achat.
- Les lots sont consommés par ordre d'expiration (FEFO).
- Aucun abonnement ni prélèvement automatique.
- Une opération IA échouée ne doit pas débiter les quotas.

### Exemples de montants

| Paiement | Quotas |
|---:|---:|
| 500 FCFA | 500 |
| 1 000 FCFA | 1 000 |
| 2 500 FCFA | 2 500 |
| 5 000 FCFA | 5 000 |

### Coût initial des opérations

| Opération | Coût en quotas |
|---|---:|
| Texte léger après les trois demandes gratuites | 2 |
| Texte intermédiaire | 5 |
| Réflexion longue | 10 |
| Génération d'image | 25 |
| Lecture de texte dans une image (OCR) | 3 |

Ces coûts sont une grille de départ. Le serveur journalise la consommation réelle en neurones afin de réviser les tarifs si le modèle ou son prix évolue. La reconstruction d'image sera tarifée après validation technique et mesure de son coût réel.

## Option sans filigrane

- 1 000 FCFA pour 30 jours.
- Option indépendante des quotas IA.
- Renouvellement volontaire, sans prélèvement automatique.
- Le logo officiel n'est jamais recoloré, recadré ou modifié dans son fichier source.

## Protection du budget et des utilisateurs

- Plafond IA global initial : 9 000 neurones par jour, inférieur à l'allocation gratuite publiée par Cloudflare.
- Trois demandes IA légères gratuites par utilisateur sur 24 heures.
- Les quotas sont réservés et débités uniquement après réussite de l'opération.
- Les échecs sont remboursés automatiquement.
- Les paiements futurs devront être vérifiés côté serveur et traités de manière idempotente avant l'attribution d'un lot.
