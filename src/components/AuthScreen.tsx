import { useState, type FormEvent } from "react";
import { ArrowRight, ArrowLeft, Eye, EyeOff, Layers3, BookOpen, Sparkles, ChartNoAxesCombined, CheckCircle2, Mail, LockKeyhole } from "lucide-react";
import { supabase } from "../lib/supabase";

type AuthMode = "login" | "signup" | "recover" | "update";
interface AuthScreenProps { recoveryFlow?: boolean; onComplete: () => void; }

const inputClass = "w-full h-12 rounded-xl border border-[#D0D5DD] bg-white px-4 text-[14px] text-[#101828] placeholder:text-[#98A2B3] outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10";

export default function AuthScreen({ recoveryFlow = false, onComplete }: AuthScreenProps) {
  const [intro, setIntro] = useState(!recoveryFlow);
  const [mode, setMode] = useState<AuthMode>(recoveryFlow ? "update" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const changeMode = (next: AuthMode) => { setMode(next); setError(""); setMessage(""); setPassword(""); setConfirmPassword(""); };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Choisis un mot de passe d'au moins 8 caractères.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin },
        });
        if (authError) throw authError;
        if (!data.session) setMessage("Un e-mail de confirmation vient de t'être envoyé. Confirme ton adresse pour ouvrir ton Studio.");
        else onComplete();
      } else if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (authError) throw authError;
        onComplete();
      } else if (mode === "recover") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin + "/?auth=recovery" });
        if (authError) throw authError;
        setMessage("Si un compte correspond à cette adresse, un lien de récupération vient d'être envoyé. Vérifie aussi tes courriers indésirables.");
      } else {
        if (password.length < 8) throw new Error("Le nouveau mot de passe doit contenir au moins 8 caractères.");
        if (password !== confirmPassword) throw new Error("Les deux mots de passe ne correspondent pas.");
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setMessage("Ton mot de passe a été mis à jour. Tu peux retrouver ton Studio.");
        window.history.replaceState({}, document.title, window.location.pathname);
        onComplete();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue. Réessaie dans un instant.");
    } finally { setBusy(false); }
  }

  if (intro) return (
    <main className="min-h-screen bg-[#F7F8FA] text-[#101828] px-5 py-8 sm:px-8 grid place-items-center">
      <div className="w-full max-w-5xl">
        <div className="flex items-center gap-3 mb-12">
          <div className="h-11 w-11 rounded-2xl bg-[#0F766E] text-white grid place-items-center"><Layers3 className="w-5 h-5" /></div>
          <div><p className="font-bold tracking-tight">Chariows Studio</p><p className="text-xs text-[#667085]">L'atelier des créateurs numériques</p></div>
        </div>
        <div className="grid lg:grid-cols-[1.1fr_.9fr] gap-10 lg:gap-16 items-center">
          <section>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#0F766E] mb-4">Ton espace de création</p>
            <h1 className="font-display text-4xl sm:text-5xl leading-[1.08] font-bold tracking-tight">Tes idées méritent mieux que des dizaines de copier-coller.</h1>
            <p className="mt-5 text-base sm:text-lg leading-8 text-[#667085] max-w-xl">Chariows Studio t'aide à transformer tes contenus en produits numériques bien organisés, prêts à être présentés, vendus et suivis.</p>
            <button onClick={() => setIntro(false)} className="mt-8 h-12 px-6 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm">Entrer dans le Studio <ArrowRight className="w-4 h-4" /></button>
            <p className="mt-4 text-xs text-[#98A2B3]">Un seul espace. Un travail plus clair. Tu gardes la main.</p>
          </section>
          <section className="grid gap-3">
            {[{icon:BookOpen,title:"Créer et structurer",desc:"Ebooks, formations et contenus organisés sans recommencer de zéro."},{icon:Sparkles,title:"Produire plus simplement",desc:"Des outils pour préparer tes supports et tes visuels."},{icon:ChartNoAxesCombined,title:"Garder le contrôle",desc:"Clients, élèves et rentabilité réunis dans le même espace."}].map((item) => { const Icon=item.icon; return <div key={item.title} className="rounded-2xl border border-[#E4E7EC] bg-white p-5 flex gap-4"><div className="h-10 w-10 rounded-xl bg-[#F0FDFA] text-[#0F766E] grid place-items-center shrink-0"><Icon className="w-5 h-5" /></div><div><h2 className="text-sm font-bold">{item.title}</h2><p className="mt-1 text-sm leading-6 text-[#667085]">{item.desc}</p></div></div>; })}</section>
        </div>
        <p className="mt-14 text-center text-xs text-[#98A2B3]">Chariows Studio · Conçu pour les créateurs francophones</p>
      </div>
    </main>
  );

  const title = mode === "signup" ? "Crée ton espace" : mode === "recover" ? "Récupère ton accès" : mode === "update" ? "Nouveau mot de passe" : "Content de te revoir";
  const subtitle = mode === "signup" ? "Quelques informations et ton Studio sera prêt." : mode === "recover" ? "On t'envoie un lien sécurisé à ton adresse e-mail." : mode === "update" ? "Choisis un nouveau mot de passe pour ton compte." : "Connecte-toi pour retrouver ton travail.";
  return (
    <main className="min-h-screen bg-[#F7F8FA] px-5 py-8 grid place-items-center">
      <div className="w-full max-w-md">
        <button onClick={() => { setIntro(true); setError(""); setMessage(""); }} className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#344054]"><ArrowLeft className="w-4 h-4" /> Chariows Studio</button>
        <div className="rounded-3xl border border-[#E4E7EC] bg-white p-6 sm:p-8 shadow-[0_12px_40px_rgba(16,24,40,.06)]">
          <div className="h-11 w-11 rounded-2xl bg-[#F0FDFA] text-[#0F766E] grid place-items-center mb-6"><LockKeyhole className="w-5 h-5" /></div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#667085]">{subtitle}</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            {mode === "signup" && <label className="block text-sm font-medium text-[#344054]">Nom ou nom d'activité<input required autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Ton nom" className={inputClass+" mt-2"} /></label>}
            {mode !== "update" && <label className="block text-sm font-medium text-[#344054]">Adresse e-mail<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="toi@exemple.com" className={inputClass+" mt-2"} /></label>}
            {mode !== "recover" && <label className="block text-sm font-medium text-[#344054]">{mode === "update" ? "Nouveau mot de passe" : "Mot de passe"}<span className="relative block mt-2"><input required minLength={8} type={showPassword?"text":"password"} autoComplete={mode==="login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 caractères minimum" className={inputClass+" pr-12"} /><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Masquer le mot de passe":"Afficher le mot de passe"} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]">{showPassword?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button></span></label>}
            {mode === "update" && <label className="block text-sm font-medium text-[#344054]">Confirmer le mot de passe<input required minLength={8} type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} className={inputClass+" mt-2"} /></label>}
            {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-100 px-3 py-3 text-sm text-red-700">{error}</p>}
            {message && <p role="status" className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-3 py-3 text-sm text-[#115E59] flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5"/>{message}</p>}
            <button disabled={busy} className="w-full h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2">{busy?"Patiente…":mode==="signup"?"Créer mon compte":mode==="recover"?"Envoyer le lien":mode==="update"?"Enregistrer le mot de passe":"Se connecter"} <ArrowRight className="w-4 h-4"/></button>
          </form>
          {mode === "login" && <div className="mt-5 text-center"><button onClick={()=>changeMode("recover")} className="text-sm font-medium text-[#0F766E]">Mot de passe oublié ?</button></div>}
          {mode !== "update" && <div className="mt-7 pt-6 border-t border-[#EAECF0] text-center text-sm text-[#667085]">{mode==="signup"?"Tu as déjà un compte ?":"Pas encore de compte ?"} <button onClick={()=>changeMode(mode==="signup"?"login":"signup")} className="font-semibold text-[#0F766E]">{mode==="signup"?"Se connecter":"Créer un compte"}</button></div>}
          {mode === "recover" && <button onClick={()=>changeMode("login")} className="mt-4 w-full text-sm text-[#667085]">Retour à la connexion</button>}
        </div>
        <p className="mt-6 text-center text-xs text-[#98A2B3]">Connexion sécurisée · Tes créations restent privées</p>
      </div>
    </main>
  );
}
