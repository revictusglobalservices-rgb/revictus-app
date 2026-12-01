"use client";
import {useEffect,useState} from "react";
import PointageShortcut from "@/components/PointageShortcut";
import TeamAvatar from "@/components/TeamAvatar";
import BrandLogo from "@/components/BrandLogo";
import {usePathname,useSearchParams,useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";
import type {RoleUtilisateur} from "@/types/database";
import {modulesFor} from "@/lib/navigation";
import ModuleIconView from "@/components/ModuleIconView";
export default function Sidebar({nom,role,demo=false,photo,currentUserId,readOnly=false}:{nom:string;role:RoleUtilisateur;demo?:boolean;photo?:string|null;currentUserId?:string;readOnly?:boolean}){
 const pathname=usePathname(),search=useSearchParams(),router=useRouter(),modules=modulesFor(role,demo),home=demo?"/demo-accueil":"/accueil",view=search.get("vue")??"ensemble";
 function matches(href:string){const [p,q]=href.split("?");if(pathname!==p&&!(p!=="/manager"&&p!=="/dashboard"&&pathname.startsWith(p+"/")))return false;return !q||new URLSearchParams(q).get("vue")===view;}
 // Un seul thème déplié à la fois. Le module courant s’ouvre automatiquement.
 const active=modules.find(m=>m.children.some(c=>matches(c.href)))??modules.find(m=>matches(m.href));
 const [expanded,setExpanded]=useState<string|null>(active?.id??null);
 useEffect(()=>setExpanded(active?.id??null),[pathname,view,active?.id]);
 async function logout(){const s=createClient();await s.auth.signOut();router.push("/login");router.refresh();}
 return <aside className="rev-module-sidebar"><div className="rev-sidebar-brand"><a href={home} className="rev-sidebar-logo" aria-label="Revictus · Accueil"><BrandLogo /></a>{demo&&<small>Espace de démonstration</small>}</div>
 <nav className="rev-module-nav" aria-label="Modules"><a className={"rev-module-home"+(pathname===home?" rev-module-active":"")} href={home} aria-current={pathname===home?"page":undefined}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>Accueil</a>
 <small className="rev-module-caption">PILOTAGE</small>
 {[...modules.filter(m=>["dashboard","rh","operations"].includes(m.id)),...modules.filter(m=>!["dashboard","rh","operations"].includes(m.id))].map(m=>{const opened=expanded===m.id,selected=active?.id===m.id;return <div key={m.id} className="rev-module-group">{m.id==="crm"&&<div className="rev-module-caption">ENTREPRISE</div>}{m.children.length?<><button type="button" className={"rev-module-toggle"+(selected?" rev-module-active":"")} aria-expanded={opened} aria-controls={"module-"+m.id} onClick={()=>setExpanded(opened?null:m.id)}><span className="rev-module-icon" data-module={m.id} style={{background:m.color}}><ModuleIconView name={m.icon} size={17}/></span><span>{m.label}</span><span aria-hidden="true" className={"rev-module-chevron"+(opened?" rev-chevron-open":"")}>›</span></button>{opened&&<div id={"module-"+m.id} className="rev-module-children">{m.children.map(c=><a key={c.href} className={matches(c.href)?"rev-child-active":""} href={c.href} aria-current={matches(c.href)?"page":undefined}>{c.label}</a>)}</div>}</>:<a className={"rev-module-toggle"+(selected?" rev-module-active":"")} href={m.href} aria-current={selected?"page":undefined}><span className="rev-module-icon" data-module={m.id} style={{background:m.color}}><ModuleIconView name={m.icon} size={17}/></span><span>{m.label}</span></a>}</div>})}</nav>
 <div className="rev-sidebar-profile">{!demo&&currentUserId?<PointageShortcut nom={nom} photo={photo} currentUserId={currentUserId} readOnly={readOnly}/>:<div><TeamAvatar nom={nom} photo={photo} size={32}/><span>{nom}</span></div>}{!demo&&<button type="button" onClick={logout}>Déconnexion</button>}</div></aside>;
}