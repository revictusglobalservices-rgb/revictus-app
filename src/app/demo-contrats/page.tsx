import {notFound} from "next/navigation";
import Contracts from "@/components/Contracts";
import DemoShell from "@/components/DemoShell";
export const dynamic="force-dynamic";
export default function Page({searchParams}:{searchParams:{vide?:string;vue?:string}}){if(process.env.VERCEL_ENV!=="preview")notFound();return <DemoShell><Contracts key={(searchParams.vide??"demo")+(searchParams.vue??"contrats")} initialView={searchParams.vue} {...(searchParams.vide==="1"?{clients:[],contracts:[],documents:[]}: {})}/></DemoShell>}