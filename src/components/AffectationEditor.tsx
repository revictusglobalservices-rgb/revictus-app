"use client";
import {useState} from "react";
import type {FinancePart} from "@/types/database";
type C={id:string;nom:string};
const input={padding:8,border:"1px solid var(--border)",borderRadius:7,font:"inherit"} as const;
export default function AffectationEditor({id,version,parts,contrats,mois,action}:{id:string;version:number;parts:FinancePart[];contrats:C[];mois:string;action:(f:FormData)=>Promise<void>}){
 const [rows,setRows]=useState(parts.map(p=>({contrat_id:p.contrat_id,pourcent:String(p.bps/100)})));
 const parsed=rows.map(r=>({contrat_id:r.contrat_id,bps:Math.round(Number(r.pourcent)*100)}));
 const total=parsed.reduce((a,r)=>a+r.bps,0),valid=total<=10000&&parsed.every(r=>r.contrat_id&&r.bps>0&&r.bps<=10000)&&new Set(parsed.map(r=>r.contrat_id)).size===parsed.length;
 return <form action={action}><input type="hidden" name="action" value="affecter"/><input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/><input type="hidden" name="mois" value={mois}/><input type="hidden" name="parts" value={JSON.stringify(parsed)}/>
 {rows.map((r,i)=><div key={i} style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:8}}><select aria-label="Contrat" required value={r.contrat_id} onChange={e=>setRows(rows.map((x,j)=>j===i?{...x,contrat_id:e.target.value}:x))} style={{...input,flex:1}}><option value="">Choisir le contrat</option>{contrats.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select><input aria-label="Pourcentage" type="number" min=".01" max="100" step=".01" required value={r.pourcent} onChange={e=>setRows(rows.map((x,j)=>j===i?{...x,pourcent:e.target.value}:x))} style={{...input,width:100}}/> % <button type="button" onClick={()=>setRows(rows.filter((_,j)=>i!==j))}>Retirer</button></div>)}
 <button type="button" disabled={rows.length>=50||rows.length>=contrats.length} onClick={()=>setRows([...rows,{contrat_id:"",pourcent:String(Math.max(0,(10000-total)/100))}])}>+ Ajouter une part</button>
 <p>Réparti : <strong>{total/100} %</strong> · Restant : {Math.max(0,10000-total)/100} %</p><button type="submit" disabled={!valid} style={{padding:"9px 14px",border:0,borderRadius:7,background:"#1d395c",color:"white"}}>Enregistrer la répartition</button></form>;
}
