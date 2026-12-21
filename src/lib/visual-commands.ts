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

const COMMAND_MAP = new Map(VISUAL_COMMANDS.map((item) => [item.code.toLowerCase(), item]));

export function expandVisualPrompt(rawPrompt: string): { prompt: string; commands: string[] } {
  const normalized = rawPrompt.replace(/\/Objectif\s+premium/gi, "/Objectif-premium");
  const commands: string[] = [];
  const instructions: string[] = [];
  const remaining: string[] = [];

  for (const line of normalized.split(/\r?\n/)) {
    const tokens = line.match(/\/[^\s]+/g) || [];
    let description = line;
    for (const token of tokens) {
      const command = COMMAND_MAP.get(token.toLowerCase());
      if (!command) continue;
      commands.push(command.code);
      instructions.push(command.instruction);
      description = description.replace(token, " ");
    }
    description = description.replace(/\s+/g, " ").trim();
    if (description) remaining.push(description);
  }

  return {
    commands,
    prompt: [remaining.join("\n"), ...instructions].filter(Boolean).join("\n\n"),
  };
}
