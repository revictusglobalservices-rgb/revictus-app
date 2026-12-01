"use client";
import {useState,useEffect,useCallback,useMemo,useRef,useId} from "react";
import {useRouter} from "next/navigation";
import TeamAvatar from "@/components/TeamAvatar";
import PointagePanel from "@/components/PointagePanel";
import PointageFlexiblePanel from "@/components/PointageFlexiblePanel";
import {createClient} from "@/lib/supabase/client";
import {dateLocale,bornesJour} from "@/lib/pointageFlexible";
import {minutesObjectif} from "@/lib/objectifsHoraires";
import type {Pointage,Pause,PointageFlexible} from "@/types/database";
type Data={mode:"fixe";date:string;pointage:Pointage|null;pauses:Pause[]}|{mode:"flexible";sessions:PointageFlexible[];objectif:number;serverNow:number};
export default function PointageShortcut({nom,photo,currentUserId,variant="sidebar",readOnly=false}:{nom:string;photo?:string|null;currentUserId:string;variant?:"sidebar"|"home"|"header";readOnly?:boolean}){
 const s=useMemo(()=>createClient(),[]),router=useRouter(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const version=useRef(0),popoverId=useId();
 useEffect(()=>{const closeOther=(e:Event)=>{if((e as CustomEvent<string>).detail!==popoverId)setOpen(false)};window.addEventListener("rev-pointage-menu-open",closeOther);return()=>window.removeEventListener("rev-pointage-menu-open",closeOther)},[popoverId]);
 useEffect(()=>{if(open)window.dispatchEvent(new CustomEvent("rev-pointage-menu-open",{detail:popoverId}))},[open,popoverId]);
 const refresh=useCallback(async()=>{
  const v=++version.current;setError("");setLoading(true);
  try{
   const [{data:p,error:pe},{data:server,error:se}]=await Promise.all([s.from("utilisateurs").select("id,statut,deleted_at,mode_pointage,flexible_depuis").eq("id",currentUserId).single(),s.rpc("heure_serveur")]);
   if(pe||!p||p.statut!=="actif"||p.deleted_at||se||!server)throw Error();
   const now=Date.parse(server),day=dateLocale(new Date(now));
   const {data:openFixed,error:oe}=await s.from("pointages").select("*").eq("utilisateur_id",currentUserId).eq("statut","ouvert").order("date",{ascending:false}).limit(1);
   if(oe)throw Error();
   let next:Data;
   if(p.mode_pointage==="flexible"&&p.flexible_depuis&&p.flexible_depuis<=day&&!openFixed?.length){
    const b=bornesJour(new Date(now));
    const [{data:sessions,error:fe},{data:hist,error:he}]=await Promise.all([s.from("pointages_flexibles").select("*").eq("utilisateur_id",currentUserId).lt("debut",new Date(b.fin).toISOString()).or("fin.is.null,fin.gt."+new Date(b.debut).toISOString()).order("debut"),s.from("objectifs_horaires").select("*").eq("utilisateur_id",currentUserId).lte("date_effet",day)]);
    if(fe||he||!hist?.length)throw Error();
    next={mode:"flexible",sessions:sessions??[],objectif:minutesObjectif(hist,day),serverNow:now};
   }else{
    let pointage:Pointage|null=openFixed?.[0]??null;
    if(!pointage){const {data:q,error:qe}=await s.from("pointages").select("*").eq("utilisateur_id",currentUserId).eq("date",day).maybeSingle();if(qe)throw Error();pointage=q??null}
    let pauses:Pause[]=[];
    if(pointage){const {data:ps,error:per}=await s.from("pauses").select("*").eq("pointage_id",pointage.id).order("debut");if(per)throw Error();pauses=ps??[]}
    next={mode:"fixe",date:pointage?.date??day,pointage,pauses};
   }
   if(v===version.current)setData(next);
  }catch{if(v===version.current){setData(null);setError("Impossible de charger le pointage. Réessayez.")}
  }finally{if(v===version.current)setLoading(false)}
 },[s,currentUserId]);
 useEffect(()=>{if(open)void refresh();else{version.current++;setData(null);setError("");setLoading(false)}},[open,refresh]);
 useEffect(()=>{const listener=()=>{if(open)void refresh();if(variant!=="home")router.refresh()};window.addEventListener("rev-pointage-change",listener);return()=>window.removeEventListener("rev-pointage-change",listener)},[open,refresh,router,variant]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);trigger.current?.focus()}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",key,true);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key,true)}},[open]);
 const online=data?.mode==="flexible"?data.sessions.some(x=>!x.fin):data?.mode==="fixe"?data.pointage?.statut==="ouvert"&&!data.pauses.some(x=>!x.fin):undefined;
 return <div className="rev-pointage-shortcut" ref={root}>
 {open&&<div className="rev-pointage-popover" id={popoverId}><div className="rev-pointage-head"><strong>Pointage rapide</strong><button type="button" onClick={()=>{setOpen(false);trigger.current?.focus()}} aria-label="Fermer le pointage rapide">×</button></div>
 {loading&&!data?<p>Chargement…</p>:error?<><p role="alert">{error}</p><button type="button" onClick={refresh}>Réessayer</button></>:data?.mode==="flexible"?<PointageFlexiblePanel sessions={data.sessions} objectif={data.objectif} serverNow={data.serverNow} compact readOnly={readOnly}/>:data?.mode==="fixe"?<PointagePanel key={data.date} currentUserId={currentUserId} dateDuJour={data.date} pointageInitial={data.pointage} pausesInitiales={data.pauses} compact readOnly={readOnly}/>:null}
 <a href="/pointage" onClick={()=>setOpen(false)}>Voir mes horaires →</a></div>}
 <button ref={trigger} type="button" className="rev-pointage-trigger" aria-expanded={open} aria-controls={open?popoverId:undefined} onClick={()=>setOpen(v=>!v)}><TeamAvatar nom={nom} photo={photo} size={32} online={online} pause={data?.mode==="fixe"&&data.pauses.some(x=>!x.fin)}/><span>{variant==="sidebar"?nom:"Pointage rapide"}</span><span aria-hidden="true">{open?"⌄":"⌃"}</span></button>
 </div>;
}
