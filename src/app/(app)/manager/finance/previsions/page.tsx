import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {dateLocale} from "@/lib/pointageFlexible";
import {addDays,addMonths,occurrences,forecast,rate} from "@/lib/financePrevisions";
import type {Flux} from "@/lib/financePrevisions";
import type {DeviseCommerciale} from "@/types/database";
import PrevisionChart from "@/components/PrevisionChart";
import ExportPerformance from "@/components/ExportPerformance";
export const dynamic="force-dynamic";
const currencies:DeviseCommerciale[]=["MGA","EUR","USD","CHF","CAD"];
const categories={contrat:"Contrat / recette",salaires:"Salaires / recrutement",charges:"Charges",investissement:"Investissement",autre:"Autre"};
const fmt=(n:number,devise="MGA")=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(n)+" "+(devise==="MGA"?"Ar":devise);
const btn={padding:"9px 13px",border:"1px solid var(--border)",borderRadius:7,color:"var(--navy)",fontWeight:600,textDecoration:"none",background:"white",cursor:"pointer"} as const;
const primary={...btn,background:"var(--navy)",color:"white",border:0};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit",width:"100%"} as const;
const td={padding:"10px 8px",borderBottom:"1px solid var(--border)",textAlign:"left" as const};
const f=(d:FormData,k:string)=>String(d.get(k)??"").trim();
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const money=(s:string)=>/^-?[0-9]{1,12}([.][0-9]{1,2})?$/.test(s);
const exchange=(s:string)=>/^[0-9]{1,7}([.][0-9]{1,8})?$/.test(s)&&Number(s)>0;
async function admin(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");const {data:p}=await s.from("utilisateurs").select("id,role,entreprise_id,statut,deleted_at").eq("id",user.id).single();if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");return {s,p}}
async function act(d:FormData){
 "use server";
 const {s,p}=await admin();if(process.env.VERCEL_ENV!=="production")redirect("/manager/finance/previsions?message=preview");
 const action=f(d,"action");let ok=false;
 if(action==="solde"){
  const solde=f(d,"solde"),date_solde=f(d,"date_solde"),rates=["eur","usd","chf","cad"].map(k=>f(d,k));
  if(money(solde)&&day(date_solde)&&date_solde===dateLocale()&&rates.every(v=>!v||exchange(v))&&f(d,"confirme")==="oui"){
   const {error}=await s.from("finance_prevision_parametres").upsert({entreprise_id:p.entreprise_id,solde_initial:solde,date_solde,taux_eur:rates[0]||null,taux_usd:rates[1]||null,taux_chf:rates[2]||null,taux_cad:rates[3]||null,updated_at:new Date().toISOString()} as never);ok=!error;
  }
 }else if(action==="flux"){
  const libelle=f(d,"libelle"),sens=f(d,"sens"),categorie=f(d,"categorie"),jour=f(d,"jour"),recurrence=f(d,"recurrence"),fin=f(d,"fin"),devise=f(d,"devise"),montant=f(d,"montant");
  if(libelle.length>0&&libelle.length<=200&&["entree","sortie"].includes(sens)&&Object.prototype.hasOwnProperty.call(categories,categorie)&&day(jour)&&jour>=dateLocale()&&["unique","mensuelle"].includes(recurrence)&&(recurrence==="unique"||day(fin)&&fin>=jour)&&currencies.includes(devise as DeviseCommerciale)&&money(montant)&&Number(montant)>0){
   const {error}=await s.from("finance_previsions").insert({entreprise_id:p.entreprise_id,auteur_id:p.id,libelle,sens,categorie,jour,recurrence,fin:recurrence==="mensuelle"?fin:null,devise,montant,variable:f(d,"variable")==="oui",simulation:f(d,"simulation")==="oui"} as never);ok=!error;
  }
 }else if(action==="archive"&&uuid(f(d,"id"))){
  const {data,error}=await s.from("finance_previsions").update({actif:false} as never).eq("id",f(d,"id")).eq("entreprise_id",p.entreprise_id).eq("actif",true).select("id");ok=!error&&!!data?.length;
 }
 revalidatePath("/manager/finance/previsions");redirect("/manager/finance/previsions?message="+(ok?"ok":"refus"));
}
export default async function Page({searchParams}:{searchParams:{horizon?:string;scenario?:string;entrees?:string;sorties?:string;sim?:string;message?:string;nouveau?:string}}){
 const {s,p}=await admin(),today=dateLocale();
 const horizon=["30","60","90","12"].includes(searchParams.horizon??"")?searchParams.horizon!:"12";
 const end=horizon==="12"?addMonths(today,12):addDays(today,Number(horizon));
 const scenario=searchParams.scenario==="prudent"||searchParams.scenario==="optimiste"?searchParams.scenario:"realiste";
 const defaults=scenario==="prudent"?[80,110]:scenario==="optimiste"?[115,95]:[100,100];
 const factor=(v:string|undefined,d:number)=>v&&/^\d{1,3}$/.test(v)&&Number(v)<=300?Number(v):d;
 const fIn=factor(searchParams.entrees,defaults[0]),fOut=factor(searchParams.sorties,defaults[1]),sim=searchParams.sim==="oui";
 const [a,b,c,d]=await Promise.all([
 s.from("finance_prevision_parametres").select("*").eq("entreprise_id",p.entreprise_id).maybeSingle(),
 s.from("finance_previsions").select("*").eq("entreprise_id",p.entreprise_id).eq("actif",true).order("jour").limit(1000),
 s.from("commercial_documents").select("id,type,numero,jour,echeance,source_id,devise,total_ttc").eq("entreprise_id",p.entreprise_id).eq("statut","emis").in("type",["facture","avoir"]).limit(1000),
 s.from("commercial_reglements").select("facture_id,montant").eq("entreprise_id",p.entreprise_id).limit(1000)]);
 if([a,b,c,d].some(x=>x.error)||[b,c,d].some(x=>x.data?.length===1000))return <main style={{padding:32}}><h1>Trésorerie prévisionnelle</h1><p role="alert">Les données sont indisponibles ou incomplètes. Aucun solde n’est calculé.</p></main>;
 const cfg=a.data,plans=b.data??[],docs=c.data??[],payments=d.data??[];
 const invoices=docs.filter(x=>x.type==="facture").map(x=>({doc:x,solde:Math.max(0,Math.round((Number(x.total_ttc)-payments.filter(y=>y.facture_id===x.id).reduce((r,y)=>r+Number(y.montant),0)-docs.filter(y=>y.type==="avoir"&&y.source_id===x.id).reduce((r,y)=>r+Number(y.total_ttc),0))*100)/100)})).filter(x=>x.solde>0);
 const commercial:Flux[]=invoices.map<Flux>(x=>({jour:!x.doc.echeance||x.doc.echeance<today?today:x.doc.echeance,libelle:x.doc.numero??"Facture",sens:"entree",devise:x.doc.devise,montant:x.solde,variable:false,origine:x.doc.echeance&&x.doc.echeance<today?"Facture échue":"Facture émise"})).filter(x=>x.jour<end);
 const flux=[...commercial,...plans.filter(x=>!x.simulation||sim).flatMap(x=>occurrences(x,today,end))].sort((a,b)=>a.jour.localeCompare(b.jour));
 const result=cfg&&cfg.date_solde===today?forecast(flux,cfg,today,end,horizon==="12",{entree:fIn/100,sortie:fOut/100}):null;
 const valid=result&&result.missing===0,periods=result&&result.missing===0?result.periods:[],last=periods[periods.length-1];
 const url=(extra:Record<string,string>)=>"/manager/finance/previsions?"+new URLSearchParams({horizon,scenario,sim:sim?"oui":"non",...extra}).toString();
 const totalIn=periods.reduce((r,x)=>r+x.entrees,0),totalOut=periods.reduce((r,x)=>r+x.sorties,0);
 return <main style={{padding:"28px 32px",maxWidth:1600,margin:"auto"}}>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><a href="/manager/finance">← Finance & comptabilité</a><h1 style={{color:"var(--navy)",margin:"10px 0 4px"}}>Trésorerie prévisionnelle</h1><p style={{color:"var(--ink-2)"}}>Anticiper les encaissements, décaissements et investissements · MGA</p></div><a style={primary} href={url({nouveau:"1"})}>+ Prévision / simulation</a></div>
 {searchParams.message&&<p role="status" style={{padding:12,background:"#edf3fa",borderRadius:8}}>{searchParams.message==="ok"?"Enregistrement réussi.":searchParams.message==="preview"?"Écriture désactivée en test.":"Enregistrement refusé. Vérifiez les informations."}</p>}
 <section className="card-2" style={{margin:"16px 0"}}><details open={!cfg||cfg.date_solde!==today}><summary style={{cursor:"pointer",fontWeight:600,color:"var(--navy)"}}>Solde de départ et taux de change {cfg?"· "+fmt(Number(cfg.solde_initial))+" au "+cfg.date_solde:"· à renseigner"}</summary><form action={act} style={{marginTop:16}}><input type="hidden" name="action" value="solde"/><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}><label>Solde réel total MGA<input style={input} name="solde" type="number" step="0.01" required defaultValue={cfg?.solde_initial}/></label><label>Date du solde<input style={input} name="date_solde" type="date" required readOnly value={today}/></label>{(["eur","usd","chf","cad"] as const).map(k=><label key={k}>1 {k.toUpperCase()} = Ar<input style={input} type="number" name={k} step="0.00000001" min="0.00000001" defaultValue={cfg?.[("taux_"+k) as "taux_eur"|"taux_usd"|"taux_chf"|"taux_cad"]??undefined}/></label>)}</div><p style={{fontSize:13,color:"var(--ink-2)"}}>Utilisez le total réellement disponible en banque et caisse, converti en MGA. Les taux sont des hypothèses de prévision ; aucun solde comptable n’est modifié.</p><label><input type="checkbox" name="confirme" value="oui" required/> Je confirme le solde disponible aujourd’hui.</label> <button style={primary}>Enregistrer</button></form></details></section>
 <section className="card-2" style={{marginBottom:20}}><div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:12,alignItems:"center"}}><div style={{display:"flex",gap:6}}>{[["prudent","Prudent"],["realiste","Réaliste"],["optimiste","Optimiste"]].map(([v,l])=><a key={v} href={url({scenario:v})} style={scenario===v?primary:btn}>{l}</a>)}</div><div style={{display:"flex",gap:6}}>{[["30","30 j"],["60","60 j"],["90","90 j"],["12","12 mois"]].map(([v,l])=><a key={v} href={url({horizon:v})} style={horizon===v?primary:btn}>{l}</a>)}</div></div>
 <form method="get" style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",marginTop:16}}><input type="hidden" name="horizon" value={horizon}/><input type="hidden" name="scenario" value={scenario}/><label>Recettes variables <input name="entrees" type="number" min="0" max="300" defaultValue={fIn} style={{...input,width:75}}/> %</label><label>Dépenses variables <input name="sorties" type="number" min="0" max="300" defaultValue={fOut} style={{...input,width:75}}/> %</label><label><input type="checkbox" name="sim" value="oui" defaultChecked={sim}/> Inclure simulations</label><button style={btn}>Appliquer</button></form>
 <p style={{fontSize:12,color:"var(--ink-2)"}}>Les ajustements concernent uniquement les flux marqués variables. Les factures émises et les engagements fixes ne sont pas modifiés.</p></section>
 {!valid?<p role="alert" style={{padding:16,background:"#fff1d6",borderRadius:8}}>{!cfg||cfg.date_solde!==today?"Renseignez et confirmez le solde réel d’aujourd’hui pour afficher une prévision.":result?.missing+" flux sans taux de change utilisable : complète les taux avant de calculer le solde."}</p>:<>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:16,marginBottom:20}}>{[["Solde de départ",Number(cfg!.solde_initial)],["À encaisser",totalIn],["À décaisser",totalOut],["Solde prévisionnel",last?.solde??Number(cfg!.solde_initial)]].map(([l,v])=><section className="card-2" key={l}><div style={{color:"var(--ink-2)",fontSize:13}}>{l}</div><strong style={{fontSize:26,color:Number(v)<0?"#a12828":"var(--navy)"}}>{fmt(Number(v))}</strong></section>)}</div>
 {result!.firstDeficit&&<p role="alert" style={{padding:14,background:"#fce7e7",borderRadius:8,color:"#8b2424"}}>⚠ Déficit prévisionnel dès le {result!.firstDeficit} · point bas {fmt(result!.min)}.</p>}
 <section className="card-2" style={{marginBottom:20}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><h2>Évolution prévue</h2><ExportPerformance filename={"tresorerie-"+today+".csv"} rows={[["Début","Fin","Encaissements MGA","Décaissements MGA","Solde MGA"],...periods.map(x=>[x.debut,x.fin,String(x.entrees),String(x.sorties),String(x.solde)])]}/></div><PrevisionChart periods={periods} initial={Number(cfg!.solde_initial)}/><p style={{fontSize:12,color:"var(--ink-2)"}}>Les factures échues sont supposées encaissées à partir d’aujourd’hui : les dates restent des estimations, pas des garanties.</p></section></>}
 {searchParams.nouveau==="1"&&<section className="card-2" style={{marginBottom:20}}><h2>Ajouter une prévision ou une simulation</h2><form action={act}><input type="hidden" name="action" value="flux"/><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(175px,1fr))",gap:12}}><label>Libellé<input name="libelle" style={input} required maxLength={200}/></label><label>Sens<select name="sens" style={input}><option value="entree">Encaissement</option><option value="sortie">Décaissement</option></select></label><label>Catégorie<select name="categorie" style={input}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Date de départ<input name="jour" type="date" required min={today} defaultValue={today} style={input}/></label><label>Fréquence<select name="recurrence" style={input}><option value="unique">Ponctuelle</option><option value="mensuelle">Mensuelle</option></select></label><label>Fin (mensuelle)<input name="fin" type="date" style={input}/></label><label>Devise<select name="devise" style={input}>{currencies.map(x=><option key={x}>{x}</option>)}</select></label><label>Montant<input name="montant" type="number" min="0.01" step="0.01" required style={input}/></label></div><p><label><input type="checkbox" name="variable" value="oui"/> Montant variable selon le scénario</label> · <label><input type="checkbox" name="simulation" value="oui"/> Simulation seulement (nouveau contrat, recrutement, investissement)</label></p><p style={{fontSize:12,color:"var(--ink-2)"}}>Ne ressaisissez pas une facture déjà émise : elle est intégrée automatiquement.</p><button style={primary}>Enregistrer</button> <a href={url({})} style={btn}>Annuler</a></form></section>}
 <section className="card-2"><h2>Prévisions enregistrées</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Libellé","Catégorie","Sens","Date / fréquence","Montant","Type","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{plans.map(x=><tr key={x.id}><td style={td}>{x.libelle}</td><td style={td}>{categories[x.categorie]}</td><td style={td}>{x.sens==="entree"?"Entrée":"Sortie"}</td><td style={td}>{x.jour}{x.recurrence==="mensuelle"?" · mensuelle jusqu’au "+x.fin:""}</td><td style={td}>{fmt(Number(x.montant),x.devise)}</td><td style={td}>{x.simulation?"Simulation":x.variable?"Variable":"Fixe"}</td><td style={td}><form action={act}><input type="hidden" name="action" value="archive"/><input type="hidden" name="id" value={x.id}/><button style={btn}>Retirer</button></form></td></tr>)}</tbody></table>{!plans.length&&<p>Aucune prévision manuelle.</p>}</div></section>
 <section className="card-2" style={{marginTop:20}}><h2>Échéances clients et flux du scénario</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Date prévue","Libellé","Origine","Sens","Montant natif","Équivalent MGA (scénario)"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{flux.map((x,i)=><tr key={i}><td style={td}>{x.jour}</td><td style={td}>{x.libelle}</td><td style={td}>{x.origine}</td><td style={td}>{x.sens==="entree"?"Entrée":"Sortie"}</td><td style={td}>{fmt(x.montant,x.devise)}</td><td style={td}>{cfg&&rate(cfg,x.devise)>0?fmt(x.montant*rate(cfg,x.devise)*(x.variable?(x.sens==="entree"?fIn:fOut)/100:1)):"Taux manquant"}</td></tr>)}</tbody></table>{!flux.length&&<p>Aucun flux prévu sur cet horizon.</p>}</div></section>
 </main>;
}
