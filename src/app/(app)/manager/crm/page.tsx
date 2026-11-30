import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import CrmPreview from "@/components/CrmPreview";
import type {CrmProspect,CrmActivite} from "@/types/database";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:{vue?:string}}){
 const s=createClient(),{data:{user}}=await s.auth.getUser();
 if(!user)redirect("/login");
 const {data:p}=await s.from("utilisateurs").select("role,statut,deleted_at,entreprise_id").eq("id",user.id).single();
 if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");
 if(process.env.VERCEL_ENV!=="production")return <CrmPreview initialView={searchParams.vue}/>;
 const prospects:CrmProspect[]=[],activities:CrmActivite[]=[];
 let failed=false;
 for(let from=0;from<10000;from+=500){const {data,error}=await s.from("crm_prospects").select("*").eq("entreprise_id",p.entreprise_id).order("id").range(from,from+499);if(error||!data){failed=true;break;}prospects.push(...data);if(data.length<500)break;if(from===9500)failed=true;}
 for(let from=0;from<20000;from+=500){const {data,error}=await s.from("crm_activites").select("*").eq("entreprise_id",p.entreprise_id).order("id").range(from,from+499);if(error||!data){failed=true;break;}activities.push(...data);if(data.length<500)break;if(from===19500)failed=true;}
 if(failed)return <main style={{padding:32}}><h1>CRM · Prospection</h1><p role="alert">Les données sont indisponibles ou incomplètes. Veuillez réessayer.</p></main>;
 return <CrmPreview tenant={p.entreprise_id} initialProspects={prospects} initialActivities={activities} initialView={searchParams.vue}/>;
}