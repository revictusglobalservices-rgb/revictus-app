import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import CrmPreview from "@/components/CrmPreview";
export const dynamic="force-dynamic";
export default async function Page(){
 const s=createClient(),{data:{user}}=await s.auth.getUser();
 if(!user)redirect("/login");
 const {data:p}=await s.from("utilisateurs").select("role,statut,deleted_at").eq("id",user.id).single();
 if(!p||p.role!=="admin"||p.statut!=="actif"||p.deleted_at)redirect("/dashboard");
 if(process.env.VERCEL_ENV==="production")return <main style={{padding:32}}>CRM en préparation — aucune donnée commerciale enregistrée.</main>;
 return <CrmPreview/>;
}