import {notFound} from "next/navigation";
import DemoShell from "@/components/DemoShell";
import AppLauncher from "@/components/AppLauncher";
export const dynamic="force-dynamic";
export default function Page(){if(process.env.VERCEL_ENV!=="preview")notFound();return <DemoShell><AppLauncher nom="Angelo" role="admin" demo/></DemoShell>;}