"use client";
import {useEffect,useId,useRef,useState} from "react";
import {useRouter,usePathname} from "next/navigation";
import TeamAvatar from "@/components/TeamAvatar";
import PointageShortcut from "@/components/PointageShortcut";
import {createClient} from "@/lib/supabase/client";
export default function ProfileMenu({nom,photo,currentUserId,readOnly=false,demo=false}:{nom:string;photo?:string|null;currentUserId?:string;readOnly?:boolean;demo?:boolean}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId(),router=useRouter(),path=usePathname();
 useEffect(()=>{setOpen(false)},[path]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!e.defaultPrevented){setOpen(false);trigger.current?.focus()}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key)}},[open]);
 async function logout(){if(demo||busy)return;setBusy(true);setError("");try{const {error:e}=await createClient().auth.signOut();if(e)throw e;router.push("/login");router.refresh()}catch{setError("Déconnexion impossible. Réessayez.");setBusy(false)}}
 return <div className="rev-header-profile" ref={root}>
 <button className="rev-profile-trigger" type="button" ref={trigger} aria-label={"Profil · "+nom} title={nom} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(v=>!v)}><TeamAvatar nom={nom} photo={photo} size={32}/><span className="rev-profile-name">{nom}</span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg></button>
 {open&&<div className="rev-profile-menu" id={id}><div className="rev-profile-detail"><TeamAvatar nom={nom} photo={photo} size={40}/><div><strong>{nom}</strong><small>Mon compte Revictus</small></div></div>
 {currentUserId?<PointageShortcut nom={nom} photo={photo} currentUserId={currentUserId} variant="header" readOnly={readOnly}/>:demo?<a className="rev-profile-link" href="/demo-mobile?vue=horaires">Pointage rapide →</a>:null}
 <button type="button" className="rev-profile-logout" disabled={demo||busy} onClick={logout}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m10-8h7v16h-7"/></svg>{busy?"Déconnexion…":"Déconnexion"}</button>{error&&<p role="alert">{error}</p>}</div>}
 </div>;
}