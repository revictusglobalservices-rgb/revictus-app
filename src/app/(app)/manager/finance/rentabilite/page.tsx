import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {dateLocale} from "@/lib/pointageFlexible";
import ExportPerformance from "@/components/ExportPerformance";
import AffectationEditor from "@/components/AffectationEditor";
import type {FinancePart} from "@/types/database";
export const dynamic="force-dynamic";
const f=(d:FormData,k:string)=>String(d.get(k)??"").trim();
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const month=(s:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const fmt=(n:number)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(n/100)+" Ar";
const btn={padding:"9px 13px",border:"1px solid var(--border)",borderRadius:7,color:"var(--navy)",fontWeight:600,textDecoration:"none",background:"var(--surface)",cursor:"pointer"} as const;
const primary={...btn,background:"var(--navy)",color:"white",border:0};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit",width:"100%"} as const;
const td={padding:"10px 8px",borderBottom:"1px solid var(--border)",textAlign:"left" as const};
type Totaux={ca:number;autres:number;salaires:number;charges:number};
const empty=():Totaux=>({ca:0,autres:0,salaires:0,charges:0});
const net=(t:Totaux)=>t.ca+t.autres-t.salaires-t.charges;
const add=(a:Totaux,b:Totaux)=>({ca:a.ca+b.ca,autres:a.autres+b.autres,salaires:a.salaires+b.salaires,charges:a.charges+b.charges});
async function admin(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");const {data:p}=await s.from("utilisateurs").select("id,role,entreprise_id,statut,deleted_at").eq("id",user.id).single();if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");return {s,p}}
async function act(d:FormData){
 "use server";
 const {s,p}=await admin();if(process.env.VERCEL_ENV!=="production")redirect("/manager/finance/rentabilite?message=preview");
 const action=f(d,"action"),mois=month(f(d,"mois"))?f(d,"mois"):dateLocale().slice(0,7);let ok=false;
 if(action==="contrat"){
  const client=f(d,"client"),nom=f(d,"nom"),debut=f(d,"debut"),fin=f(d,"fin");
  if(uuid(client)&&nom.length>0&&nom.length<=150&&day(debut)&&(!fin||day(fin)&&fin>=debut)){
   const {error}=await s.from("finance_contrats").insert({entreprise_id:p.entreprise_id,client_id:client,nom,debut,fin:fin||null} as never);ok=!error;
  }
 }else if(action==="archive"&&uuid(f(d,"id"))){
  const {data,error}=await s.from("finance_contrats").update({actif:false} as never).eq("id",f(d,"id")).eq("entreprise_id",p.entreprise_id).eq("actif",true).select("id");ok=!error&&!!data?.length;
 }else if(action==="affecter"){
  const id=f(d,"id"),version=Number(f(d,"version"));let parts:FinancePart[]|null=null;
  try{const json=JSON.parse(f(d,"parts"));if(Array.isArray(json)&&json.length<=50&&json.every(x=>x&&uuid(String(x.contrat_id))&&Number.isInteger(x.bps)&&x.bps>0&&x.bps<=10000))parts=json.map(x=>({contrat_id:x.contrat_id,bps:x.bps}));}catch{}
  if(uuid(id)&&Number.isInteger(version)&&version>=0&&parts&&parts.reduce((r,x)=>r+x.bps,0)<=10000&&new Set(parts.map(x=>x.contrat_id)).size===parts.length){
   if(version===0){const {error}=await s.from("finance_affectations").insert({ecriture_id:id,entreprise_id:p.entreprise_id,auteur_id:p.id,parts} as never);ok=!error;}
   else{const {data,error}=await s.from("finance_affectations").update({parts} as never).eq("ecriture_id",id).eq("entreprise_id",p.entreprise_id).eq("version",version).select("ecriture_id");ok=!error&&!!data?.length;}
  }
 }
 revalidatePath("/manager/finance/rentabilite");redirect("/manager/finance/rentabilite?mois="+mois+"&vue="+(action==="affecter"?"affectations":"contrats")+"&message="+(ok?"ok":"refus"));
}
export default async function Page({searchParams}:{searchParams:{mois?:string;vue?:string;client?:string;ecriture?:string;message?:string}}){
 const {s,p}=await admin(),today=dateLocale(),mois=searchParams.mois&&month(searchParams.mois)?searchParams.mois:today.slice(0,7);
 const next=new Date(mois+"-01T12:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);const end=next.toISOString().slice(0,10);
 const [a,b,c,d]=await Promise.all([
 s.from("commercial_clients").select("id,nom").eq("entreprise_id",p.entreprise_id).order("nom").limit(1000),
 s.from("finance_contrats").select("*").eq("entreprise_id",p.entreprise_id).order("nom").limit(1000),
 s.from("finance_ecritures").select("*").eq("entreprise_id",p.entreprise_id).gte("jour",mois+"-01").lt("jour",end).order("jour",{ascending:false}).limit(1000),
 s.from("commercial_documents").select("id,type,jour,client_id").eq("entreprise_id",p.entreprise_id).eq("statut","emis").in("type",["facture","avoir"]).gte("jour",mois+"-01").lt("jour",end).limit(1000)]);
 if([a,b,c,d].some(x=>x.error||x.data?.length===1000))return <main style={{padding:32}}><h1>Rentabilité</h1><p role="alert">Données indisponibles ou incomplètes. Aucun résultat n’est calculé.</p></main>;
 const clients=a.data??[],contrats=b.data??[],allEntries=c.data??[],entries=allEntries.filter(e=>e.lignes.some(l=>/^[67]/.test(l.compte)));
 const ids=entries.map(e=>e.id),chunks:Array<string[]>=[];for(let i=0;i<ids.length;i+=80)chunks.push(ids.slice(i,i+80));
 const res=await Promise.all(chunks.map(ids=>s.from("finance_affectations").select("*").eq("entreprise_id",p.entreprise_id).in("ecriture_id",ids)));
 if(res.some(x=>x.error))return <main style={{padding:32}}><h1>Rentabilité</h1><p>Répartitions indisponibles.</p></main>;
 const allocations=res.flatMap(x=>x.data??[]);
 const unposted=(d.data??[]).filter(x=>!allEntries.some(e=>e.source_id===x.id&&e.source_type===x.type)).length;
 const nom=(id:string|null)=>clients.find(c=>c.id===id)?.nom??"Charges communes / non affectées";
 const ct=(id:string)=>contrats.find(c=>c.id===id);
 const data=new Map<string,{client:string|null;contrat:string|null;tot:Totaux}>();
 const put=(client:string|null,contrat:string|null,k:keyof Totaux,n:number)=>{const key=(client??"interne")+"/"+(contrat??"sans");const row=data.get(key)??{client,contrat,tot:empty()};row.tot[k]+=n;data.set(key,row);};
 let invalid=false;let totals=empty();
 for(const e of entries){
  const parts=allocations.find(x=>x.ecriture_id===e.id)?.parts??[];
  if(parts.length>50||parts.reduce((r,x)=>r+x.bps,0)>10000||parts.some(x=>!ct(x.contrat_id)||!Number.isInteger(x.bps)||x.bps<=0)){invalid=true;break;}
  for(const l of e.lignes){
   if(!/^[67]/.test(l.compte))continue;
   const k:keyof Totaux=l.compte.startsWith("70")?"ca":l.compte.startsWith("7")?"autres":l.compte.startsWith("64")?"salaires":"charges";
   const n=Math.round((k==="ca"||k==="autres"?Number(l.credit)-Number(l.debit):Number(l.debit)-Number(l.credit))*100);
   if(!Number.isSafeInteger(n)||!Number.isSafeInteger(totals[k]+n)){invalid=true;break;} totals[k]+=n;
   let prev=0,cum=0;for(const part of parts){const c=ct(part.contrat_id)!;cum+=part.bps;const allocated=Number(BigInt(n)*BigInt(cum)/BigInt(10000));put(c.client_id,c.id,k,allocated-prev);prev=allocated;}
   put(e.client_id,null,k,n-prev);
  }
 }
 if(invalid)return <main style={{padding:32}}><h1>Rentabilité</h1><p>Une valeur ou répartition est invalide. Aucun total partiel n’est affiché.</p></main>;
 const rows=Array.from(data.values()),internal=rows.filter(x=>x.client===null).reduce((r,x)=>add(r,x.tot),empty());
 const perClient=clients.map(c=>({id:c.id,label:c.nom,tot:rows.filter(x=>x.client===c.id).reduce((r,x)=>add(r,x.tot),empty())}));
 const clientFilter=clients.some(x=>x.id===searchParams.client)?searchParams.client!:"tous";
 const vue=searchParams.vue==="contrats"||searchParams.vue==="affectations"?searchParams.vue:"synthese";
 const path=(v:string,extra:Record<string,string>={})=>"/manager/finance/rentabilite?"+new URLSearchParams({mois,vue:v,client:clientFilter,...extra}).toString();
 const selected=entries.find(x=>x.id===searchParams.ecriture);
 const current=selected?allocations.find(x=>x.ecriture_id===selected.id):null;
 const pct=(t:Totaux)=>t.ca>0?(net(t)/t.ca*100).toFixed(1).replace(".",",")+" %":"—";
 const cells=(t:Totaux)=>[fmt(t.ca),fmt(t.autres),fmt(t.salaires),fmt(t.charges),fmt(net(t)),pct(t)];
 const shown=perClient.filter(x=>clientFilter==="tous"||x.id===clientFilter);
 const contractRows=rows.filter(x=>x.client&&x.contrat&& (clientFilter==="tous"||x.client===clientFilter));
 const residual=rows.filter(x=>x.client&&!x.contrat&&(clientFilter==="tous"||x.client===clientFilter));
 const header=["Périmètre","CA net","Autres produits","Coûts salariaux","Autres charges","Résultat analytique","Résultat / CA"];
 const reportRows=[...shown.map(x=>[x.label,...cells(x.tot)]),...(clientFilter==="tous"?[["Commun / non affecté",...cells(internal)],["Total entreprise",...cells(totals)]]:[])];
 return <main style={{padding:"28px 32px",maxWidth:1600,margin:"auto"}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><a href="/manager/finance">← Finance & comptabilité</a><h1 style={{color:"var(--navy)",margin:"12px 0 4px"}}>Rentabilité clients & contrats</h1><p style={{color:"var(--ink-2)"}}>Mesurer la contribution de chaque contrat · MGA · écritures validées</p></div><ExportPerformance filename={"rentabilite-"+mois+".csv"} rows={[header,...reportRows]}/></div>
 <nav style={{display:"flex",gap:8,margin:"18px 0"}}>{[["synthese","Vue d’ensemble"],["contrats","Contrats"],["affectations","Répartir les écritures"]].map(([v,l])=><a key={v} style={v===vue?primary:btn} href={path(v)}>{l}</a>)}</nav>
 <form method="get" style={{display:"flex",gap:10,marginBottom:20,flexWrap:"wrap"}}><input type="hidden" name="vue" value={vue}/><input type="month" name="mois" defaultValue={mois} style={btn}/><select name="client" defaultValue={clientFilter} style={btn}><option value="tous">Tous les clients</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select><button style={btn}>Filtrer</button></form>
 {searchParams.message&&<p role="status" style={{padding:12,background:"var(--tone-edf3fa)",borderRadius:8}}>{searchParams.message==="ok"?"Enregistrement réussi.":searchParams.message==="preview"?"Écriture désactivée en test.":"Enregistrement refusé : vérifiez les dates, le client et la somme des parts."}</p>}
 {unposted>0&&<p style={{padding:12,background:"var(--tone-fff0d4)",borderRadius:8}}>{unposted} facture(s) ou avoir(s) de la période ne sont pas encore comptabilisés. Les résultats sont incomplets. <a href="/manager/finance?vue=propositions">Vérifier les écritures →</a></p>}
 <p style={{fontSize:13,color:"var(--ink-2)"}}>Les coûts salariaux correspondent aux comptes de classe 64 enregistrés en comptabilité, pas aux heures pointées. Les charges communes non réparties restent distinctes ; le résultat par client n’est pas une marge complète tant que ces charges ne sont pas affectées.</p>
 {vue==="synthese"&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:16,marginBottom:20}}>{[["CA net entreprise",totals.ca],["Coûts salariaux",totals.salaires],["Autres charges",totals.charges],["Résultat analytique",net(totals)]].map(([l,v],i)=><section className="card-2 rev-kpi-card" data-tone={["glacier","cobalt","lavender","amber"][i%4]} key={l}><div style={{fontSize:13,color:"var(--ink-2)"}}>{l}</div><strong style={{fontSize:25,color:Number(v)<0?"#a12828":"var(--navy)"}}>{fmt(Number(v))}</strong></section>)}</div>
 <section className="card-2" style={{marginBottom:20}}><h2>Rentabilité par client</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{header.map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{reportRows.map((r,i)=><tr key={i} style={i===reportRows.length-1&&clientFilter==="tous"?{background:"var(--tone-e8eff6)",fontWeight:700}:undefined}>{r.map((x,j)=><td key={j} style={td}>{x}</td>)}</tr>)}</tbody></table></div>{!entries.length&&<p>Aucune écriture de résultat validée pour ce mois.</p>}</section>
 <section className="card-2"><h2>Rentabilité par contrat</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{header.map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{[...contractRows.map(x=>[nom(x.client)+" · "+ct(x.contrat!)?.nom,...cells(x.tot)]),...residual.map(x=>[nom(x.client)+" · sans contrat affecté",...cells(x.tot)])].map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} style={td}>{v}</td>)}</tr>)}</tbody></table></div><p style={{fontSize:13}}>La part non affectée à un contrat reste au niveau du client ou dans les charges communes.</p></section></>}
 {vue==="contrats"&&<section className="card-2"><h2>Nouveau contrat</h2><form action={act} style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}><input type="hidden" name="action" value="contrat"/><input type="hidden" name="mois" value={mois}/><label>Client<select name="client" style={input} required><option value="">Choisir</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></label><label>Nom du contrat<input name="nom" required maxLength={150} style={input}/></label><label>Début<input name="debut" type="date" required defaultValue={today} style={input}/></label><label>Fin<input name="fin" type="date" style={input}/></label><button style={primary} disabled={!clients.length}>Créer</button></form>{!clients.length&&<p><a href="/manager/commercial?vue=clients">Créer d’abord une fiche client →</a></p>}
 <h2>Contrats</h2><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Client","Contrat","Début","Fin","Statut","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{contrats.filter(x=>clientFilter==="tous"||x.client_id===clientFilter).map(c=><tr key={c.id}><td style={td}>{nom(c.client_id)}</td><td style={td}>{c.nom}</td><td style={td}>{c.debut}</td><td style={td}>{c.fin??"—"}</td><td style={td}>{c.actif?"Actif":"Archivé"}</td><td style={td}>{c.actif&&<form action={act}><input type="hidden" name="action" value="archive"/><input type="hidden" name="id" value={c.id}/><input type="hidden" name="mois" value={mois}/><button style={btn}>Archiver</button></form>}</td></tr>)}</tbody></table></section>}
 {vue==="affectations"&&<><section className="card-2" style={{marginBottom:20}}><h2>Répartir les écritures</h2><p>Une écriture de charge ou de produit peut être ventilée entre plusieurs contrats. Les pourcentages ne changent pas le journal comptable.</p><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Date","Libellé","Client actuel","Montant de résultat MGA","Part répartie","Action"].map(x=><th key={x} style={td}>{x}</th>)}</tr></thead><tbody>{entries.filter(e=>clientFilter==="tous"||e.client_id===clientFilter).map(e=>{const x=allocations.find(y=>y.ecriture_id===e.id);return <tr key={e.id}><td style={td}>{e.jour}</td><td style={td}>{e.libelle}</td><td style={td}>{nom(e.client_id)}</td><td style={td}>{fmt(Math.round(e.lignes.filter(l=>/^[67]/.test(l.compte)).reduce((n,l)=>n+Number(l.credit)-Number(l.debit),0)*100))}</td><td style={td}>{(x?.parts??[]).reduce((r,z)=>r+z.bps,0)/100} %</td><td style={td}><a href={path("affectations",{ecriture:e.id})}>Répartir</a></td></tr>})}</tbody></table></div>{!entries.length&&<p>Aucune écriture à répartir.</p>}</section>{selected&&<section className="card-2"><h2>{selected.libelle}</h2><p>{selected.jour} · {nom(selected.client_id)}</p><AffectationEditor key={selected.id+":"+String(current?.version??0)} id={selected.id} version={current?.version??0} parts={current?.parts??[]} contrats={contrats.filter(c=>(!selected.client_id||selected.client_id===c.client_id)&&c.debut<=selected.jour&&(!c.fin||c.fin>=selected.jour)&&(c.actif||(current?.parts??[]).some(p=>p.contrat_id===c.id))).map(c=>({id:c.id,nom:nom(c.client_id)+" · "+c.nom}))} mois={mois} action={act}/></section>}</>}
 </main>;
}
