export const VISUAL_COMMANDS = [
  { code: "/Visuel", label: "Créer un visuel", instruction: "Créer une image de communication professionnelle adaptée à l’objectif décrit." },
  { code: "/Objectif-premium", label: "Objectif premium", instruction: "Direction artistique premium : composition soignée, hiérarchie visuelle par les formes, lumière maîtrisée, finitions haut de gamme, rendu crédible et professionnel." },
  { code: "/Couverture", label: "Couverture", instruction: "Composer une couverture éditoriale verticale avec un sujet principal fort et une zone calme réservée au futur titre." },
  { code: "/Publicite", label: "Publicité", instruction: "Créer un visuel publicitaire qui attire rapidement l’attention, montre clairement le produit ou service et garde une zone libre pour le texte commercial." },
  { code: "/Mockup", label: "Mockup produit", instruction: "Mettre en scène le produit numérique dans un mockup réaliste et élégant (livre, téléphone, tablette ou ordinateur selon le contexte), sans texte lisible." },
  { code: "/Story", label: "Story verticale", instruction: "Composer pour un écran mobile vertical 9:16, sujet immédiatement identifiable, marges de sécurité et espace de texte." },
  { code: "/Carre", label: "Publication carrée", instruction: "Composer une image carrée 1:1 lisible sur les réseaux sociaux, avec un sujet central et une composition équilibrée." },
  { code: "/Minimaliste", label: "Style minimaliste", instruction: "Style minimaliste : peu d’éléments, espace négatif généreux, formes simples, palette restreinte et contraste maîtrisé." },
  { code: "/Luxe", label: "Style luxe", instruction: "Esthétique luxe contemporaine, matériaux raffinés, éclairage cinématographique subtil, détails précis, sans surcharge ni faux logos." },
  { code: "/Afrique", label: "Inspiration africaine", instruction: "Inspiration africaine contemporaine et authentique : matières, couleurs, architecture ou détails culturels pertinents au sujet, sans clichés ni symboles inventés." },
  { code: "/Espace-texte", label: "Réserver une zone texte", instruction: "Laisser une zone de composition volontairement dégagée pour que l’utilisateur ajoute ensuite ses propres titres et textes." },
  { code: "/Sans-texte", label: "Zéro texte", instruction: "Image strictement sans texte : aucun mot, lettre, chiffre, logo, signature, filigrane ou faux caractère." },
] as const;

const COMMAND_MAP = new Map(VISUAL_COMMANDS.map((item) => [item.code.toLowerCase(), item]));

export function expandVisualPrompt(rawPrompt: string): { prompt: string; commands: string[] } {
  const lines = rawPrompt.split(/\r?\n/);
  const commands: string[] = [];
  const instructions: string[] = [];
  const remaining: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(/^(\/[^\s]+)(?:\s+(.*))?$/);
    if (match) {
      const command = COMMAND_MAP.get(match[1].toLowerCase());
      if (command) {
        commands.push(command.code);
        instructions.push(command.instruction);
        if (match[2]?.trim()) remaining.push(match[2].trim());
        continue;
      }
    }
    remaining.push(line);
  }

  const description = remaining.join("\n").trim();
  return {
    commands,
    prompt: [description, ...instructions].filter(Boolean).join("\n\n"),
  };
}
