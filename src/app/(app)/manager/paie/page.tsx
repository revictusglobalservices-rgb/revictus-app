import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {dateLocale} from "@/lib/pointageFlexible";
import ExportPerformance from "@/components/ExportPerformance";
export const dynamic="force-dynamic";
const money=(s:string)=>/^[0-9]{1,12}([.][0-9]{1,2})?$/.test(s);
const month=(s:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const f=(d:FormData,k:string)=>String(d.get(k)??"").trim();
const fmt=(n:number|null|undefined)=>n==null?"À renseigner":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(n))+" Ar";
const hrs=(m:number)=>Math.floor(m/60)+"h"+String(m%60).padStart(2,"0");
const btn={padding:"9px 13px",border:"1px solid var(--border)",borderRadius:7,color:"var(--navy)",fontWeight:600,textDecoration:"none",background:"white",cursor:"pointer"} as const;
const primary={...btn,background:"var(--navy)",color:"white",border:0};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit",width:"100%"} as const;
const td={padding:"10px 8px",borderBottom:"1px solid var(--border)",textAlign:"left" as const};
async function admin(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");const {data:p}=await s.from("utilisateurs").select("id,role,entreprise_id,statut,deleted_at").eq("id",user.id).single();if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");return {s,p}}
async function act(d:FormData){
 "use server";
 const {s,p}=await admin();if(process.env.VERCEL_ENV!=="production")redirect("/manager/paie?message=preview");
 const action=f(d,"action"),mois=month(f(d,"mois"))?f(d,"mois"):dateLocale().slice(0,7),uid=f(d,"utilisateur"),id=f(d,"id");let ok=false;
 if(action==="remuneration"){
  const mode=f(d,"mode"),montant=f(d,"montant"),effet=f(d,"effet");
  if(uuid(uid)&&month(effet)&&["mensuel","horaire"].includes(mode)&&money(montant)&&Number(montant)>0){
   const details={mode,montant};
   if(uuid(id)){const {data,error}=await s.from("paie_remunerations").update(details as never).eq("id",id).eq("entreprise_id",p.entreprise_id).eq("utilisateur_id",uid).eq("mois_effet",effet+"-01").select("id");ok=!error&&!!data?.length;}
   else{const {error}=await s.from("paie_remunerations").insert({...details,entreprise_id:p.entreprise_id,utilisateur_id:uid,auteur_id:p.id,mois_effet:effet+"-01"} as never);ok=!error;}
  }
 }else if(action==="preparation"&&mois<=dateLocale().slice(0,7)&&uuid(uid)){
  const minutes=Number(f(d,"minutes")),version=Number(f(d,"version")),statut=f(d,"statut"),notes=f(d,"notes");
  const keys=["primes","heures_sup","absence","indemnites"] as const,optional=["cotisations_salariales","irsa","autres_retenues","cotisations_patronales"] as const;
  const amounts=keys.map(k=>f(d,k)||"0"),deduct=optional.map(k=>f(d,k));
  if(f(d,"minutes")&&Number.isInteger(minutes)&&minutes>=0&&minutes<=60000&&amounts.every(money)&&deduct.every(v=>!v||money(v))&&notes.length<=3000&&["brouillon","a_controler"].includes(statut)){
   const details={minutes_valides:minutes,...Object.fromEntries(keys.map((k,i)=>[k,amounts[i]])),...Object.fromEntries(optional.map((k,i)=>[k,deduct[i]||null])),notes,statut};
   if(uuid(id)&&Number.isInteger(version)&&version>0){const {data,error}=await s.from("paie_preparations").update(details as never).eq("id",id).eq("entreprise_id",p.entreprise_id).eq("utilisateur_id",uid).eq("mois",mois+"-01").eq("version",version).select("id");ok=!error&&!!data?.length;}
   else if(!id){const {error}=await s.from("paie_preparations").insert({...details,entreprise_id:p.entreprise_id,auteur_id:p.id,utilisateur_id:uid,mois:mois+"-01"} as never);ok=!error;}
  }
 }
 revalidatePath("/manager/paie");redirect("/manager/paie?mois="+mois+"&vue="+(action==="remuneration"?"remunerations":"variables")+"&message="+(ok?"ok":"refus"));
}
export default async function Page({searchParams}:{searchParams:{mois?:string;vue?:string;membre?:string;rem?:string;message?:string}}){
 const {s,p}=await admin(),today=dateLocale(),mois=searchParams.mois&&month(searchParams.mois)?searchParams.mois:today.slice(0,7);
 const next=new Date(mois+"-01T12:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);const end=next.toISOString().slice(0,10),start=mois+"-01";
 const [a,b,c]=await Promise.all([
 s.from("utilisateurs").select("id,nom,statut,mode_pointage,deleted_at").eq("entreprise_id",p.entreprise_id).order("nom").limit(1000),
 s.from("paie_remunerations").select("*").eq("entreprise_id",p.entreprise_id).order("mois_effet",{ascending:false}).limit(1000),
 s.from("paie_preparations").select("*").eq("entreprise_id",p.entreprise_id).eq("mois",start).limit(1000)]);
 if([a,b,c].some(x=>x.error||x.data?.length===1000))return <main style={{padding:32}}><h1>Paie & rémunérations</h1><p>Les données sont indisponibles ou incomplètes.</p></main>;
 const users=a.data??[],rates=b.data??[],drafts=c.data??[],members=users.filter(u=>(u.statut==="actif"&&!u.deleted_at)||drafts.some(x=>x.utilisateur_id===u.id));
 const ids=members.map(u=>u.id);
 const bStart=new Date(start+"T00:00:00+03:00").toISOString(),bEnd=new Date(end+"T00:00:00+03:00").toISOString();
 const [pt,fl,cg]=ids.length?await Promise.all([
 s.from("pointages").select("utilisateur_id,date,statut,duree_secondes").in("utilisateur_id",ids).gte("date",start).lt("date",end).limit(1000),
 s.from("pointages_flexibles").select("*").in("utilisateur_id",ids).lt("debut",bEnd).or("fin.is.null,fin.gt."+bStart).limit(1000),
 s.from("conges_absences").select("utilisateur_id,nature,date_debut,date_fin").in("utilisateur_id",ids).eq("statut","validee").is("deleted_at",null).lt("date_debut",end).gte("date_fin",start).limit(1000)
 ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
 const attendanceOk=![pt,fl,cg].some(r=>r.error||r.data?.length===1000);
 const rows=members.map(u=>{
  const rate=rates.find(r=>r.utilisateur_id===u.id&&r.mois_effet<=start),draft=drafts.find(x=>x.utilisateur_id===u.id);
  const p=(pt.data??[]).filter(x=>x.utilisateur_id===u.id),flex=(fl.data??[]).filter(x=>x.utilisateur_id===u.id),conges=(cg.data??[]).filter(x=>x.utilisateur_id===u.id);
  const incomplete=p.filter(x=>x.statut!=="ferme"||x.duree_secondes===null).length+flex.filter(x=>!x.fin).length;
  const minutes=Math.floor((p.filter(x=>x.statut==="ferme").reduce((n,x)=>n+Math.max(0,x.duree_secondes??0),0)+flex.filter(x=>x.fin).reduce((n,x)=>n+Math.max(0,Math.min(Date.parse(x.fin!),Date.parse(bEnd))-Math.max(Date.parse(x.debut),Date.parse(bStart)))/1000,0))/60);
  return {u,rate,draft,minutes,incomplete,conges};
 });
 const selected=rows.find(x=>x.u.id===searchParams.membre),selectedRate=rates.find(r=>r.id===searchParams.rem);
 const totalGross=drafts.reduce((n,x)=>n+Number(x.brut),0),allNet=drafts.length>0&&drafts.every(x=>x.net_estime!==null),allCost=drafts.length>0&&drafts.every(x=>x.cout_estime!==null);
 const tabs=[["ensemble","Vue d’ensemble"],["remunerations","Rémunérations"],["variables","Variables de paie"],["bulletins","Bulletins"],["paiements","Paiements"],["parametres","Paramètres"]];
 const vue=tabs.some(x=>x[0]===searchParams.vue)?searchParams.vue!:"ensemble";
 const path=(v:string,extra:Record<string,string>={})=>"/manager/paie?"+new URLSearchParams({vue:v,mois,...extra}).toString();
 const mode=(m:string)=>m==="mensuel"?"Mensuel":"Horaire";
 const names=(id:string)=>users.find(u=>u.id===id)?.nom??"Collaborateur";
 const header=["Collaborateur","Mode","Minutes validées","Base","Primes","Heures sup.","Indemnités","Absences","Brut estimé","Cotisations salariales","IRSA","Autres retenues","Net estimé","Cotisations patronales","Coût estimé","Statut"];
 const exportRows=[header,...drafts.map(x=>[names(x.utilisateur_id),mode(x.mode),String(x.minutes_valides),String(x.base),String(x.primes),String(x.heures_sup),String(x.indemnites),String(x.absence),String(x.brut),String(x.cotisations_salariales??""),String(x.irsa??""),String(x.autres_retenues??""),String(x.net_estime??""),String(x.cotisations_patronales??""),String(x.cout_estime??""),x.statut])];
 return <main style={{padding:"28px 32px",maxWidth:1600,margin:"auto"}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><h1 style={{color:"var(--navy)",margin:0}}>Paie & rémunérations</h1><p style={{color:"var(--ink-2)"}}>Préparer et contrôler les rémunérations · MGA</p></div><div style={{display:"flex",gap:8}}><a href={path("variables")} style={primary}>Préparer la paie</a><ExportPerformance rows={exportRows} filename={"preparation-paie-"+mois+".csv"}/></div></div>
 <nav style={{display:"flex",gap:8,flexWrap:"wrap",margin:"18px 0"}}>{tabs.map(([v,l])=><a key={v} href={path(v)} style={v===vue?primary:btn}>{l}</a>)}</nav>
 <form method="get" style={{display:"flex",gap:8,marginBottom:20}}><input type="hidden" name="vue" value={vue}/><input name="mois" type="month" defaultValue={mois} style={btn}/><button style={btn}>Afficher</button></form>
 <p style={{padding:12,borderRadius:8,background:"#edf3fa",fontSize:13}}>Phase 1 — préparations confidentielles. Les retenues et cotisations sont saisies après contrôle, pas calculées automatiquement. Aucun bulletin officiel, paiement ni écriture comptable n’est généré.</p>
 {searchParams.message&&<p role="status" style={{padding:12,background:"#edf3fa",borderRadius:8}}>{searchParams.message==="ok"?"Enregistrement réussi.":searchParams.message==="preview"?"Écriture désactivée en test.":"Enregistrement refusé. Vérifiez les données, la période et la version."}</p>}
 {!attendanceOk&&<p role="alert" style={{padding:12,background:"#fff1d6",borderRadius:7}}>Les données de pointage sont incomplètes. Ne les utilisez pas comme base de paie sans contrôle.</p>}
 {vue==="ensemble"&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:16,margin:"20px 0"}}>{[["Masse salariale brute estimée",fmt(totalGross)],["Net estimé",allNet?fmt(drafts.reduce((n,x)=>n+Number(x.net_estime),0)):"Incomplet"],["Cotisations patronales",allCost?fmt(drafts.reduce((n,x)=>n+Number(x.cotisations_patronales),0)):"Incomplet"],["Préparations à contrôler",String(drafts.filter(x=>x.statut==="a_controler").length)]].map(([l,v])=><section className="card-2" key={l}><div style={{fontSize:13,color:"var(--ink-2)"}}>{l}</div><strong style={{fontSize:25,color:"var(--navy)"}}>{v}</strong></section>)}</div></>}
 {(vue==="ensemble"||vue==="variables"||vue==="bulletins")&&<section className="card-2" style={{marginBottom:20,overflowX:"auto"}}><h2>Paie du mois</h2><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Collaborateur","Rémunération","Pointage clôturé","Minutes validées","Brut estimé","Net estimé","Statut","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.u.id}><td style={td}>{r.u.nom}</td><td style={td}>{r.draft?mode(r.draft.mode)+" · "+fmt(r.draft.taux_base):r.rate?mode(r.rate.mode)+" · "+fmt(r.rate.montant):"À paramétrer"}</td><td style={td}>{attendanceOk?hrs(r.minutes)+(r.incomplete?" · à vérifier":""):"Indisponible"}</td><td style={td}>{r.draft?hrs(r.draft.minutes_valides):"—"}</td><td style={td}>{fmt(r.draft?.brut)}</td><td style={td}>{fmt(r.draft?.net_estime)}</td><td style={td}>{r.draft?.statut==="a_controler"?"À contrôler":r.draft?"Brouillon":"Non préparé"}</td><td style={td}>{r.rate||r.draft?<a href={path("variables",{membre:r.u.id})}>{r.draft?"Voir / modifier":"Préparer"}</a>:<a href={path("remunerations",{membre:r.u.id})}>Paramétrer</a>}</td></tr>)}</tbody></table><p style={{fontSize:12,color:"var(--ink-2)"}}>Le pointage clôturé est une indication, pas une base de paie validée. Les absences et heures supplémentaires ne sont jamais déduites ou majorées automatiquement.</p></section>}
 {vue==="remunerations"&&<section className="card-2"><h2>{selectedRate?"Modifier le paramètre non utilisé":"Nouvelle rémunération"}</h2><form action={act} style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}><input type="hidden" name="action" value="remuneration"/><input type="hidden" name="mois" value={mois}/><input type="hidden" name="id" value={selectedRate?.id??""}/><label>Collaborateur<select style={input} name="utilisateur" required defaultValue={selectedRate?.utilisateur_id??selected?.u.id??""}><option value="">Choisir</option>{members.filter(u=>u.statut==="actif").map(u=><option key={u.id} value={u.id}>{u.nom}</option>)}</select></label><label>Mois d’effet<input style={input} name="effet" type="month" required defaultValue={selectedRate?.mois_effet.slice(0,7)??mois}/></label><label>Mode<select name="mode" style={input} defaultValue={selectedRate?.mode??"mensuel"}><option value="mensuel">Montant mensuel brut</option><option value="horaire">Taux horaire brut</option></select></label><label>Montant MGA<input style={input} name="montant" type="number" min=".01" step=".01" required defaultValue={selectedRate?.montant}/></label><button style={primary}>Enregistrer</button></form><p style={{fontSize:13}}>La rémunération est historisée par mois d’effet. Une préparation conserve le taux utilisé lors de sa création.</p><h2>Historique des rémunérations</h2><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Collaborateur","Mois d’effet","Mode","Montant","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{rates.map(r=><tr key={r.id}><td style={td}>{names(r.utilisateur_id)}</td><td style={td}>{r.mois_effet.slice(0,7)}</td><td style={td}>{mode(r.mode)}</td><td style={td}>{fmt(r.montant)}</td><td style={td}><a href={path("remunerations",{rem:r.id})}>Modifier si non utilisé</a></td></tr>)}</tbody></table></section>}
 {vue==="variables"&&selected&&<section className="card-2" style={{marginTop:20}}><h2>Préparation · {selected.u.nom}</h2><p>Pointage clôturé : {attendanceOk?hrs(selected.minutes):"indisponible"} · {selected.incomplete} pointage(s) à vérifier · {selected.conges.length} période(s) de congé / absence validée(s).</p>{selected.conges.map((c,i)=><p key={i} style={{fontSize:13}}>{c.nature} · {c.date_debut} – {c.date_fin}</p>)}<form action={act}><input type="hidden" name="action" value="preparation"/><input type="hidden" name="mois" value={mois}/><input type="hidden" name="utilisateur" value={selected.u.id}/><input type="hidden" name="id" value={selected.draft?.id??""}/><input type="hidden" name="version" value={selected.draft?.version??0}/>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:16}}><label>Minutes de travail validées<input name="minutes" type="number" min="0" max="60000" step="1" style={input} required defaultValue={selected.draft?.minutes_valides??(attendanceOk?selected.minutes:undefined)}/><small>60 min = 1 heure</small></label>{([["primes","Primes"],["heures_sup","Montant heures supplémentaires"],["absence","Déduction absence validée"],["indemnites","Indemnités incluses au brut"],["cotisations_salariales","Cotisations salariales"],["irsa","IRSA"],["autres_retenues","Autres retenues"],["cotisations_patronales","Cotisations patronales"]] as const).map(([k,l])=><label key={k}>{l} (MGA)<input name={k} type="number" min="0" step=".01" style={input} defaultValue={selected.draft?.[k]??(["primes","heures_sup","absence","indemnites"].includes(k)?0:undefined)}/></label>)}</div>
 <p style={{fontSize:13,color:"var(--ink-2)"}}>Indiquer explicitement 0 seulement après contrôle d’une contribution ou retenue. Le net reste indéterminé si une donnée manque. Les indemnités nécessitent un contrôle de leur traitement fiscal.</p><label>Notes de contrôle<textarea name="notes" style={input} rows={4} maxLength={3000} defaultValue={selected.draft?.notes??""}/></label><div style={{display:"flex",gap:10,marginTop:15}}><button name="statut" value="brouillon" style={primary}>Enregistrer le brouillon</button><button name="statut" value="a_controler" style={btn}>Soumettre au contrôle</button></div></form></section>}
 {vue==="bulletins"&&<p>Les préparations sont exportables en CSV. Les bulletins définitifs seront activés après vérification des règles légales de paie et des mentions obligatoires.</p>}
 {vue==="paiements"&&<section className="card-2"><h2>Paiements</h2><p>À activer après validation des bulletins. Aucune préparation ne déclenche un paiement.</p></section>}
 {vue==="parametres"&&<section className="card-2"><h2>Paramètres de paie</h2><p>Devise : MGA. Les règles de l’IRSA, organismes sociaux, plafonds, exonérations et conventions applicables doivent être confirmées avec le comptable avant automatisation.</p></section>}
 </main>;
}
