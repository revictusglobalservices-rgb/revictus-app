import {notFound} from "next/navigation";
import DemoShell from "@/components/DemoShell";
import AppLauncher from "@/components/AppLauncher";
export const dynamic="force-dynamic";
export default function Page({searchParams}:{searchParams:{role?:string}}){if(process.env.VERCEL_ENV!=="preview")notFound();const role=searchParams.role==="collaborateur"?"collaborateur":"admin";return <DemoShell role={role} mobileQa={role==="collaborateur"}><AppLauncher nom={role==="collaborateur"?"Collaborateur exemple":"Angelo"} role={role} demo/></DemoShell>;}