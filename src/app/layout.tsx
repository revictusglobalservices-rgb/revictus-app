import type { Metadata } from "next";
import "./globals.css";
import { Inter } from "next/font/google";
const inter=Inter({subsets:["latin"],display:"swap",variable:"--font-inter"});

export const metadata: Metadata = {
  title: "Revictus",
  description: "Gestion des collaborateurs, tâches et temps — suivi opérationnel en temps réel.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={inter.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:`try{document.documentElement.dataset.theme=localStorage.getItem("revictus.theme")==="dark"?"dark":"light"}catch{document.documentElement.dataset.theme="light"}`}}/></head>
      <body>{children}</body>
    </html>
  );
}
