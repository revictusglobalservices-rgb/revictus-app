import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import AppLauncher from "@/components/AppLauncher";
export const dynamic="force-dynamic";
export default async function Page(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");const {data:p}=await s.from("utilisateurs").select("nom,role,statut,deleted_at").eq("id",user.id).single();if(!p||p.deleted_at||p.statut==="suspendu"||p.statut==="archive")redirect("/login");return <AppLauncher nom={p.nom} role={p.role}/>;}