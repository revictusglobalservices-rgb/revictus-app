// Disposition partagée des pages applicatives (groupe de routes (app) —
// n'affecte pas les URLs, voir doc Next.js). Ajouté le 29/08/2026 pour la
// refonte visuelle (maquette fournie par Angelo) : barre latérale de
// navigation + en-tête léger, sans toucher au contenu ni aux données des
// pages existantes. Le profil (nom, rôle) est lu une fois ici pour la
// sidebar ; chaque page continue de faire ses propres requêtes pour ses
// données métier, inchangées.
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import ProfileMenu from "@/components/ProfileMenu";
import Sidebar from "@/components/Sidebar";
import ResponsiveShell from "@/components/ResponsiveShell";
import NotificationsBell from "@/components/NotificationsBell";
import CrmRappel from "@/components/CrmRappel";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profil } = await supabase.from("utilisateurs").select("nom, role, statut, deleted_at, photo_url").eq("id", user.id).single();
  if (!profil || profil.deleted_at || profil.statut==="suspendu" || profil.statut==="archive") redirect("/login");

  return <ResponsiveShell sidebar={<Sidebar role={profil.role}/>} actions={<>{profil.role==="admin"&&profil.statut==="actif"&&process.env.VERCEL_ENV==="production"&&<CrmRappel/>}<NotificationsBell currentUserId={user.id}/><ProfileMenu nom={profil.nom} photo={profil.photo_url} currentUserId={profil.statut==="actif"?user.id:undefined} readOnly={process.env.VERCEL_ENV==="preview"}/></>} quick={[{href:"/accueil",label:"Accueil",icon:"home"},{href:"/pointage",label:profil.role==="collaborateur"?"Mes horaires":"Suivi du temps",icon:"time"},{href:"/kanban",label:"Kanban",icon:"board"},...(profil.role==="admin"?[{href:"/manager/reporting",label:"Reporting",icon:"report" as const}]:[])]}>{children}</ResponsiveShell>;
}