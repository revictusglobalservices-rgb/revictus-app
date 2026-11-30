import { redirect } from "next/navigation";
import { administration, moduleActif } from "@/lib/collaborateursAdmin";
import CollaborateursPanel from "@/components/CollaborateursPanel";

export const dynamic = "force-dynamic";
export default async function Page(){
  if(!moduleActif()) return <main style={{padding:32}}><h1>Collaborateurs</h1><p>Module en préparation. Les invitations sont désactivées dans cet environnement.</p></main>;
  const admin=await administration();
  if(!admin) redirect("/");
  const {data,error}=await admin.service.from("utilisateurs").select("id,nom,email,role,manager_id,statut,mode_pointage,objectif_minutes,flexible_depuis,photo_url").eq("entreprise_id",admin.profil.entreprise_id).is("deleted_at",null).order("nom");
  if(error) return <main style={{padding:32}}><h1>Collaborateurs</h1><p>Impossible de charger les membres de l’équipe.</p></main>;
  const ids=(data??[]).map(m=>m.id);
  const {data:objectifs,error:objError}=ids.length?await admin.service.from("objectifs_horaires").select("*").in("utilisateur_id",ids).order("date_effet",{ascending:false}):{data:[],error:null};
  if(objError)return <main style={{padding:32}}><h1>Collaborateurs</h1><p>Impossible de charger les objectifs horaires.</p></main>;
  return <><div style={{padding:"18px 24px 0"}}><a href="/manager/paie?vue=statuts" style={{color:"var(--navy)",fontWeight:600}}>Gérer les statuts contractuels : CDI / indépendant →</a></div><CollaborateursPanel objectifs={objectifs??[]} membres={data??[]} statutsActifs={process.env.REVICTUS_STATUTS_ENABLED==="true"}/></>;
}
