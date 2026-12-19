import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface Props {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: Props) {
  const { canPromptInstall, isInstalled, isIos, installApp } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;
  if (!canPromptInstall && !isIos) return null;

  const handleClick = async () => {
    if (canPromptInstall) {
      await installApp();
    } else if (isIos) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F7F8FA] text-[#344054] text-xs font-medium transition-colors ${
          compact ? "px-2.5 py-2" : "px-3 py-2"
        }`}
      >
        <Download className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
        <span className="truncate">Installer l'application</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#101828]/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Installer sur iPhone ou iPad"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-3 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share className="w-4 h-4 text-[#0F766E]" />
                <h3 className="font-display font-semibold text-sm text-[#101828]">
                  Ajouter sur l'écran d'accueil
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-1 rounded-md text-[#667085] hover:bg-[#F2F4F7]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#475467] leading-relaxed">
              Dans Safari, appuyez sur l'icône <strong>Partager</strong> en bas de l'écran, puis sélectionnez <strong>Sur l'écran d'accueil</strong> pour utiliser Atelier Créateur en accès rapide et hors ligne.
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[40px] rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
