"use client";
import {useEffect,useState,useMemo} from "react";
import {createClient} from "@/lib/supabase/client";
export default function CrmRappel(){const s=useMemo(()=>createClient(),[]),[count,setCount]=useState<number|null>(null);
 useEffect(()=>{let active=true;const load=async()=>{const today=new Date(Date.now()+3*3600000).toISOString().slice(0,10);const {count,error}=await s.from("crm_activites").select("id",{count:"exact",head:true}).eq("done",false).lte("date",today);if(active)setCount(error?null:count);};void load();const timer=setInterval(load,60000);window.addEventListener("focus",load);return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",load);};},[s]);
 return count!==null&&count>0?<a href="/manager/crm?vue=relances" style={{padding:"7px 10px",marginRight:12,borderRadius:6,background:"var(--tone-fff1d8)",color:"var(--text-805111)",textDecoration:"none",fontSize:13,fontWeight:600}}>CRM · {count} relance(s) à traiter</a>:null;
}