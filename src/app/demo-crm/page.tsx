import {notFound} from "next/navigation";
import CrmPreview from "@/components/CrmPreview";
import DemoShell from "@/components/DemoShell";
export const dynamic="force-dynamic";
export default function Page({searchParams}:{searchParams:{vue?:string}}){if(process.env.VERCEL_ENV!=="preview")notFound();return <DemoShell><CrmPreview key={searchParams.vue??"ensemble"} initialView={searchParams.vue}/></DemoShell>}