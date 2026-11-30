import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
export default async function Home(){const s=createClient(),{data:{user}}=await s.auth.getUser();if(!user)redirect("/login");redirect("/accueil");}