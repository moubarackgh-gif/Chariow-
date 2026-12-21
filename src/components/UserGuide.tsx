import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, X } from "lucide-react";

const sections = [
  { title: "1. Bien commencer", body: [
    "Connectez-vous avec votre adresse e-mail et votre mot de passe. À la première visite, créez un compte avec votre nom ou nom d’activité. Si vous avez oublié votre mot de passe, utilisez « Mot de passe oublié ? ».",
    "La Vue d’ensemble est votre point de départ. Elle donne accès aux principaux outils et présente vos éléments enregistrés. Le menu latéral sur ordinateur et le menu mobile permettent de changer de module.",
    "Votre espace est personnel. Vos projets et données sont synchronisés dans votre compte lorsque la connexion est disponible. Le statut en haut de l’espace indique si les données sont synchronisées, en cours d’enregistrement ou si une vérification est nécessaire."
  ]},
  { title: "2. ProductGenius — trouver et évaluer une idée", body: [
    "Ouvrez ProductGenius puis l’onglet Idées pour enregistrer vos concepts : titre, niche, format, prix et notes. Les idées restent dans votre espace et peuvent être converties en projet d’ebook ou de formation.",
    "Dans Brainstorm / Recherche IA, décrivez votre marché, votre audience ou votre problème client, puis choisissez le pays cible. Analysez les propositions avant de les enregistrer. Les résultats peuvent être copiés en entier ou bloc par bloc.",
    "Dans Calculateur, estimez le nombre de ventes nécessaires pour couvrir un budget publicitaire et atteindre un bénéfice cible. Les calculs sont réalisés par l’application ; vérifiez toujours vos hypothèses de prix et de frais.",
    "Pour accélérer la production, utilisez l’action de conversion d’une idée en ebook ou en formation. Le projet est créé dans Chariows Studio et vous pouvez ensuite le compléter."
  ]},
  { title: "3. ViralContent — préparer vos publications", body: [
    "Choisissez le canal WhatsApp, Facebook, TikTok ou Instagram. Dans le compositeur, indiquez le sujet, le framework (PAS, AIDA, storytelling ou preuve sociale), le titre, le texte, le lien de vente et la date prévue.",
    "La génération IA peut proposer un texte. Relisez-le, adaptez-le à votre voix et vérifiez les promesses et informations avant publication. Enregistrez le post pour le retrouver dans le calendrier, filtrez par canal et copiez le contenu pour le publier dans votre réseau.",
    "Le calendrier sert à organiser vos publications. Il ne publie pas automatiquement sur les réseaux sociaux : vous gardez le contrôle de la publication."
  ]},
  { title: "4. Chariows Studio — votre espace de production", body: [
    "L’accueil du Studio rassemble vos projets et raccourcis. Les sous-onglets Ebooks, Formations et Visuels sont accessibles depuis le même espace.",
    "Ebooks : créez un livre, modifiez son titre, son sous-titre, son auteur, son prix, son lien Chariow et sa quatrième de couverture. Ajoutez, réorganisez et rédigez les chapitres. Vous pouvez demander une aide IA pour rédiger ou améliorer le contenu, importer du texte existant, puis exporter le livre en PDF.",
    "Formations : créez une formation, définissez son audience et son prix, organisez-la en modules et leçons. Ajoutez les scripts, durées et états d’avancement. L’IA peut aider à structurer la formation et à préparer des scripts. Exportez le programme en PDF.",
    "Import de contenu : utilisez le panneau d’import pour récupérer des contenus préparés dans vos outils habituels et les organiser dans le bon projet. Vérifiez la mise en forme après import : les tableaux, images ou mises en page complexes peuvent nécessiter une reprise.",
    "Visuels : créez des couvertures, publicités, stories, publications et mockups. Décrivez précisément le sujet, l’ambiance, le public et le format. L’IA doit produire l’illustration sans texte lisible, afin que vous ajoutiez vous-même les titres et textes dans les calques de l’éditeur.",
    "Commandes rapides visuelles : /Visuel lance une demande de visuel ; /Objectif-premium demande une direction artistique haut de gamme ; /Couverture prépare une couverture ; /Publicite prépare une publicité ; /Mockup met en scène un produit ; /Story vise le format vertical ; /Carre vise le format carré ; /Minimaliste épure la composition ; /Luxe applique une esthétique raffinée ; /Afrique demande une inspiration africaine contemporaine et pertinente ; /Espace-texte réserve une zone libre ; /Sans-texte interdit les mots, lettres, chiffres, logos et filigranes. Combinez plusieurs commandes dans la même demande puis ajoutez votre description.",
    "Dans l’éditeur visuel, importez une image, sélectionnez la zone à reconstruire avec le masque, lancez la reconstruction locale si le modèle est disponible, puis ajoutez ou ajustez vos calques de texte. Déplacez les éléments et vérifiez le rendu avant l’export. La reconstruction locale dépend de la mémoire et des capacités du téléphone ; si elle échoue, réduisez la taille de l’image, réessayez ou utilisez les outils manuels.",
    "Le modèle local peut devoir être téléchargé lors de sa première utilisation : prévoyez une connexion et de l’espace mémoire. L’OCR (lecture de texte dans une image) est une fonction séparée qui dépend du service IA et de son quota disponible. Si le quota est épuisé, réessayez plus tard ou saisissez le texte manuellement.",
    "Vos créations enregistrées apparaissent dans votre bibliothèque de visuels. Avant de quitter un travail important, attendez la confirmation de synchronisation."
  ]},
  { title: "5. Assistant IA central", body: [
    "Ouvrez Assistant IA depuis le bouton de l’en-tête. Posez une question, demandez un plan, une reformulation, une structure de formation ou un texte prêt à publier. L’assistant tient compte du module ouvert et de son contexte disponible.",
    "Utilisez le bouton Copier sur une réponse pour la récupérer. Certaines demandes simples de navigation peuvent proposer un raccourci direct vers un module. Les demandes IA peuvent être soumises à des limites d’utilisation et à la disponibilité du service."
  ]},
  { title: "6. ClientLoop — gérer les clients", body: [
    "Ajoutez vos contacts avec leur nom et, si nécessaire, leurs coordonnées, pays et premier achat. Recherchez un contact et utilisez les segments Tous, VIP, Clients récurrents ou À relancer.",
    "Consignez les commandes, montants et frais. Vous pouvez importer ou exporter des listes au format CSV, préparer un message de suivi avec l’aide de l’IA et ouvrir une conversation WhatsApp à partir du numéro enregistré.",
    "Lorsque l’option de synchronisation financière est activée, l’ajout d’une commande peut aussi créer une entrée correspondante dans ProfitBoard. Contrôlez les montants pour éviter les doublons."
  ]},
  { title: "7. StudentTrack — suivre les apprenants", body: [
    "Associez un contact à une formation pour créer une inscription. Suivez la progression en cochant les modules terminés, ajoutez des notes de coaching et actualisez les relances.",
    "L’assistant peut préparer un message d’encouragement ou de suivi à partir d’informations de progression. Relisez le message avant de l’envoyer. Les données personnelles ne doivent pas être ajoutées inutilement aux demandes IA."
  ]},
  { title: "8. ProfitBoard — suivre les revenus et dépenses", body: [
    "Ajoutez une entrée de revenu ou de dépense avec une catégorie, un libellé, un montant, les frais et une date. ProfitBoard calcule le chiffre d’affaires saisi, les frais, les dépenses, le bénéfice net, la marge et certains indicateurs publicitaires.",
    "Les calculs sont déterministes et ne nécessitent pas de génération IA. Vous pouvez importer ou exporter les écritures en CSV. Vérifiez la période et la qualité des données avant de prendre une décision financière. Les chiffres reflètent uniquement ce que vous avez enregistré."
  ]},
  { title: "9. Abonnement, crédits et compte", body: [
    "Dans Abonnement & crédits, consultez votre formule, votre solde de crédits texte, les lots et leur validité, ainsi que l’état de votre abonnement et l’historique disponible.",
    "Les outils sans IA, les calculs locaux et les exports disponibles peuvent fonctionner sans crédit IA. Les générations IA peuvent consommer des crédits ou être soumises à une limite de test gratuit affichée dans l’interface. Consultez le coût indiqué avant de confirmer une action.",
    "Les parcours de paiement SasPay peuvent être en mode sandbox selon la configuration du compte. Un paiement de test n’est pas un paiement réel. Ne partagez jamais votre mot de passe, vos codes de validation ou vos clés secrètes.",
    "L’espace Compte permet de gérer les informations de profil et les fonctions de sauvegarde/restauration disponibles. Avant une réinitialisation, exportez vos données et lisez attentivement la confirmation : une remise à zéro peut supprimer les éléments du workspace."
  ]},
  { title: "10. Sauvegarde, historique et travail hors ligne", body: [
    "Le statut de synchronisation indique l’état de sauvegarde cloud. « Données synchronisées » signifie que la dernière sauvegarde a été confirmée. Si une erreur ou un conflit apparaît, ne fermez pas immédiatement l’application : rétablissez la connexion et suivez le message affiché.",
    "Historique des versions permet de consulter les versions cloud récentes et, lorsque disponible, de restaurer une ancienne version. Une restauration remplace l’état courant : lisez la confirmation et assurez-vous de choisir la bonne version.",
    "Hors ligne, les outils locaux et les contenus déjà chargés peuvent rester consultables ou modifiables selon le module. Les fonctions IA, les paiements et la synchronisation nécessitent une connexion. Reconnectez-vous pour envoyer les changements au cloud."
  ]},
  { title: "11. Installer l’application et résoudre un problème", body: [
    "Utilisez le bouton Installer l’application lorsqu’il est proposé, puis suivez les instructions Android ou du navigateur. L’installation crée un raccourci sur l’écran d’accueil. Gardez votre navigateur à jour.",
    "Si un écran reste blanc : vérifiez la connexion, rechargez la page, fermez puis rouvrez l’application. Si le problème concerne un seul outil, revenez à l’accueil puis rouvrez cet outil. Ne réinitialisez pas votre espace pour résoudre un simple problème d’affichage.",
    "Si une génération échoue, vérifiez la connexion, le solde ou la limite d’utilisation, simplifiez la demande et réessayez. Pour un visuel trop lourd, réduisez sa résolution. Si les données ne se synchronisent pas, attendez le retour du réseau et vérifiez le statut avant de vous déconnecter.",
    "Pour toute demande d’assistance, décrivez le module, l’action effectuée, le message d’erreur et le type d’appareil. N’envoyez jamais de mot de passe, code de connexion ou clé API."
  ]},
  { title: "12. À propos et bonnes pratiques", body: [
    "L’onglet À propos présente Chariows Studio, son créateur Moubarack GH et le lien vers son portfolio : https://moubarackgh.netlify.app.",
    "Chariows Studio aide à organiser la production et le suivi d’une activité numérique. Il ne remplace pas votre jugement : relisez les textes générés, vérifiez les droits des images importées, les prix, les promesses commerciales et les chiffres avant publication ou décision.",
    "Gardez vos coordonnées clients confidentielles, n’importez que les informations nécessaires et déconnectez-vous sur un appareil partagé."
  ]}
];

export default function UserGuide() {
  const [expanded, setExpanded] = useState<number | null>(0);
  return (
    <div className="fixed inset-0 z-[90] bg-[#101828]/55 p-0 sm:p-5 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="user-guide-title">
      <section className="w-full max-w-3xl max-h-[94dvh] sm:max-h-[88vh] overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#F8FAFC] shadow-2xl flex flex-col">
        <header className="shrink-0 bg-[#102B2A] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div><p className="text-[10px] uppercase tracking-[.18em] text-[#8DD8C8]">Centre d’aide</p><h2 id="user-guide-title" className="text-xl font-bold">Guide complet de Chariows Studio</h2><p className="mt-1 text-xs text-white/70">Retrouvez les fonctions et les étapes essentielles.</p></div>
          <button type="button" aria-label="Fermer le guide" onClick={() => window.dispatchEvent(new CustomEvent("chariows:close-guide"))} className="h-10 w-10 shrink-0 rounded-xl bg-white/10 grid place-items-center"><X className="h-5 w-5"/></button>
        </header>
        <div className="overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3">
          <div className="rounded-2xl border border-[#DDE7E4] bg-white p-4"><p className="text-sm font-semibold text-[#102B2A]">Conseil de démarrage</p><p className="mt-1 text-sm leading-6 text-[#475467]">Commencez par enregistrer une idée dans ProductGenius, convertissez-la en ebook ou en formation, préparez vos visuels, puis organisez la communication, les clients et les chiffres dans les modules dédiés.</p></div>
          {sections.map((section, index) => <article key={section.title} className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white"><button type="button" aria-expanded={expanded===index} onClick={()=>setExpanded(expanded===index?null:index)} className="w-full min-h-14 px-4 py-3 flex items-center justify-between gap-3 text-left"><span className="text-sm font-semibold text-[#101828]">{section.title}</span>{expanded===index?<ChevronUp className="h-4 w-4 shrink-0 text-[#0F766E]"/>:<ChevronDown className="h-4 w-4 shrink-0 text-[#667085]"/>}</button>{expanded===index&&<div className="border-t border-[#EAECF0] px-4 py-3 space-y-3">{section.body.map((paragraph,i)=><p key={i} className="text-[13px] leading-6 text-[#475467]">{paragraph}</p>)}</div>}</article>)}
          <p className="px-1 pb-3 text-center text-[11px] text-[#98A2B3]">Chariows Studio · By Moubarack GH</p>
        </div>
      </section>
    </div>
  );
}
