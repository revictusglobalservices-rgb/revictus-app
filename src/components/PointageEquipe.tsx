"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const libelles = {
  arrivee: "Pointer l’arrivée",
  depart: "Pointer le départ",
  dejeuner_debut: "Commencer la pause déjeuner",
  dejeuner_fin: "Terminer la pause déjeuner",
  pause_debut: "Commencer une pause courte",
  pause_fin: "Terminer la pause courte",
  session_debut: "Démarrer ou reprendre le travail",
  session_fin: "Arrêter le travail",
};
export type EtatPointageDelegue = {
  mode: "fixe" | "flexible";
  actions: Array<keyof typeof libelles>;
  historique: Array<{ id: number; action: keyof typeof libelles; auteur: string; horodatage: string }>;
};

const heure = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Indian/Antananarivo",
});

export default function PointageEquipe({ collaborateurs }: { collaborateurs: Array<{ id: string; nom: string }> }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [etat, setEtat] = useState<EtatPointageDelegue | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function charger(cible: string, action?: keyof typeof libelles) {
    if (busy || !cible) return;
    if (action === "depart" && !window.confirm("Confirmer le départ de ce collaborateur ?")) return;
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      const { data, error } = await client.rpc("pointer_pour_collaborateur", {
        p_cible: cible,
        ...(action ? { p_action: action } : {}),
      });
      if (error || !data) {
        setEtat(null);
        setMessage("Pointage indisponible. Rechargez l’état du collaborateur.");
        return;
      }
      setEtat(data);
      if (action) {
        setMessage("Pointage enregistré.");
        router.refresh();
      }
    } catch {
      setEtat(null);
      setMessage("Impossible de confirmer le pointage. Rechargez l’état du collaborateur.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card-2" style={{marginBlock: 16}}>
    <h2>Pointage d’équipe</h2>
    <label htmlFor="pointage-collaborateur">Collaborateur</label>{" "}
    <select id="pointage-collaborateur" value={id} disabled={busy} onChange={event => {
      const cible = event.target.value;
      setId(cible);
      setEtat(null);
      setMessage("");
      void charger(cible);
    }}>
      <option value="">Sélectionner</option>
      {collaborateurs.map(membre => <option key={membre.id} value={membre.id}>{membre.nom}</option>)}
    </select>{" "}
    <button disabled={busy || !id} onClick={() => void charger(id)}>Recharger l’état</button>
    {etat && <>
      <p>{etat.mode === "fixe" ? "Horaire fixe" : "Horaire flexible"}</p>
      <div style={{display:"flex", flexWrap:"wrap", gap:8}}>
        {etat.actions.map(action => <button key={action} disabled={busy} onClick={() => void charger(id, action)}>{libelles[action]}</button>)}
      </div>
      {etat.actions.length === 0 && <p>Aucun pointage disponible pour la journée.</p>}
      {etat.historique.length > 0 && <details>
        <summary>Historique des pointages délégués</summary>
        <ul>{etat.historique.map(entree => <li key={entree.id}>{heure.format(new Date(entree.horodatage))} · {libelles[entree.action]} · par {entree.auteur}</li>)}</ul>
      </details>}
    </>}
    <p role="status">{busy ? "Chargement…" : message}</p>
  </section>;
}
