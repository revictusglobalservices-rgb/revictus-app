"use client";
import {useEffect,useState} from "react";
export default function ThemeToggle(){
 const [dark,setDark]=useState(false);
 useEffect(()=>{const sync=()=>setDark(document.documentElement.dataset.theme==="dark");sync();window.addEventListener("revictus-theme",sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener("revictus-theme",sync);window.removeEventListener("storage",sync)}},[]);
 function toggle(){const next=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=next;try{localStorage.setItem("revictus.theme",next)}catch{};window.dispatchEvent(new Event("revictus-theme"));}
 return <button className="rev-theme-toggle" type="button" onClick={toggle} aria-pressed={dark} aria-label={dark?"Activer le mode clair":"Activer le mode sombre"} title={dark?"Mode clair":"Mode sombre"}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{dark?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<path d="M20.7 15.2A9 9 0 0 1 8.8 3.3 9 9 0 1 0 20.7 15.2Z"/>}</svg><span>{dark?"Mode clair":"Mode sombre"}</span></button>
}
