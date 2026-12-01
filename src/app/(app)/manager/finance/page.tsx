import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {dateLocale} from "@/lib/pointageFlexible";
import ExportPerformance from "@/components/ExportPerformance";
import type {DeviseCommerciale} from "@/types/database";
export const dynamic="force-dynamic";
const currencies:DeviseCommerciale[]=["MGA","EUR","USD","CHF","CAD"];
const journals=["VE","AC","BQ","CA","OD"];
const f=(data:FormData,k:string)=>String(data.get(k)??"").trim();
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const number=(s:string,scale:number)=>new RegExp("^[0-9]{1,10}([.][0-9]{1,"+scale+"})?$").test(s)&&Number(s)>0;
const code=(s:string)=>/^[1-7][0-9]{1,11}$/.test(s);
const fmt=(n:number,cur="MGA")=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2,minimumFractionDigits:2}).format(n)+" "+(cur==="MGA"?"Ar":cur);
const btn={padding:"9px 13px",border:"1px solid var(--border)",borderRadius:7,color:"var(--navy)",fontWeight:600,textDecoration:"none",background:"var(--surface)",cursor:"pointer"} as const;
const primary={...btn,background:"var(--navy)",color:"white",border:0};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit",width:"100%"} as const;
const td={padding:"10px 8px",borderBottom:"1px solid var(--border)",textAlign:"left" as const};
async function admin(){
 const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const {data:p}=await s.from("utilisateurs").select("id,role,entreprise_id,statut,deleted_at").eq("id",user.id).single();
 if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");return {s,p};
}
async function mutate(data:FormData){
 "use server";
 const {s,p}=await admin();if(process.env.VERCEL_ENV!=="production")redirect("/manager/finance?message=preview");
 const action=f(data,"action");let ok=false;
 if(action==="compte"){
  const c=f(data,"code"),libelle=f(data,"libelle"),devise=f(data,"devise");
  if(code(c)&&libelle.length>0&&libelle.length<=150&&(!devise||currencies.includes(devise as DeviseCommerciale))){
   const {error}=await s.from("finance_comptes").insert({entreprise_id:p.entreprise_id,code:c,libelle,devise:devise||null} as never);ok=!error;
  }
 }else if(f(data,"confirme")==="oui"){
  const base={entreprise_id:p.entreprise_id,auteur_id:p.id};
  if(action==="manuel"){
   const jour=f(data,"jour"),journal=f(data,"journal"),libelle=f(data,"libelle"),devise=f(data,"devise"),montant=f(data,"montant"),taux=f(data,"taux"),debit=f(data,"debit"),credit=f(data,"credit"),cid=f(data,"client");
   if(day(jour)&&jour<=dateLocale()&&journals.includes(journal)&&libelle.length>0&&libelle.length<=300&&currencies.includes(devise as DeviseCommerciale)&&number(montant,2)&&number(taux,8)&&code(debit)&&code(credit)&&(!cid||uuid(cid))){
    const {error}=await s.from("finance_ecritures").insert({...base,jour,journal,libelle,devise,montant_devise:montant,taux,compte_debit:debit,compte_credit:credit,source_type:"manuel",client_id:cid||null} as never);ok=!error;
   }
  }else if(action==="source"){
   const id=f(data,"id"),type=f(data,"type"),taux=f(data,"taux"),bank=f(data,"bank");
   if(uuid(id)&&["facture","avoir","reglement"].includes(type)&&number(taux,8)&&(!bank||code(bank))){
    // The database reconstructs amounts, dates, client and accounts from the original immutable commercial source.
    const {error}=await s.from("finance_ecritures").insert({...base,jour:dateLocale(),journal:"OD",libelle:"Source commerciale",devise:"MGA",montant_devise:1,taux,source_type:type,source_id:id,compte_tresorerie:bank||null} as never);ok=!error;
   }
  }
 }
 revalidatePath("/manager/finance");redirect("/manager/finance?vue="+(action==="compte"?"comptes":action==="source"?"propositions":"journal")+"&message="+(ok?"ok":"refus"));
}
export default async function Page({searchParams}:{searchParams:{vue?:string;mois?:string;compte?:string;nouveau?:string;message?:string}}){
 const {s,p}=await admin(),today=dateLocale(),mois=/^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.mois??"")?searchParams.mois!:today.slice(0,7);
 const next=new Date(mois+"-01T12:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);const end=next.toISOString().slice(0,10);
 const [a,b,c,d,e]=await Promise.all([
 s.from("finance_comptes").select("*").eq("entreprise_id",p.entreprise_id).order("code").limit(1000),
 s.from("finance_ecritures").select("*").eq("entreprise_id",p.entreprise_id).order("jour",{ascending:false}).order("created_at",{ascending:false}).limit(1000),
 s.from("commercial_documents").select("id,type,numero,jour,client_id,source_id,devise,total_ttc,statut").eq("entreprise_id",p.entreprise_id).eq("statut","emis").in("type",["facture","avoir"]).limit(1000),
 s.from("commercial_reglements").select("*").eq("entreprise_id",p.entreprise_id).limit(1000),
 s.from("commercial_clients").select("id,nom").eq("entreprise_id",p.entreprise_id).limit(1000)
 ]);
 if([a,b,c,d,e].some(x=>x.error||x.data?.length===1000))return <main style={{padding:32}}><h1>Finance & comptabilité</h1><p role="alert">Données indisponibles ou incomplètes. Aucun total n’est affiché.</p></main>;
 const accounts=a.data??[],entries=b.data??[],docs=c.data??[],payments=d.data??[],clients=e.data??[];
 const tabs=[["ensemble","Vue d’ensemble"],["journal","Journaux"],["propositions","À valider"],["comptes","Plan comptable"],["balance","Balance"],["grandlivre","Grand livre"],["banques","Banques & caisse"],["charges","Charges"],["previsions","Trésorerie prévisionnelle"],["rentabilite","Rentabilité"]];
 const vue=tabs.some(t=>t[0]===searchParams.vue)?searchParams.vue!:"ensemble";
 const path=(v:string,extra:Record<string,string>={})=>"/manager/finance?"+new URLSearchParams({vue:v,mois,...extra}).toString();
 const period=entries.filter(x=>x.jour.startsWith(mois)),cum=entries.filter(x=>x.jour<end);
 const label=(c:string)=>accounts.find(x=>x.code===c)?.libelle??c;
 const nom=(id:string|null)=>clients.find(c=>c.id===id)?.nom??"Interne";
 const sum=(list:typeof entries,code:string)=>list.flatMap(x=>x.lignes).filter(l=>l.compte.startsWith(code)).reduce((r,l)=>r+Number(l.debit)-Number(l.credit),0);
 const sums=(list:typeof entries,code:string)=>list.flatMap(x=>x.lignes).filter(l=>l.compte===code).reduce((r,l)=>({debit:r.debit+Number(l.debit),credit:r.credit+Number(l.credit)}),{debit:0,credit:0});
 const pendingDocs=docs.filter(x=>!entries.some(y=>y.source_type===x.type&&y.source_id===x.id));
 const pendingPays=payments.filter(x=>!entries.some(y=>y.source_type==="reglement"&&y.source_id===x.id));
 const banks=accounts.filter(x=>x.devise!==null),accountFilter=accounts.some(x=>x.code===searchParams.compte)?searchParams.compte!:"tous";
 const display=vue==="charges"?period.filter(x=>x.lignes.some(l=>l.compte.startsWith("6"))):vue==="grandlivre"?period.filter(x=>accountFilter==="tous"||x.lignes.some(l=>l.compte===accountFilter)):period;
 const exportRows=[["Date","Journal","Libellé","Compte","Débit MGA","Crédit MGA","Devise origine","Montant origine","Taux MGA","Source"],...display.flatMap(x=>x.lignes.filter(l=>vue!=="grandlivre"||accountFilter==="tous"||l.compte===accountFilter).map(l=>[x.jour,x.journal,x.libelle,l.compte,String(l.debit),String(l.credit),x.devise,String(x.montant_devise),String(x.taux),x.source_type]))];
 const rowsTable=(list:typeof entries)=> <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Date","Journal","Libellé","Compte","Débit MGA","Crédit MGA"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{list.flatMap(x=>x.lignes.filter(l=>vue!=="grandlivre"||accountFilter==="tous"||l.compte===accountFilter).map((l,i)=><tr key={x.id+i}><td style={td}>{x.jour}</td><td style={td}>{x.journal}</td><td style={td}>{x.libelle}</td><td style={td}>{l.compte} · {label(l.compte)}</td><td style={td}>{fmt(Number(l.debit))}</td><td style={td}>{fmt(Number(l.credit))}</td></tr>))}</tbody></table>{!list.length&&<p>Aucune écriture validée pour cette période.</p>}</div>;
 return <main style={{padding:"28px 32px",maxWidth:1600,margin:"auto"}}>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><h1 style={{color:"var(--navy)",margin:0}}>Finance & Comptabilité</h1><p style={{color:"var(--ink-2)"}}>Pilotage financier de Revictus · devise comptable MGA</p></div><div style={{display:"flex",gap:8}}><a style={primary} href={path("journal",{nouveau:"1"})}>+ Nouvelle écriture</a><ExportPerformance rows={exportRows} filename={"ecritures-"+mois+".csv"}/></div></div>
 <nav style={{display:"flex",gap:8,flexWrap:"wrap",margin:"16px 0"}}>{tabs.map(([v,l])=><a key={v} style={v===vue?primary:btn} href={path(v)}>{l}</a>)}</nav>
 <form method="get" style={{display:"flex",gap:8,alignItems:"center",marginBottom:20}}><input type="hidden" name="vue" value={vue}/><input type="month" name="mois" defaultValue={mois} style={btn}/>{vue==="grandlivre"&&<select name="compte" defaultValue={accountFilter} style={btn}><option value="tous">Tous les comptes</option>{accounts.map(c=><option key={c.code} value={c.code}>{c.code} {c.libelle}</option>)}</select>}<button style={btn}>Afficher</button></form>
 {searchParams.message&&<p role="status" style={{padding:12,background:"var(--tone-edf3fa)",borderRadius:8}}>{searchParams.message==="ok"?"Enregistré.":searchParams.message==="preview"?"Écriture désactivée en test.":"Enregistrement refusé : vérifiez les paramètres, la devise, le compte et les sources déjà validées."}</p>}
 <p style={{fontSize:12,color:"var(--ink-2)"}}>Comptabilité de travail : seules les écritures validées sont incluses. Le plan initial et les règles d’imputation doivent être validés par votre comptable ; les rapprochements et clôtures ne sont pas encore actifs.</p>
 {vue==="ensemble"&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:16,margin:"20px 0"}}>{[["Chiffre d’affaires comptabilisé",-sum(period,"706")],["Charges comptabilisées",sum(period,"6")],["Résultat provisoire",-sum(period,"7")-sum(period,"6")],["Trésorerie comptable",sum(cum,"512")+sum(cum,"53")]].map(([l,v],i)=><section key={l} className="card-2 rev-kpi-card" data-tone={["glacier","cobalt","lavender","amber"][i%4]}><span style={{color:"var(--ink-2)"}}>{l}</span><div style={{fontSize:25,fontWeight:700,color:"var(--navy)",marginTop:8}}>{fmt(Number(v))}</div></section>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))",gap:16}}><section className="card-2"><h2>Trésorerie prévisionnelle</h2><p>Anticiper les encaissements, dépenses et investissements.</p><a href="/manager/finance/previsions">Ouvrir les prévisions →</a><hr style={{border:0,borderTop:"1px solid var(--border)",margin:"18px 0"}}/><h2>Opérations à valider</h2><p>{pendingDocs.length} document(s) commercial(aux) · {pendingPays.length} règlement(s).</p><a href={path("propositions")}>Vérifier les écritures proposées →</a></section><section className="card-2"><h2>Banques & caisse</h2>{banks.map(c=><p key={c.code} style={{display:"flex",justifyContent:"space-between"}}><span>{c.libelle}</span><strong>{fmt(sums(cum,c.code).debit-sums(cum,c.code).credit)}</strong></p>)}<a href={path("banques")}>Consulter les comptes →</a></section></div><section className="card-2" style={{marginTop:20}}><div style={{display:"flex",justifyContent:"space-between"}}><h2>Activité récente</h2><a href={path("journal")}>Voir le journal →</a></div>{rowsTable(period.slice(0,4))}</section></>}
 {(vue==="comptes"||vue==="banques")&&<section className="card-2"><h2>{vue==="banques"?"Comptes bancaires et caisse":"Plan comptable"}</h2><form action={mutate} style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end",marginBottom:20}}><input type="hidden" name="action" value="compte"/><label>Code<input name="code" placeholder={vue==="banques"?"512002":"..."} required style={input}/></label><label>Libellé<input name="libelle" required maxLength={150} style={input}/></label><label>Devise (banque/caisse)<select name="devise" style={input}><option value="">Non applicable</option>{currencies.map(d=><option key={d}>{d}</option>)}</select></label><button style={primary}>Ajouter un compte</button></form><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Compte","Libellé","Devise","Solde comptable MGA (à fin de mois)"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{(vue==="banques"?banks:accounts).map(c=>{const b=sums(cum,c.code);return <tr key={c.code}><td style={td}>{c.code}</td><td style={td}>{c.libelle}</td><td style={td}>{c.devise??"—"}</td><td style={td}>{fmt(b.debit-b.credit)}</td></tr>})}</tbody></table><p style={{fontSize:12}}>Les soldes sont des montants comptables historiques, pas les soldes bancaires rapprochés. Saisissez les soldes d’ouverture avec le comptable.</p></section>}
 {vue==="propositions"&&<section className="card-2"><h2>Écritures proposées par la gestion commerciale</h2><p><a href="/manager/paie/reglements?vue=compta">Comptabiliser les factures et règlements des prestataires →</a></p><p>Les factures, avoirs et règlements émis sont détectés automatiquement. Validez la facture avant ses règlements ou avoirs. Le taux indique le nombre d’ariary pour une unité de devise.</p>{[...pendingDocs.map(x=>({id:x.id,type:x.type,devise:x.devise,amount:x.total_ttc,label:x.numero??x.type,date:x.jour,inv:x.source_id,mode:""})),...pendingPays.map(x=>{const d=docs.find(y=>y.id===x.facture_id);return {id:x.id,type:"reglement",devise:d?.devise??"MGA",amount:x.montant,label:d?.numero??"Règlement",date:x.jour,inv:x.facture_id,mode:x.mode}})].map(x=><form key={x.id} action={mutate} style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"center",padding:"16px 0",borderBottom:"1px solid var(--border)"}}><input type="hidden" name="action" value="source"/><input type="hidden" name="id" value={x.id}/><input type="hidden" name="type" value={x.type}/><div style={{flex:1,minWidth:180}}><strong>{x.type} · {x.label}</strong><div>{x.date} · {fmt(Number(x.amount),x.devise)}</div></div><label>Taux MGA<input name="taux" type="number" step="0.00000001" min="0.00000001" required defaultValue={x.devise==="MGA"||x.type==="avoir"?1:undefined} readOnly={x.devise==="MGA"||x.type==="avoir"} style={{...input,width:140}}/></label>{x.type==="avoir"&&<small>Taux de la facture d’origine appliqué.</small>}{x.type==="reglement"&&<label>Compte bancaire / caisse<select name="bank" required style={input}><option value="">Choisir</option>{banks.filter(c=>c.devise===x.devise&&(x.mode==="especes"?c.code.startsWith("53"):c.code.startsWith("512"))).map(c=><option key={c.code} value={c.code}>{c.libelle}</option>)}</select></label>}<label><input type="checkbox" name="confirme" value="oui" required/> Vérifié</label><button style={primary}>Valider</button></form>)}{!pendingDocs.length&&!pendingPays.length&&<p>Aucune opération à valider.</p>}</section>}
 {vue==="journal"&&searchParams.nouveau==="1"&&<section className="card-2" style={{marginBottom:20}}><h2>Nouvelle écriture manuelle</h2><form action={mutate}><input type="hidden" name="action" value="manuel"/><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}><label>Date<input type="date" name="jour" defaultValue={today} max={today} required style={input}/></label><label>Journal<select name="journal" style={input}>{journals.map(j=><option key={j}>{j}</option>)}</select></label><label>Libellé<input name="libelle" maxLength={300} required style={input}/></label><label>Devise<select name="devise" style={input}>{currencies.map(d=><option key={d}>{d}</option>)}</select></label><label>Montant<input name="montant" type="number" step="0.01" min="0.01" required style={input}/></label><label>Taux MGA<input name="taux" type="number" step="0.00000001" min="0.00000001" defaultValue="1" required style={input}/></label>{["debit","credit"].map(k=><label key={k}>Compte {k}<select name={k} required style={input}><option value="">Choisir</option>{accounts.filter(c=>c.code!=="411").map(c=><option key={c.code} value={c.code}>{c.code} · {c.libelle}</option>)}</select></label>)}<label>Client (facultatif)<select name="client" style={input}><option value="">Interne</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></label></div><p><label><input type="checkbox" name="confirme" value="oui" required/> Je confirme cette écriture équilibrée. Après validation elle ne pourra pas être modifiée.</label></p><button style={primary}>Valider l’écriture</button></form></section>}
 {["journal","grandlivre","charges"].includes(vue)&&<section className="card-2"><h2>{tabs.find(x=>x[0]===vue)?.[1]}</h2>{rowsTable(display)}</section>}
 {vue==="balance"&&<section className="card-2"><h2>Balance comptable cumulée à fin de mois</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Compte","Libellé","Débit","Crédit","Solde débiteur","Solde créditeur"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{accounts.map(c=>{const b=sums(cum,c.code);return <tr key={c.code}><td style={td}>{c.code}</td><td style={td}>{c.libelle}</td><td style={td}>{fmt(b.debit)}</td><td style={td}>{fmt(b.credit)}</td><td style={td}>{fmt(Math.max(0,b.debit-b.credit))}</td><td style={td}>{fmt(Math.max(0,b.credit-b.debit))}</td></tr>})}</tbody></table></div></section>}
 {vue==="previsions"&&<section className="card-2"><h2>Trésorerie prévisionnelle</h2><p>Échéances, dépenses prévues et simulations.</p><a style={primary} href="/manager/finance/previsions">Ouvrir les prévisions →</a></section>}
 {vue==="rentabilite"&&<section className="card-2"><h2>Rentabilité</h2><p>Analyser la marge par client, répartir les charges communes et suivre les contrats.</p><a style={primary} href="/manager/finance/rentabilite">Ouvrir la rentabilité →</a></section>}
 </main>;
}
