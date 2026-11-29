import type {DeviseCommerciale,FinancePrevision,FinancePrevisionParametres} from "@/types/database";
export type Flux={jour:string;libelle:string;sens:"entree"|"sortie";devise:DeviseCommerciale;montant:number;variable:boolean;origine:string};
export type Periode={debut:string;fin:string;entrees:number;sorties:number;solde:number};
export const addDays=(s:string,n:number)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export function addMonths(s:string,n:number){const d=new Date(s+"T12:00:00Z"),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);d.setUTCDate(Math.min(day,last.getUTCDate()));return d.toISOString().slice(0,10)}
export function occurrences(p:FinancePrevision,today:string,end:string):Flux[]{
 const base={libelle:p.libelle,sens:p.sens,devise:p.devise,montant:Number(p.montant),variable:p.variable,origine:p.simulation?"Simulation":"Prévision"};
 if(!p.actif)return [];
 if(p.recurrence==="unique")return p.jour<end?[{...base,jour:p.jour<today?today:p.jour}]:[];
 const out:Flux[]=[];
 const first=Math.max(0,(Number(today.slice(0,4))-Number(p.jour.slice(0,4)))*12+Number(today.slice(5,7))-Number(p.jour.slice(5,7))-1);
 for(let i=first;i<first+15;i++){const d=addMonths(p.jour,i);if(d>=end||p.fin&&d>p.fin)break;if(d>=today)out.push({...base,jour:d});}
 return out;
}
export const rate=(cfg:FinancePrevisionParametres,devise:DeviseCommerciale)=>devise==="MGA"?1:Number(({EUR:cfg.taux_eur,USD:cfg.taux_usd,CHF:cfg.taux_chf,CAD:cfg.taux_cad})[devise]);
export function forecast(flux:Flux[],cfg:FinancePrevisionParametres,today:string,end:string,monthly:boolean,factors:{entree:number;sortie:number}){
 const periods:Periode[]=[];let solde=Math.round(Number(cfg.solde_initial)*100),missing=0;
 const amounts=flux.filter(x=>x.jour>=today&&x.jour<end).map(x=>{const r=rate(cfg,x.devise);const centimes=Math.round(x.montant*r*(x.variable?factors[x.sens]:1)*100);if(!(r>0)||!Number.isSafeInteger(centimes)){missing++;return {...x,centimes:0}}return {...x,centimes}});
 for(let d=today;d<end;){const next=monthly?addMonths(d.slice(0,7)+"-01",1):addDays(d,7);const f=next>end?end:next;
  const list=amounts.filter(x=>x.jour>=d&&x.jour<f);
  const ins=list.filter(x=>x.sens==="entree").reduce((a,x)=>a+x.centimes,0),outs=list.filter(x=>x.sens==="sortie").reduce((a,x)=>a+x.centimes,0);
  solde+=ins-outs;periods.push({debut:d,fin:addDays(f,-1),entrees:ins/100,sorties:outs/100,solde:solde/100});d=f;
 }
 const byDay=new Map<string,number>();for(const x of amounts)byDay.set(x.jour,(byDay.get(x.jour)??0)+(x.sens==="entree"?x.centimes:-x.centimes));
 let daily=Math.round(Number(cfg.solde_initial)*100),firstDeficit=daily<0?today:null as string|null,min=daily;
 for(const [d,v] of Array.from(byDay.entries()).sort(([a],[b])=>a.localeCompare(b))){daily+=v;min=Math.min(min,daily);if(daily<0&&!firstDeficit)firstDeficit=d;}
 return {periods,missing,firstDeficit,min:min/100,amounts};
}
