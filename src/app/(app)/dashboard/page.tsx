// Dashboard collaborateur — contenu validé section 9 :
// pointage du jour, tâches prioritaires, Kanban personnel.
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {minutesObjectif} from "@/lib/objectifsHoraires";
import {dateLocale,bornesJour,dureeJour} from "@/lib/pointageFlexible";
import type { PrioriteTache, StatutTache } from "@/types/database";

const PRIORITE_ORDRE: Record<PrioriteTache, number> = { urgent: 0, important: 1, normal: 2 };
const PRIORITE_LABEL: Record<PrioriteTache, string> = { urgent: "Urgent", important: "Important", normal: "Normal" };
const PRIORITE_COLOR: Record<PrioriteTache, string> = {
  urgent: "var(--urgent)",
  important: "var(--important)",
  normal: "var(--normal)",
};
const STATUT_COMPTEUR_LABEL: Record<StatutTache, string> = {
  a_faire: "à faire",
  en_cours: "en cours",
  en_attente: "en attente",
  terminee: "terminées",
};

function dateDuJour() {
  return dateLocale();
}

function formatDuree(totalSecondes: number) {
  const s = Math.max(0, Math.floor(totalSecondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h${String(m).padStart(2, "0")}`;
}

function formatHeure(iso: string) {
  return new Date(iso).toLocaleTimeString("fr-FR", { timeZone:"Indian/Antananarivo", hour: "2-digit", minute: "2-digit" });
}

export default async function DashboardCollaborateur() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const aujourdhui = dateDuJour();

  const [{ data: profil }, { data: pointage }, { data: tachesBrutes }] = await Promise.all([
    supabase.from("utilisateurs").select("nom,mode_pointage,flexible_depuis,objectif_minutes").eq("id", user.id).single(),
    supabase.from("pointages").select("*").eq("utilisateur_id", user.id).eq("date", aujourdhui).maybeSingle(),
    supabase.from("taches").select("id, titre, statut, priorite, echeance").eq("assigne_id", user.id).is("deleted_at", null),
  ]);

  const flexible=profil?.mode_pointage==="flexible"&&!!profil.flexible_depuis&&profil.flexible_depuis<=aujourdhui&&pointage?.statut!=="ouvert";
  const b=bornesJour();
  const {data:flex,error:flexError}=flexible?await supabase.from("pointages_flexibles").select("*").eq("utilisateur_id",user.id).lt("debut",new Date(b.fin).toISOString()).or("fin.is.null,fin.gt."+new Date(b.debut).toISOString()):{data:[],error:null};
  const {data:hist,error:histErr}=flexible?await supabase.from("objectifs_horaires").select("*").eq("utilisateur_id",user.id).lte("date_effet",aujourdhui):{data:[],error:null};
  const objectif=minutesObjectif(hist??[],aujourdhui);
  const totalFlex=(flex??[]).reduce((acc,s)=>acc+dureeJour(s,Date.now(),b.debut,b.fin),0);
  const taches = tachesBrutes ?? [];
  const compteursStatut: Record<StatutTache, number> = { a_faire: 0, en_cours: 0, en_attente: 0, terminee: 0 };
  for (const t of taches) compteursStatut[t.statut]++;

  const tachesPrioritaires = taches
    .filter((t) => t.statut !== "terminee")
    .slice()
    .sort((a, b) => {
      const diff = PRIORITE_ORDRE[a.priorite] - PRIORITE_ORDRE[b.priorite];
      if (diff !== 0) return diff;
      if (!a.echeance) return 1;
      if (!b.echeance) return -1;
      return a.echeance.localeCompare(b.echeance);
    })
    .slice(0, 5);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 32 }}>
      <div className="rev-employee-greeting"><small>Mon espace · Activité quotidienne</small><h1 style={{ color: "var(--navy)",margin:"8px 0" }}>Bonjour {profil?.nom ?? ""}</h1><p style={{color:"var(--ink-2)",margin:0}}>Retrouve tes horaires, tes priorités et les applications de ton quotidien.</p></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginTop: 24 }}>
        <section className="card-2 rev-kpi-card" data-tone="glacier">
          <h3 style={{color:"var(--primary-hover)"}}>Pointage du jour</h3>
          {flexible ? (<p style={{color:"var(--ink-2)"}}>{flexError?"Session à vérifier":(flex??[]).some(s=>!s.fin)?"Online":"Offline"} · {formatDuree(totalFlex)} / {histErr?"Objectif à vérifier":objectif>0?formatDuree(objectif*60):"Sans objectif"}</p>) : !pointage ? (
            <p style={{ color: "var(--ink-2)" }}>Pas encore pointé aujourd&apos;hui.</p>
          ) : pointage.statut === "ouvert" ? (
            <p style={{ color: "var(--ink-2)" }}>Arrivée à {formatHeure(pointage.check_in!)} — en cours.</p>
          ) : (
            <p style={{ color: "var(--ink-2)" }}>
              {formatHeure(pointage.check_in!)} → {formatHeure(pointage.check_out!)} (
              {formatDuree(pointage.duree_secondes ?? 0)})
            </p>
          )}
          <a href="/pointage" style={{ fontSize: 13, color: "var(--navy)", fontWeight: 600 }}>
            Voir mes horaires &rarr;
          </a>
        </section>

        <section className="card-2">
          <h3 style={{color:"var(--navy)"}}>Tâches prioritaires</h3>
          {tachesPrioritaires.length === 0 ? (
            <p style={{ color: "var(--ink-2)" }}>Aucune tâche en attente.</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {tachesPrioritaires.map((t) => (
                <li key={t.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
                  <span>{t.titre}</span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: PRIORITE_COLOR[t.priorite],
                      textTransform: "uppercase",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {PRIORITE_LABEL[t.priorite]}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <a href="/kanban" style={{ fontSize: 13, color: "var(--navy)", fontWeight: 600, marginTop: 8, display: "inline-block" }}>
            Voir tout &rarr;
          </a>
        </section>

        <section className="card-2 rev-kpi-card" data-tone="lavender">
          <h3>Kanban personnel</h3>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13, color: "var(--ink-2)" }}>
            {(Object.keys(STATUT_COMPTEUR_LABEL) as StatutTache[]).map((statut) => (
              <span key={statut}>
                {compteursStatut[statut]} {STATUT_COMPTEUR_LABEL[statut]}
              </span>
            ))}
          </div>
          <a href="/kanban" style={{ fontSize: 13, color: "var(--navy)", fontWeight: 600, marginTop: 8, display: "inline-block" }}>
            Ouvrir &rarr;
          </a>
        </section>
      </div>
      <section className="card-2" style={{marginTop:18}}><h2 style={{margin:"0 0 8px",fontSize:18,color:"var(--navy)"}}>Accès rapides</h2><div className="rev-employee-links"><a href="/pointage">Mes horaires</a><a href="/planning">Mon planning</a><a href="/kanban">Mes tâches</a><a href="/conges">Congés & absences</a><a href="/rapports">Rapports & qualité</a><a href="/idees">Boîte à idées</a></div></section>
    </main>
  );
}
