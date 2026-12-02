import {notFound} from "next/navigation";
import DemoShell from "@/components/DemoShell";
import RhTempsDemo from "@/components/RhTempsDemo";
export const dynamic="force-dynamic";
export default function Page({searchParams}:{searchParams:{vue?:string;role?:string}}){
 if(process.env.VERCEL_ENV!=="preview")notFound();
 const role=searchParams.role==="collaborateur"?"collaborateur":"admin";
 return <DemoShell role={role} mobileQa><RhTempsDemo role={role} view={searchParams.vue==="planning"?"planning":role==="collaborateur"?"horaires":"suivi"}/></DemoShell>;
}