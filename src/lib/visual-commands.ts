export const VISUAL_COMMANDS = [
  { code: "/Visuel", label: "Créer un visuel", instruction: "Créer une image de communication professionnelle adaptée à l’objectif décrit." },
  { code: "/Objectif-premium", label: "Objectif premium", instruction: "Direction artistique premium : composition soignée, lumière maîtrisée, finitions haut de gamme et rendu professionnel." },
  { code: "/Couverture", label: "Couverture", instruction: "Composer une couverture éditoriale verticale avec un sujet principal fort et une zone calme réservée au futur titre." },
  { code: "/Publicite", label: "Publicité", instruction: "Créer un visuel publicitaire qui attire rapidement l’attention, montre le produit ou service et garde une zone libre pour le texte commercial." },
  { code: "/Mockup", label: "Mockup produit", instruction: "Mettre en scène le produit numérique dans un mockup réaliste et élégant, sans texte lisible." },
  { code: "/Story", label: "Story verticale", instruction: "Composer pour un écran mobile vertical 9:16, sujet immédiatement identifiable, marges de sécurité et espace de texte." },
  { code: "/Carre", label: "Publication carrée", instruction: "Composer une image carrée 1:1 adaptée aux réseaux sociaux, avec un sujet central et une composition équilibrée." },
  { code: "/Minimaliste", label: "Style minimaliste", instruction: "Style minimaliste : peu d’éléments, espace négatif généreux, formes simples et palette restreinte." },
  { code: "/Luxe", label: "Style luxe", instruction: "Esthétique luxe contemporaine, matériaux raffinés, éclairage cinématographique subtil et détails précis." },
  { code: "/Afrique", label: "Inspiration africaine", instruction: "Inspiration africaine contemporaine et authentique, pertinente au sujet, sans clichés ni symboles inventés." },
  { code: "/Espace-texte", label: "Réserver une zone texte", instruction: "Laisser une zone de composition volontairement dégagée pour que l’utilisateur ajoute ensuite ses propres textes." },
  { code: "/Sans-texte", label: "Zéro texte", instruction: "Image strictement sans texte : aucun mot, lettre, chiffre, logo, signature, filigrane ou faux caractère." },
] as const;

const COMMAND_MAP = new Map<string, (typeof VISUAL_COMMANDS)[number]>(VISUAL_COMMANDS.map((item) => [item.code.toLowerCase(), item]));
// Accept natural spellings, accents and aliases typed on mobile.
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-_\s]/g, "");
for (const item of VISUAL_COMMANDS) COMMAND_MAP.set(normalize(item.code), item);
for (const alias of ["/sans texte", "/sans-texte", "/sans-texte", "/sanstext", "/sans texte svp"]) {
  COMMAND_MAP.set(normalize(alias), VISUAL_COMMANDS[11]);
}

export function expandVisualPrompt(rawPrompt: string): { prompt: string; commands: string[] } {
  const commands: string[] = [];
  const instructions: string[] = [];
  // Match multi-word commands before single tokens; leave unknown slash text intact.
  const normalized = rawPrompt.replace(/\/(?:objectif\s+premium|sans\s+texte|espace\s+texte)(?=\s|[.,;:!?]|$)/gi, (match) => match.replace(/\s+/g, "-"));
  const description = normalized.replace(/\/[\p{L}\p{N}_-]+/gu, (token) => {
    const command = COMMAND_MAP.get(token.toLowerCase()) || COMMAND_MAP.get(normalize(token));
    if (!command) return token;
    if (!commands.includes(command.code)) {
      commands.push(command.code);
      instructions.push(command.instruction);
    }
    return " ";
  }).replace(/[ \t]+/g, " ").trim();
  const noText = "IMPORTANT : ne produire aucun texte, aucune lettre, aucun chiffre, aucun logo, aucune signature ni filigrane. Laisser les zones de texte vierges ; le texte sera ajouté séparément par l’utilisateur.";
  return { commands, prompt: [description, ...instructions, noText].filter(Boolean).join("\n\n") };
}
