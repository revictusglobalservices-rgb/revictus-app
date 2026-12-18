"use client";
import {useState,type FormEvent} from "react";
import TeamAvatar from "@/components/TeamAvatar";
import {useRouter} from "next/navigation";
import {inviterCollaborateur,renvoyerInvitation,configurerPointage,modifierCollaborateur,changerStatutCollaborateur,planifierObjectif,corrigerAdresseInvitation} from "@/app/(app)/manager/collaborateurs/actions";
import type {RoleUtilisateur,StatutUtilisateur,ObjectifHoraire} from "@/types/database";

type Membre={id:string;nom:string;photo_url?:string|null;email:string;role:RoleUtilisateur;manager_id:string|null;statut:StatutUtilisateur;mode_pointage:"fixe"|"flexible";objectif_minutes:number|null;flexible_depuis:string|null};
const labels:Record<StatutUtilisateur,string>={actif:"Actif",invite:"Invité",suspendu:"Suspendu",archive:"Archivé"};
const roles:Record<RoleUtilisateur,string>={admin:"Administrateur",manager:"Manager",collaborateur:"Collaborateur"};
const champ={padding:"10px 12px",border:"1px solid var(--border)",borderRadius:8,width:"100%",fontSize:14,background:"var(--surface)"};
const btn={padding:"10px 14px",border:0,borderRadius:8,background:"var(--navy)",color:"white",cursor:"pointer",fontWeight:600};
export default function CollaborateursPanel({membres,statutsActifs=false,objectifs=[],demo=false}:{membres:Membre[];statutsActifs?:boolean;objectifs?:ObjectifHoraire[];demo?:boolean}){
 const router=useRouter();
 const [ouvert,setOuvert]=useState(false),[nom,setNom]=useState(""),[email,setEmail]=useState(""),[role,setRole]=useState("collaborateur"),[managerId,setManagerId]=useState(""),[recherche,setRecherche]=useState(""),[filtre,setFiltre]=useState("tous"),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 async function ajouter(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return;setBusy(true);setMessage("");
   try{const r=await inviterCollaborateur({nom,email,role,managerId});setMessage(r.message);if(r.ok||("created" in r&&r.created)){setNom("");setEmail("");setRole("collaborateur");setManagerId("");setOuvert(false);}router.refresh();}
   catch{setMessage("Une erreur est survenue. Vérifiez la liste avant de réessayer.");}
   finally{setBusy(false);}
 }
 async function renvoyer(id:string){
   if(busy)return;setBusy(true);setMessage("");
   try{const r=await renvoyerInvitation(id);setMessage(r.message);router.refresh();}
   catch{setMessage("Impossible de renvoyer l’invitation.");}
   finally{setBusy(false);}
 }
 const [config,setConfig]=useState<Membre|null>(null),[mode,setMode]=useState<"fixe"|"flexible">("fixe"),[heures,setHeures]=useState(6),[date,setDate]=useState("");
 function ouvrirConfig(m:Membre){setConfig(m);setMode(m.mode_pointage);setHeures((m.objectif_minutes??360)/60);setDate(m.flexible_depuis??"");setMessage("");}
 async function sauvegarder(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!config||busy)return;setBusy(true);try{const r=await configurerPointage(config.id,mode,Math.round(heures*60),date);setMessage(r.message);if(r.ok)setConfig(null);router.refresh()}catch{setMessage("Échec de l’enregistrement.")}finally{setBusy(false)}}
 const [modif,setModif]=useState<Membre|null>(null),[nomModif,setNomModif]=useState(""),[roleModif,setRoleModif]=useState("collaborateur"),[managerModif,setManagerModif]=useState("");
 function ouvrirModif(m:Membre){setModif(m);setNomModif(m.nom);setRoleModif(m.role);setManagerModif(m.manager_id??"");setMessage("");setConfig(null);}
 async function enregistrerModif(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!modif||busy)return;setBusy(true);try{const r=await modifierCollaborateur(modif.id,{nom:nomModif,role:roleModif,managerId:managerModif});setMessage(r.message);if(r.ok)setModif(null);router.refresh()}catch{setMessage("Impossible d’enregistrer.")}finally{setBusy(false)}}
 async function statut(m:Membre,s:"actif"|"suspendu"|"archive"){if(busy||!statutsActifs||!window.confirm((s==="actif"?"Réactiver":s==="suspendu"?"Suspendre":"Archiver")+" le compte de "+m.nom+" ? L’historique sera conservé."))return;setBusy(true);try{const r=await changerStatutCollaborateur(m.id,s);setMessage(r.message);router.refresh()}catch{setMessage("Impossible de modifier le statut.")}finally{setBusy(false)}}
 const [objectifMembre,setObjectifMembre]=useState<Membre|null>(null),[objHeures,setObjHeures]=useState(6),[objJours,setObjJours]=useState<number[]>([1,2,3,4,5]),[objDate,setObjDate]=useState("");
 function ouvrirObjectif(m:Membre){const h=objectifs.filter(o=>o.utilisateur_id===m.id).sort((a,b)=>b.date_effet.localeCompare(a.date_effet))[0];setObjectifMembre(m);setObjHeures((h?.objectif_minutes??m.objectif_minutes??360)/60);setObjJours(h?.jours??[1,2,3,4,5]);setObjDate("");setConfig(null);setModif(null);setMessage("");}
 async function enregistrerObjectif(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!objectifMembre||busy)return;setBusy(true);try{const r=await planifierObjectif(objectifMembre.id,Math.round(objHeures*60),objJours,objDate);setMessage(r.message);if(r.ok)setObjectifMembre(null);router.refresh()}catch{setMessage("Impossible de planifier l’objectif.")}finally{setBusy(false)}}
 const [invitationEmail, setInvitationEmail] = useState<Membre | null>(null);
 async function enregistrerAdresseInvitation(e: FormEvent<HTMLFormElement>) {
   e.preventDefault();
   if (!invitationEmail || busy) return;
   const nouvelleAdresse = new FormData(e.currentTarget).get("adresse");
   if (typeof nouvelleAdresse !== "string") return;
   setBusy(true);
   try {
     const resultat = await corrigerAdresseInvitation(invitationEmail.id, invitationEmail.email, nouvelleAdresse);
     setMessage(resultat.message);
     if (resultat.ok) setInvitationEmail(null);
     router.refresh();
   } catch {
     setMessage("Impossible de corriger cette adresse.");
   } finally {
     setBusy(false);
   }
 }
 const visibles=membres.filter(m=>(filtre==="tous"||m.statut===filtre)&&(m.nom+" "+m.email).toLowerCase().includes(recherche.trim().toLowerCase()));
 return <main style={{maxWidth:1200,margin:"auto",padding:32}}>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap"}}><div><p style={{color:"var(--ink-2)",fontSize:13}}>Administration · Équipe</p><h1 style={{color:"var(--navy)",margin:"0 0 6px"}}>Collaborateurs</h1><p style={{color:"var(--ink-2)"}}>Gérer les membres et leurs accès.</p></div><button style={btn} disabled={demo} onClick={()=>setOuvert(!ouvert)}>+ Ajouter un collaborateur</button></div>
   <div className="rev-mobile-kpis" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:12,margin:"24px 0"}}>{["tous","actif","invite","suspendu"].map(s=><section key={s} className="card-2"><span style={{color:"var(--ink-2)"}}>{s==="tous"?"Total":labels[s as StatutUtilisateur]}</span><div className="rev-kpi-value" style={{fontSize:32,marginTop:8}}>{s==="tous"?membres.length:membres.filter(m=>m.statut===s).length}</div></section>)}</div>
   {invitationEmail && <section className="card-2" style={{marginBottom:20}}>
     <h2>Modifier l’adresse e-mail de {invitationEmail.nom}</h2>
     <form key={invitationEmail.id} onSubmit={enregistrerAdresseInvitation}>
       <label htmlFor="invitation-adresse">Adresse de connexion</label>
       <input id="invitation-adresse" name="adresse" type="email" required maxLength={254} defaultValue={invitationEmail.email} style={champ}/>
       <button type="submit" style={btn} disabled={busy}>Enregistrer</button>
       <button type="button" disabled={busy} onClick={()=>setInvitationEmail(null)}>Annuler</button>
     </form>
   </section>}
   {ouvert&&<section className="card-2" style={{marginBottom:20}}><h2 style={{marginTop:0,color:"var(--navy)"}}>Nouveau collaborateur</h2><form onSubmit={ajouter}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:16}}>
    <label>Nom complet<input style={champ} value={nom} onChange={e=>setNom(e.target.value)} placeholder="Prénom et nom" required maxLength={120}/></label>
    <label>E-mail<input style={champ} value={email} type="email" onChange={e=>setEmail(e.target.value)} placeholder="nom@example.com" required maxLength={254}/></label>
    <label>Rôle<select style={champ} value={role} onChange={e=>setRole(e.target.value)}><option value="collaborateur">Collaborateur</option><option value="manager">Manager</option></select></label>
    <label>Manager direct<select style={champ} value={managerId} onChange={e=>setManagerId(e.target.value)}><option value="">Aucun manager</option>{membres.filter(m=>["admin","manager"].includes(m.role)&&m.statut==="actif").map(m=><option key={m.id} value={m.id}>{m.nom}</option>)}</select></label></div>
    <p style={{color:"var(--ink-2)",fontSize:13}}>Un e-mail d’activation sera envoyé à cette adresse.</p>
    <div style={{display:"flex",justifyContent:"flex-end",gap:12,marginTop:16}}><button type="button" disabled={busy||demo} onClick={()=>setOuvert(false)}>Annuler</button><button style={btn} type="submit" disabled={busy}>{busy?"Envoi en cours…":"Envoyer l’invitation"}</button></div>
   </form></section>}
   {config&&<section className="card-2" style={{marginBottom:20}}><h2 style={{color:"var(--navy)"}}>Pointage — {config.nom}</h2><form onSubmit={sauvegarder} style={{display:"grid",gap:12}}><label>Mode de pointage<select style={champ} value={mode} onChange={e=>setMode(e.target.value as "fixe"|"flexible")}><option value="fixe">Horaire fixe</option><option value="flexible">Horaire flexible</option></select></label><label>Objectif quotidien (heures)<input style={champ} type="number" min="0.5" max="16" step="0.5" value={heures} onChange={e=>setHeures(Number(e.target.value))} required/></label><label>Date d’activation<input style={champ} type="date" value={date} required onChange={e=>setDate(e.target.value)}/></label><div><button type="submit" disabled={busy} style={btn}>Enregistrer</button> <button type="button" onClick={()=>setConfig(null)}>Annuler</button></div></form></section>}
   {modif&&<section className="card-2" style={{marginBottom:20}}><h2 style={{color:"var(--navy)"}}>Modifier le profil — {modif.nom}</h2><form onSubmit={enregistrerModif} style={{display:"grid",gap:12}}><label>Nom complet<input style={champ} value={nomModif} onChange={e=>setNomModif(e.target.value)} maxLength={120} required/></label><label>E-mail de connexion<input style={champ} value={modif.email} readOnly/></label><label>Rôle<select style={champ} value={roleModif} onChange={e=>setRoleModif(e.target.value)}><option value="collaborateur">Collaborateur</option><option value="manager">Manager</option></select></label><label>Manager direct<select style={champ} value={managerModif} onChange={e=>setManagerModif(e.target.value)}><option value="">Aucun manager</option>{membres.filter(m=>m.id!==modif.id&&["admin","manager"].includes(m.role)&&m.statut==="actif").map(m=><option key={m.id} value={m.id}>{m.nom}</option>)}</select></label><div><button style={btn} disabled={busy} type="submit">Enregistrer</button> <button type="button" onClick={()=>setModif(null)}>Annuler</button></div></form></section>}
   {objectifMembre&&<section className="card-2" style={{marginBottom:20}}><h2 style={{color:"var(--navy)"}}>Objectifs de travail — {objectifMembre.nom}</h2><form onSubmit={enregistrerObjectif} style={{display:"grid",gap:12}}><label>Objectif quotidien (heures)<input type="number" min="0.5" max="16" step="0.5" style={champ} required value={objHeures} onChange={e=>setObjHeures(Number(e.target.value))}/></label><div><strong>Jours travaillés</strong><div style={{display:"flex",gap:14,flexWrap:"wrap",marginTop:8}}>{["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"].map((j,i)=><label key={i}><input type="checkbox" checked={objJours.includes(i+1)} onChange={e=>setObjJours(old=>e.target.checked?[...old,i+1]:old.filter(x=>x!==i+1))}/> {j}</label>)}</div></div><label>Date d’application<input type="date" style={champ} value={objDate} required onChange={e=>setObjDate(e.target.value)}/></label><p style={{color:"var(--ink-2)",fontSize:13}}>Cette modification s’appliquera à partir de cette date. Les périodes antérieures resteront inchangées.</p><button style={btn} type="submit" disabled={busy||objJours.length===0}>Planifier le nouvel objectif</button><button type="button" onClick={()=>setObjectifMembre(null)}>Annuler</button></form><h3>Historique des objectifs</h3>{objectifs.filter(o=>o.utilisateur_id===objectifMembre.id).sort((a,b)=>b.date_effet.localeCompare(a.date_effet)).map(o=><p key={o.date_effet}>{o.date_effet} · {o.objectif_minutes/60} h · {o.jours.map(j=>["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"][j-1]).join(", ")}</p>)}</section>}
   {message&&<p role="status" style={{background:"var(--accent-2-bg)",padding:12,borderRadius:8}}>{message}</p>}
   <section className="card-2"><div style={{display:"flex",gap:12,justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"}}><h2 style={{color:"var(--navy)"}}>Membres de l’équipe</h2><div className="rev-member-filters" style={{display:"flex",gap:8}}><input aria-label="Recherche" placeholder="Rechercher..." style={{...champ,width:180}} value={recherche} onChange={e=>setRecherche(e.target.value)}/><select aria-label="Filtrer" style={{...champ,width:130}} value={filtre} onChange={e=>setFiltre(e.target.value)}><option value="tous">Tous</option>{Object.entries(labels).map(([s,label])=><option key={s} value={s}>{label}</option>)}</select></div></div>
   <div style={{overflowX:"auto"}}><table className="rev-mobile-records rev-member-records" style={{width:"100%",minWidth:620,borderCollapse:"collapse",textAlign:"left"}}><thead><tr>{["Nom et e-mail","Rôle","Manager","Statut","Actions"].map(h=><th key={h} style={{padding:12,borderBottom:"1px solid var(--border)"}}>{h}</th>)}</tr></thead><tbody>{visibles.map(m=><tr key={m.id} style={{borderBottom:"1px solid var(--border)"}}><td className="rev-record-identity" style={{padding:12}}><div style={{display:"flex",alignItems:"center",gap:10}}><TeamAvatar nom={m.nom} photo={m.photo_url} size={36}/><div className="rev-record-name"><strong>{m.nom}</strong><div style={{fontSize:12,color:"var(--ink-2)"}}>{m.email}</div></div></div></td><td data-label="Rôle">{roles[m.role]}</td><td data-label="Manager">{membres.find(x=>x.id===m.manager_id)?.nom??"—"}</td><td data-label="Statut"><span className={"badge "+(m.statut==="actif"?"badge-normal":m.statut==="invite"?"badge-accent":"badge-urgent")}>{labels[m.statut]}</span></td><td className="rev-record-actions" data-label="Actions">{m.role!=="admin"&&<details className="rev-record-menu"><summary>Gérer <span aria-hidden="true">⌄</span></summary><div className="rev-record-menu-actions">{m.statut!=="archive"&&m.statut!=="invite"&&<button style={{...btn,marginRight:8}} disabled={busy||demo} onClick={()=>ouvrirModif(m)}>Modifier</button>}{statutsActifs&&m.statut!=="invite"&&<><button style={{...btn,marginRight:8}} disabled={busy||demo} onClick={()=>statut(m,m.statut==="actif"?"suspendu":"actif")}>{m.statut==="actif"?"Suspendre":"Réactiver"}</button>{m.statut!=="archive"&&<button style={{...btn,background:"#667085",marginRight:8}} disabled={busy||demo} onClick={()=>statut(m,"archive")}>Archiver</button>}</>}{m.role==="collaborateur"&&m.statut==="actif"&&<button style={{...btn,marginRight:8}} disabled={busy||demo} onClick={()=>m.mode_pointage==="flexible"?ouvrirObjectif(m):ouvrirConfig(m)}>{m.mode_pointage==="flexible"?"Modifier les objectifs":"Configurer pointage"}</button>}{m.statut==="invite"&&<><button style={btn} disabled={busy||demo} onClick={()=>{setInvitationEmail(m);setMessage("");}}>Modifier l’adresse e-mail</button><button style={{...btn,marginRight:8}} disabled={busy||demo} onClick={()=>renvoyer(m.id)}>Renvoyer l’invitation</button></>}</div></details>}{demo?<span style={{color:"var(--navy)",fontWeight:600}}>Voir la fiche</span>:<a href={"/manager/equipe/"+m.id} style={{color:"var(--navy)",fontWeight:600}}>Voir la fiche</a>}</td></tr>)}</tbody></table>{visibles.length===0&&<p>Aucun résultat.</p>}</div></section>
 </main>
}
