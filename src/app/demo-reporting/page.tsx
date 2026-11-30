import {notFound} from "next/navigation";
import ReportingView from "@/components/ReportingView";
import {demoReport} from "@/lib/reportingDemo";
import DemoShell from "@/components/DemoShell";
export const dynamic="force-dynamic";
export default function Page({searchParams}:{searchParams:{mois?:string;client?:string;membre?:string;vue?:string}}){if(process.env.VERCEL_ENV!=="preview")notFound();const month=searchParams.mois&&/^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.mois)?searchParams.mois:"2026-11";return <DemoShell><ReportingView key={searchParams.vue??"ensemble"} model={demoReport(month,searchParams.client,searchParams.membre)} initial={searchParams.vue}/></DemoShell>}