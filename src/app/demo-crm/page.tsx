import {notFound} from "next/navigation";
import CrmPreview from "@/components/CrmPreview";
export const dynamic="force-dynamic";
export default function Page(){
 if(process.env.VERCEL_ENV!=="preview")notFound();
 return <div style={{display:"flex",minHeight:"100vh",background:"var(--app-bg)"}}><aside style={{width:170,background:"var(--sidebar-bg)",color:"white",padding:"24px 16px",flexShrink:0}}><strong>Revictus</strong><p style={{marginTop:32,padding:12,background:"#243248",borderRadius:8}}>CRM · Prospection</p><small>Version de test</small></aside><div style={{flex:1,minWidth:0}}><CrmPreview/></div></div>;
}