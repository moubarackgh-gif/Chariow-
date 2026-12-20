import type { AppData } from "../types/app";

const STORAGE_KEY = "chariows_studio_workspace_v2";
const scopedKey = (userId?: string) => `${STORAGE_KEY}:${userId || "guest"}`;

export function createStarterData(): AppData {
  const today = new Date().toISOString().slice(0, 10);
  return {
    profile: {
      displayName: "Koffi Mensah",
      country: "BJ",
      chariowStoreUrl: "https://koffi.chariow.com",
    },
    ideas: [
      {
        id: "idea_1",
        title: "Guide pratique de la vente par WhatsApp Business",
        niche: "Commerce & E-commerce",
        targetCountry: "BJ",
        format: "ebook",
        priceXof: 3500,
        adBudgetXof: 15000,
        demandScore: 5,
        easeScore: 5,
        marginScore: 5,
        competitionScore: 3,
        angle: "Scripts prêts à copier pour conclure plus de commandes en Mobile Money.",
        notes: "Très forte demande auprès des boutiques de prêt-à-porter et cosmétiques à Cotonou et Abidjan.",
        status: "convertie",
        createdAt: "2026-12-08",
      },
      {
        id: "idea_2",
        title: "Pack de 30 modèles Canva pour vendeurs digitaux",
        niche: "Marketing visuel",
        targetCountry: "CI",
        format: "template",
        priceXof: 2500,
        adBudgetXof: 10000,
        demandScore: 4,
        easeScore: 5,
        marginScore: 5,
        competitionScore: 4,
        angle: "Visuels pensés pour les statuts WhatsApp et carrousels Instagram en FCFA.",
        notes: "Idéal en produit d'appel à petit prix pour alimenter la base client Chariow.",
        status: "validee",
        createdAt: "2026-12-12",
      },
      {
        id: "idea_3",
        title: "Formation vidéo : Créer sa boutique Chariow rentable en 7 jours",
        niche: "Infopreneuriat",
        targetCountry: "SN",
        format: "course",
        priceXof: 12000,
        adBudgetXof: 35000,
        demandScore: 5,
        easeScore: 3,
        marginScore: 5,
        competitionScore: 4,
        angle: "De la première idée à la première vente Wave / Orange Money sans savoir coder.",
        notes: "Prévoir un bonus suivi WhatsApp sur 14 jours.",
        status: "convertie",
        createdAt: "2026-12-15",
      },
    ],
    posts: [
      {
        id: "post_1",
        channel: "whatsapp",
        framework: "PAS",
        title: "Séquence statut WhatsApp — 3 écrans",
        body: "Écran 1 : Tu reçois des « Prix ? » sur WhatsApp mais 8 personnes sur 10 ne répondent plus après ?\n\nÉcran 2 : Le problème n'est pas ton produit, c'est ta phrase de réponse qui ne rassure pas.\n\nÉcran 3 : J'ai regroupé mes 25 scripts qui transforment les curieux en clients Mobile Money. Disponible ici : https://koffi.chariow.com",
        chariowLink: "https://koffi.chariow.com",
        scheduledDate: today,
        status: "pret",
        createdAt: "2026-12-16",
      },
      {
        id: "post_2",
        channel: "facebook",
        framework: "Storytelling",
        title: "Comment un guide à 3 500 FCFA a remboursé ma pub",
        body: "En lançant mon premier produit numérique, j'avais peur que personne n'achète en ligne.\n\nJ'ai commencé simple : un problème précis, un guide clair en PDF et un lien de paiement Mobile Money.\n\nDécouvre la méthode complète étape par étape sur ma boutique : https://koffi.chariow.com",
        chariowLink: "https://koffi.chariow.com",
        scheduledDate: "2026-12-21",
        status: "brouillon",
        createdAt: "2026-12-17",
      },
    ],
    ebooks: [
      {
        id: "eb_1",
        title: "Vendre tous les jours sur WhatsApp",
        subtitle: "Méthode simple et scripts prêts à l'emploi pour l'Afrique francophone",
        author: "Koffi Mensah",
        theme: "emerald",
        priceXof: 3500,
        chariowUrl: "https://koffi.chariow.com/whatsapp-guide",
        backCover:
          "Un guide concret conçu pour les créateurs, commerçants et prestataires qui veulent transformer leurs conversations WhatsApp en ventes régulières, sans jargon technique.",
        chapters: [
          {
            id: "ch_1",
            title: "Préparer un profil qui inspire confiance",
            body: "Avant même de parler de prix, votre acheteur regarde votre photo, votre nom d'activité et votre catalogue.\n\nUtilisez une description claire indiquant ce que vous proposez, votre zone d'intervention et votre lien de commande sécurisé.",
          },
          {
            id: "ch_2",
            title: "Répondre au fameux message « C'est combien ? »",
            body: "Ne répondez jamais uniquement par un chiffre sec. Commencez par valider le besoin du client, présentez la valeur en une phrase, puis annoncez le tarif en FCFA avec l'étape suivante claire.",
          },
          {
            id: "ch_3",
            title: "Relancer poliment sans harceler",
            body: "La majorité des ventes se concluent après la deuxième ou troisième interaction. Une relance courte 24 heures plus tard, centrée sur une question utile, double naturellement votre taux de réponse.",
          },
        ],
        updatedAt: today,
      },
    ],
    courses: [
      {
        id: "crs_1",
        title: "Lancer son premier produit digital sur Chariow",
        audience: "Débutants, coachs et créateurs de contenu",
        priceXof: 12000,
        chariowUrl: "https://koffi.chariow.com/formation-chariow",
        updatedAt: today,
        modules: [
          {
            id: "mod_1",
            title: "Choisir un sujet rentable et local",
            lessons: [
              {
                id: "les_1",
                title: "Repérer les problèmes que les clients paient déjà",
                durationMinutes: 12,
                script: "Présenter 3 exemples concrets observés dans les groupes Facebook et statuts WhatsApp.",
                recorded: true,
              },
              {
                id: "les_2",
                title: "Fixer un bon prix entre 2 000 et 15 000 FCFA",
                durationMinutes: 10,
                script: "Expliquer le lien entre volume de ventes, budget pub et marge nette.",
                recorded: true,
              },
            ],
          },
          {
            id: "mod_2",
            title: "Créer le produit et la couverture",
            lessons: [
              {
                id: "les_3",
                title: "Structurer son PDF lisible sur smartphone",
                durationMinutes: 18,
                script: "Insister sur la taille de police confortable et les chapitres courts.",
                recorded: false,
              },
            ],
          },
          {
            id: "mod_3",
            title: "Mettre en ligne sur Chariow et promouvoir",
            lessons: [
              {
                id: "les_4",
                title: "Rédiger une fiche produit convaincante",
                durationMinutes: 15,
                script: "Bénéfices clairs, preuve sociale, FAQ rassurante sur le paiement Mobile Money.",
                recorded: false,
              },
            ],
          },
        ],
      },
    ],
    studioAssets: [],
    contacts: [
      {
        id: "ct_1",
        fullName: "Awa Diallo",
        whatsappPhone: "221770001122",
        email: "awa.diallo@exemple.sn",
        country: "SN",
        tags: ["VIP", "Formation"],
        notes: "Très active, intéressée par l'accompagnement individuel.",
        orders: [
          {
            id: "ord_1",
            productName: "Vendre tous les jours sur WhatsApp",
            amountXof: 3500,
            feesXof: 175,
            source: "manual",
            purchasedAt: "2026-12-03",
          },
          {
            id: "ord_2",
            productName: "Lancer son premier produit digital sur Chariow",
            amountXof: 12000,
            feesXof: 600,
            source: "manual",
            purchasedAt: "2026-12-10",
          },
        ],
        createdAt: "2026-12-03",
      },
      {
        id: "ct_2",
        fullName: "Yao Kouassi",
        whatsappPhone: "2250700003344",
        email: "yao.k@exemple.ci",
        country: "CI",
        tags: ["Formation"],
        notes: "A demandé un rappel sur le Module 2.",
        orders: [
          {
            id: "ord_3",
            productName: "Lancer son premier produit digital sur Chariow",
            amountXof: 12000,
            feesXof: 600,
            source: "manual",
            purchasedAt: "2026-12-11",
          },
        ],
        createdAt: "2026-12-11",
      },
      {
        id: "ct_3",
        fullName: "Nadia Dossou",
        whatsappPhone: "22997001122",
        email: "nadia.d@exemple.bj",
        country: "BJ",
        tags: ["À relancer"],
        notes: "A acheté l'ebook il y a deux semaines, idéale pour une offre formation.",
        orders: [
          {
            id: "ord_4",
            productName: "Vendre tous les jours sur WhatsApp",
            amountXof: 3500,
            feesXof: 175,
            source: "manual",
            purchasedAt: "2026-12-04",
          },
        ],
        createdAt: "2026-12-04",
      },
    ],
    enrollments: [
      {
        id: "enr_1",
        contactId: "ct_1",
        courseId: "crs_1",
        completedModuleIds: ["mod_1", "mod_2"],
        coachNotes: "A déjà validé son idée et rédigé le sommaire.",
        lastFollowupAt: "2026-12-15",
      },
      {
        id: "enr_2",
        contactId: "ct_2",
        courseId: "crs_1",
        completedModuleIds: ["mod_1"],
        coachNotes: "En attente de son premier export PDF.",
        lastFollowupAt: "2026-12-16",
      },
    ],
    financeEntries: [
      {
        id: "fin_1",
        entryType: "income",
        category: "Ventes Chariow",
        label: "Ventes Ebook WhatsApp (14 exemplaires)",
        amountXof: 49000,
        feesXof: 2450,
        entryDate: "2026-12-09",
      },
      {
        id: "fin_2",
        entryType: "income",
        category: "Ventes Chariow",
        label: "Inscriptions Formation Chariow (5 élèves)",
        amountXof: 60000,
        feesXof: 3000,
        entryDate: "2026-12-14",
      },
      {
        id: "fin_3",
        entryType: "expense",
        category: "Publicité",
        label: "Campagne Facebook / Instagram (Cotonou & Abidjan)",
        amountXof: 22000,
        feesXof: 0,
        entryDate: "2026-12-07",
      },
      {
        id: "fin_4",
        entryType: "expense",
        category: "Outils & Internet",
        label: "Forfait data mobile & abonnement logiciel",
        amountXof: 8000,
        feesXof: 0,
        entryDate: "2026-12-12",
      },
    ],
  };
}

export function loadWorkspaceData(userId?: string): AppData {
  try {
    const raw = localStorage.getItem(scopedKey(userId));
    if (!raw) return createEmptyWorkspaceData();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    const starter = createStarterData();
    return {
      profile: parsed.profile ?? { displayName: "", country: "BJ", chariowStoreUrl: "" },
      ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [],
      posts: Array.isArray(parsed.posts) ? parsed.posts : [],
      ebooks: Array.isArray(parsed.ebooks) ? parsed.ebooks : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      studioAssets: Array.isArray(parsed.studioAssets) ? parsed.studioAssets : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
      financeEntries: Array.isArray(parsed.financeEntries) ? parsed.financeEntries : [],
    };
  } catch {
    return createEmptyWorkspaceData();
  }
}

export function saveWorkspaceData(data: AppData, userId?: string): void {
  try {
    localStorage.setItem(scopedKey(userId), JSON.stringify(data));
  } catch {
    // Quota localStorage dépassé (ex. nombreuses images lourdes dans la galerie)
  }
}

export function resetWorkspaceData(userId?: string): AppData {
  const starter = createEmptyWorkspaceData();
  saveWorkspaceData(starter, userId);
  return starter;
}


export function createEmptyWorkspaceData(): AppData {
  const starter = createStarterData();
  return { ...starter, profile: { displayName: "", country: "BJ", chariowStoreUrl: "" }, ideas: [], posts: [], ebooks: [], courses: [], studioAssets: [], contacts: [], enrollments: [], financeEntries: [] };
}


/**
 * Synchronisation du workspace : les données structurées sont conservées dans
 * Postgres. Les images dataURL restent locales pour préserver le quota Storage.
 */
export async function loadCloudWorkspaceData(userId: string): Promise<{ data: AppData; revision: number } | null> {
  const { supabase } = await import("./supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw new Error("Session invalide pour la synchronisation.");
  const response = await fetch(
    (import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co")
      + "/rest/v1/user_workspaces?user_id=eq." + encodeURIComponent(userId)
      + "&select=workspace_data,schema_version,revision&limit=1",
    { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd", Authorization: "Bearer " + session.access_token } }
  );
  if (!response.ok) throw new Error("Lecture cloud impossible (" + response.status + ").");
  const rows = await response.json() as Array<{ workspace_data: Partial<AppData>; schema_version: number; revision: number }>;
  if (!rows.length || !rows[0].workspace_data) return null;
  const cloud = rows[0].workspace_data;
  const local = loadWorkspaceData(userId);
  const cloudAssets = Array.isArray(cloud.studioAssets) ? cloud.studioAssets : [];
  const localAssets = new Map(local.studioAssets.map((asset) => [asset.id, asset]));
  const mergedAssets = cloudAssets.map((asset) => ({
    ...asset,
    dataUrl: asset.dataUrl || localAssets.get(asset.id)?.dataUrl || "",
  }));
  const data: AppData = {
    profile: cloud.profile ?? local.profile,
    ideas: Array.isArray(cloud.ideas) ? cloud.ideas : [],
    posts: Array.isArray(cloud.posts) ? cloud.posts : [],
    ebooks: Array.isArray(cloud.ebooks) ? cloud.ebooks : [],
    courses: Array.isArray(cloud.courses) ? cloud.courses : [],
    studioAssets: mergedAssets,
    contacts: Array.isArray(cloud.contacts) ? cloud.contacts : [],
    enrollments: Array.isArray(cloud.enrollments) ? cloud.enrollments : [],
    financeEntries: Array.isArray(cloud.financeEntries) ? cloud.financeEntries : [],
  };
  return { data, revision: Number(rows[0].revision) || 1 };
}

const cloudSaveQueues = new Map<string, Promise<void>>();

export function saveCloudWorkspaceData(data: AppData, userId: string, getExpectedRevision: () => number): Promise<number> {
  const previous = cloudSaveQueues.get(userId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(async () => {
    const { supabase } = await import("./supabase");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || session.user.id !== userId) throw new Error("Session invalide pour la synchronisation.");
    const payload: AppData = {
      ...data,
      studioAssets: data.studioAssets.map(({ dataUrl: _localImage, ...asset }) => ({ ...asset, dataUrl: "" })),
    };
    const serialized = JSON.stringify(payload);
    if (new Blob([serialized]).size > 1_800_000) {
      throw new Error("Espace cloud presque plein : réduis les textes ou archives avant la sauvegarde.");
    }
    const expectedRevision = getExpectedRevision();
    const response = await fetch(
      (import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co") + "/rest/v1/rpc/save_user_workspace",
      {
        method: "POST",
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd",
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_user_id: userId, p_workspace_data: payload, p_expected_revision: expectedRevision }),
      }
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error("Sauvegarde cloud impossible (" + response.status + "). " + detail.slice(0, 180));
    }
    const result = await response.json() as Array<{ save_status: string; current_revision: number }>;
    const row = result[0];
    if (!row || row.save_status !== "saved") {
      const error = new Error("CONFLICT: Ce compte a été modifié depuis un autre appareil. Recharge l'espace pour récupérer la version cloud avant de continuer.");
      (error as Error & { code?: string }).code = "WORKSPACE_CONFLICT";
      throw error;
    }
    return Number(row.current_revision);
  });
  const queued = current.then(() => undefined, () => undefined);
  cloudSaveQueues.set(userId, queued);
  return current.finally(() => {
    if (cloudSaveQueues.get(userId) === queued) cloudSaveQueues.delete(userId);
  });
}


export type CloudWorkspaceVersion = {
  revision: number;
  created_at: string;
};

export async function listCloudWorkspaceVersions(userId: string): Promise<CloudWorkspaceVersion[]> {
  const { supabase } = await import("./supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw new Error("Session invalide.");
  const response = await fetch(
    (import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co")
      + "/rest/v1/user_workspace_versions?user_id=eq." + encodeURIComponent(userId)
      + "&select=revision,created_at&order=revision.desc&limit=25",
    { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd", Authorization: "Bearer " + session.access_token } }
  );
  if (!response.ok) throw new Error("Historique indisponible (" + response.status + ").");
  return await response.json() as CloudWorkspaceVersion[];
}

export async function loadCloudWorkspaceVersion(userId: string, revision: number): Promise<AppData> {
  const { supabase } = await import("./supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw new Error("Session invalide.");
  const response = await fetch(
    (import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co")
      + "/rest/v1/user_workspace_versions?user_id=eq." + encodeURIComponent(userId)
      + "&revision=eq." + encodeURIComponent(String(revision)) + "&select=workspace_data&limit=1",
    { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd", Authorization: "Bearer " + session.access_token } }
  );
  if (!response.ok) throw new Error("Version indisponible (" + response.status + ").");
  const rows = await response.json() as Array<{ workspace_data: Partial<AppData> }>;
  if (!rows[0]?.workspace_data) throw new Error("Cette version n'existe plus.");
  const value = rows[0].workspace_data;
  const local = loadWorkspaceData(userId);
  return {
    profile: value.profile ?? local.profile,
    ideas: Array.isArray(value.ideas) ? value.ideas : [],
    posts: Array.isArray(value.posts) ? value.posts : [],
    ebooks: Array.isArray(value.ebooks) ? value.ebooks : [],
    courses: Array.isArray(value.courses) ? value.courses : [],
    studioAssets: (Array.isArray(value.studioAssets) ? value.studioAssets : []).map(asset => ({
      ...asset, dataUrl: asset.dataUrl || local.studioAssets.find(item => item.id === asset.id)?.dataUrl || ""
    })),
    contacts: Array.isArray(value.contacts) ? value.contacts : [],
    enrollments: Array.isArray(value.enrollments) ? value.enrollments : [],
    financeEntries: Array.isArray(value.financeEntries) ? value.financeEntries : [],
  };
}
