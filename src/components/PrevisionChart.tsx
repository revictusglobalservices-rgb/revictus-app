import type {Periode} from "@/lib/financePrevisions";
const fmt=(n:number)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(n)+" Ar";
export default function PrevisionChart({periods,initial}:{periods:Periode[];initial:number}){
 if(!periods.length)return null;
 const W=900,H=300,left=110,right=30,top=18,bottom=44,inner=W-left-right,high=H-top-bottom;
 const max=Math.max(1,initial,...periods.flatMap(p=>[p.entrees,p.sorties,p.solde])),min=Math.min(0,initial,...periods.map(p=>p.solde));
 const y=(n:number)=>top+(max-n)/(max-min)*high,x=(i:number)=>left+(i+.5)*inner/periods.length,w=Math.min(26,inner/periods.length*.29);
 const points=[left+","+y(initial),...periods.map((p,i)=>x(i)+","+y(p.solde))].join(" ");
 return <div style={{overflowX:"auto"}}><svg role="img" aria-label="Prévision : encaissements, décaissements et solde" viewBox={"0 0 "+W+" "+H} style={{width:"100%",minWidth:620,display:"block"}}>
 {[0,1,2,3,4].map(i=>{const v=min+(max-min)*i/4;return <g key={i}><line x1={left} y1={y(v)} x2={W-right} y2={y(v)} stroke="var(--tone-e4eaf0)"/><text x={left-8} y={y(v)+4} textAnchor="end" fontSize={11} fill="#61778d">{fmt(v)}</text></g>})}
 <line x1={left} x2={W-right} y1={y(0)} y2={y(0)} stroke="#8da2b7"/>
 {periods.map((p,i)=><g key={p.debut}><rect x={x(i)-w-2} y={y(p.entrees)} width={w} height={Math.max(0,y(0)-y(p.entrees))} rx={2} fill="#263d60"><title>{fmt(p.entrees)} encaissés</title></rect><rect x={x(i)+2} y={y(p.sorties)} width={w} height={Math.max(0,y(0)-y(p.sorties))} rx={2} fill="#bec5cd"><title>{fmt(p.sorties)} décaissés</title></rect><text x={x(i)} y={H-18} textAnchor="middle" fontSize={10} fill="#61778d">{new Date(p.debut+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"short",timeZone:"UTC"})}</text></g>)}
 <polyline points={points} fill="none" stroke="#12616b" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round"/>
 </svg><div style={{display:"flex",justifyContent:"center",gap:18,flexWrap:"wrap",fontSize:12,color:"var(--ink-2)"}}><span style={{color:"var(--text-263d60)"}}>■ Encaissements</span><span style={{color:"var(--text-8b939e)"}}>■ Décaissements</span><span style={{color:"var(--text-12616b)"}}>━ Solde prévu</span></div></div>;
}
