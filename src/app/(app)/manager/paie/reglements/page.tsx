import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {dateLocale} from "@/lib/pointageFlexible";
import ExportPerformance from "@/components/ExportPerformance";
export const dynamic="force-dynamic";
const f=(d:FormData,k:string)=>String(d.get(k)??"").trim();
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const month=(s:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const n=(s:string,scale:number)=>new RegExp("^[0-9]{1,12}([.][0-9]{1,"+scale+"})?$").test(s)&&Number(s)>0;
const code=(s:string)=>/^[1-7][0-9]{1,11}$/.test(s);
const fmt=(n:number,cur:string)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(n)+" "+(cur==="MGA"?"Ar":cur);
const btn={padding:"9px 13px",border:"1px solid var(--border)",borderRadius:7,color:"var(--navy)",fontWeight:600,textDecoration:"none",background:"var(--surface)",cursor:"pointer"} as const;
const primary={...btn,background:"var(--navy)",color:"white",border:0};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit",width:"100%"} as const;
const td={padding:"10px 8px",borderBottom:"1px solid var(--border)",textAlign:"left" as const};
async function admin(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");const {data:p}=await s.from("utilisateurs").select("id,role,entreprise_id,statut,deleted_at").eq("id",user.id).single();if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");return {s,p}}
async function act(d:FormData){
 "use server";
 const {s,p}=await admin();if(process.env.VERCEL_ENV!=="production")redirect("/manager/paie/reglements?message=preview");
 const action=f(d,"action"),mois=month(f(d,"mois"))?f(d,"mois"):dateLocale().slice(0,7),base={entreprise_id:p.entreprise_id,auteur_id:p.id};let ok=false;
 if(f(d,"confirme")==="oui"){
 if(action==="payer"){
  const id=f(d,"id"),type=f(d,"type"),jour=f(d,"jour"),montant=f(d,"montant"),mode=f(d,"mode"),reference=f(d,"reference");
  if(uuid(id)&&["salaire","prestation"].includes(type)&&day(jour)&&jour<=dateLocale()&&n(montant,2)&&["virement","especes","carte","autre"].includes(mode)&&reference.length>0&&reference.length<=250){
   const {error}=await s.from("paie_reglements").insert({...base,preparation_id:type==="salaire"?id:null,prestation_id:type==="prestation"?id:null,jour,montant,mode,reference} as never);ok=!error;
  }
 }else if(action==="compta"){
  const id=f(d,"id"),type=f(d,"type"),taux=f(d,"taux"),bank=f(d,"bank"),debit=f(d,"debit"),cid=f(d,"client");
  if(uuid(id)&&["prestation","prestation_reglement"].includes(type)&&n(taux,8)&&(!bank||code(bank))&&(!debit||code(debit))&&(!cid||uuid(cid))){
   const {error}=await s.from("finance_ecritures").insert({...base,jour:dateLocale(),journal:"OD",libelle:"Source prestataire",devise:"MGA",montant_devise:1,taux,source_type:type,source_id:id,compte_tresorerie:bank||null,compte_debit:debit||null,client_id:cid||null} as never);ok=!error;
  }
 }}
 revalidatePath("/manager/paie");revalidatePath("/manager/finance");revalidatePath("/manager/paie/reglements");redirect("/manager/paie/reglements?mois="+mois+"&vue="+(action==="compta"?"compta":"paiements")+"&message="+(ok?"ok":"refus"));
}
export default async function Page({searchParams}:{searchParams:{mois?:string;vue?:string;type?:string;id?:string;message?:string}}){
 const {s,p}=await admin(),today=dateLocale(),mois=searchParams.mois&&month(searchParams.mois)?searchParams.mois:today.slice(0,7),vue=searchParams.vue==="compta"?"compta":"paiements";
 const [a,b,c,d,e,g]=await Promise.all([
 s.from("utilisateurs").select("id,nom").eq("entreprise_id",p.entreprise_id).limit(1000),
 s.from("paie_preparations").select("id,utilisateur_id,mois,net_estime,cout_estime,statut,echeance_paie").eq("entreprise_id",p.entreprise_id).eq("mois",mois+"-01").limit(1000),
 s.from("paie_prestations").select("*").eq("entreprise_id",p.entreprise_id).eq("mois",mois+"-01").limit(1000),
 s.from("paie_reglements").select("*").eq("entreprise_id",p.entreprise_id).order("jour",{ascending:false}).limit(1000),
 s.from("finance_comptes").select("*").eq("entreprise_id",p.entreprise_id).order("code").limit(1000),
 s.from("finance_ecritures").select("source_type,source_id").eq("entreprise_id",p.entreprise_id).in("source_type",["prestation","prestation_reglement"]).limit(1000)
 ]);
 const clientsResult=await s.from("commercial_clients").select("id,nom").eq("entreprise_id",p.entreprise_id).limit(1000);
 if([a,b,c,d,e,g,clientsResult].some(x=>x.error||x.data?.length===1000))return <main style={{padding:32}}><h1>Règlements</h1><p>Données indisponibles ou incomplètes.</p></main>;
 const users=a.data??[],sal=b.data??[],pre=c.data??[],payments=d.data??[],accounts=e.data??[],posted=g.data??[],clients=clientsResult.data??[];
 const nom=(id:string)=>users.find(x=>x.id===id)?.nom??"Collaborateur";
 const obligations=[...sal.filter(x=>x.statut==="a_controler"&&x.net_estime!==null&&x.cout_estime!==null).map(x=>({id:x.id,type:"salaire",nom:nom(x.utilisateur_id),label:"Préparation "+mois,devise:"MGA",total:Number(x.net_estime),due:x.echeance_paie})),...pre.map(x=>({id:x.id,type:"prestation",nom:nom(x.utilisateur_id),label:x.reference,devise:x.devise,total:Number(x.montant),due:x.echeance}))].map(x=>{const paye=payments.filter(y=>x.type==="salaire"?y.preparation_id===x.id:y.prestation_id===x.id).reduce((n,y)=>n+Number(y.montant),0);return {...x,paye,solde:Math.max(0,Math.round((x.total-paye)*100)/100)}});
 const selected=obligations.find(x=>x.id===searchParams.id&&x.type===searchParams.type&&x.solde>0);
 const periodPay=payments.filter(x=>obligations.some(o=>o.id===(x.preparation_id??x.prestation_id)));
 const path=(v:string,extra:Record<string,string>={})=>"/manager/paie/reglements?"+new URLSearchParams({mois,vue:v,...extra}).toString();
 const rows=[["Date","Collaborateur","Type","Référence","Montant","Devise","Mode"],...periodPay.map(x=>[x.jour,obligations.find(o=>o.id===(x.preparation_id??x.prestation_id))?.nom??"",x.preparation_id?"Salaire":"Prestation",x.reference,String(x.montant),x.devise,x.mode])];
 return <main style={{padding:"28px 32px",maxWidth:1600,margin:"auto"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"}}><div><a href="/manager/paie">← Paie & rémunérations</a><h1 style={{color:"var(--navy)",margin:"10px 0 4px"}}>Règlements salariés & prestataires</h1><p>Suivi des paiements réellement effectués. Aucun virement n’est initié.</p></div><ExportPerformance filename={"reglements-"+mois+".csv"} rows={rows}/></div>
 <nav style={{display:"flex",gap:8,margin:"18px 0"}}><a style={vue==="paiements"?primary:btn} href={path("paiements")}>Paiements</a><a style={vue==="compta"?primary:btn} href={path("compta")}>Comptabilité prestataires</a></nav><form method="get" style={{display:"flex",gap:8,marginBottom:20}}><input type="hidden" name="vue" value={vue}/><input type="month" name="mois" defaultValue={mois} style={btn}/><button style={btn}>Afficher</button></form>
 {searchParams.message&&<p role="status" style={{padding:12,background:"var(--tone-edf3fa)",borderRadius:8}}>{searchParams.message==="ok"?"Enregistrement réussi.":searchParams.message==="preview"?"Écriture désactivée en test.":"Enregistrement refusé : vérifiez le solde, la date et les éléments comptables."}</p>}
 {vue==="paiements"?<>
 <p style={{fontSize:13,color:"var(--ink-2)"}}>Les salaires apparaissent seulement si la préparation est complète et soumise au contrôle. Un paiement enregistré verrouille la préparation. Le bulletin officiel et la comptabilisation des salaires restent à valider avec le comptable.</p>
 <section className="card-2" style={{marginBottom:20}}><h2>Montants à régler</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Collaborateur","Type","Référence","Échéance","Montant","Payé","Solde","Statut","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{obligations.map(o=><tr key={o.id}><td style={td}>{o.nom}</td><td style={td}>{o.type}</td><td style={td}>{o.label}</td><td style={td}>{o.due??"—"}</td><td style={td}>{fmt(o.total,o.devise)}</td><td style={td}>{fmt(o.paye,o.devise)}</td><td style={td}>{fmt(o.solde,o.devise)}</td><td style={td}>{o.solde===0?"Soldé":o.due&&o.due<today?"Échu":o.paye>0?"Partiel":"À régler"}</td><td style={td}>{o.solde>0&&<a href={path("paiements",{id:o.id,type:o.type})}>Enregistrer paiement</a>}</td></tr>)}</tbody></table>{!obligations.length&&<p>Aucune obligation de paiement enregistrée pour cette période.</p>}</div></section>
 {selected&&<section className="card-2" style={{marginBottom:20}}><h2>{selected.nom} · {selected.label}</h2><p>Solde : {fmt(selected.solde,selected.devise)}</p><form action={act}><input type="hidden" name="action" value="payer"/><input type="hidden" name="mois" value={mois}/><input type="hidden" name="id" value={selected.id}/><input type="hidden" name="type" value={selected.type}/><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}><label>Date<input type="date" name="jour" max={today} defaultValue={today} required style={input}/></label><label>Montant ({selected.devise})<input type="number" name="montant" min=".01" max={selected.solde} step=".01" defaultValue={selected.solde} required style={input}/></label><label>Mode<select name="mode" style={input}><option value="virement">Virement</option><option value="especes">Espèces</option><option value="carte">Carte</option><option value="autre">Autre</option></select></label><label>Référence / justificatif<input name="reference" maxLength={250} required style={input}/></label></div><p><label><input type="checkbox" name="confirme" value="oui" required/> Je confirme que le paiement a réellement été effectué. Il ne pourra pas être modifié dans ce registre.</label></p><button style={primary}>Enregistrer</button></form></section>}
 <section className="card-2"><h2>Historique des règlements</h2><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{rows[0].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{rows.slice(1).map((r,i)=><tr key={i}>{r.map((x,j)=><td key={j} style={td}>{x}</td>)}</tr>)}</tbody></table></section></>:<section className="card-2"><h2>Propositions comptables</h2><p>Validez la facture du prestataire avant ses règlements. Vérifiez les frais, le taux et la TVA éventuelle avec le comptable avant inscription au journal. Les salaires ne sont pas comptabilisés automatiquement à ce stade.</p>
 {[...pre.filter(x=>!posted.some(y=>y.source_type==="prestation"&&y.source_id===x.id)).map(x=>({id:x.id,type:"prestation",ref:x.reference,devise:x.devise,montant:x.montant,mode:""})),...periodPay.filter(x=>x.prestation_id&&!posted.some(y=>y.source_type==="prestation_reglement"&&y.source_id===x.id)).map(x=>({id:x.id,type:"prestation_reglement",ref:x.reference,devise:x.devise,montant:x.montant,mode:x.mode}))].map(x=><form action={act} key={x.id} style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end",borderBottom:"1px solid var(--border)",padding:"16px 0"}}><input type="hidden" name="action" value="compta"/><input type="hidden" name="mois" value={mois}/><input type="hidden" name="id" value={x.id}/><input type="hidden" name="type" value={x.type}/><div style={{flex:1,minWidth:160}}><strong>{x.type==="prestation"?"Facture fournisseur":"Règlement"}</strong><div>{x.ref} · {fmt(Number(x.montant),x.devise)}</div></div><label>Taux MGA<input name="taux" type="number" min=".00000001" step=".00000001" required readOnly={x.devise==="MGA"} defaultValue={x.devise==="MGA"?1:undefined} style={input}/></label>{x.type==="prestation"?<><label>Compte de charge<select name="debit" required defaultValue="604" style={input}>{accounts.filter(a=>a.code.startsWith("6")&&!a.code.startsWith("64")&&a.code!=="666").map(a=><option key={a.code} value={a.code}>{a.code} · {a.libelle}</option>)}</select></label><label>Client (facultatif)<select name="client" style={input}><option value="">Commun / interne</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></label></>:<label>Banque / caisse<select name="bank" required style={input}><option value="">Choisir</option>{accounts.filter(a=>a.devise===x.devise&&(x.mode==="especes"?a.code.startsWith("53"):a.code.startsWith("512"))).map(a=><option key={a.code} value={a.code}>{a.libelle}</option>)}</select></label>}<label><input type="checkbox" name="confirme" value="oui" required/> Écriture vérifiée</label><button style={primary}>Valider</button></form>)}<p><a href="/manager/finance?vue=journal">Voir le journal comptable →</a></p></section>}
 </main>;
}
