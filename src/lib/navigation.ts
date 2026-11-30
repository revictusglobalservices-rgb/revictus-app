import type {RoleUtilisateur} from "@/types/database";
export type ModuleIcon="dashboard"|"crm"|"sales"|"contracts"|"finance"|"people"|"operations"|"report";
export type NavLink={label:string;href:string};
export type NavModule={id:string;label:string;description:string;icon:ModuleIcon;color:string;href:string;children:NavLink[]};
const links=(base:string,items:[string,string][]):NavLink[]=>items.map(([label,view])=>({label,href:base+"?vue="+view}));
export function modulesFor(role:RoleUtilisateur,demo=false):NavModule[]{
 const admin=role==="admin",manager=role!=="collaborateur";
 const dashboard=demo?"/demo-mobile":manager?"/manager":"/dashboard";
 const base= (id:string,label:string,description:string,icon:ModuleIcon,color:string,href:string,children:NavLink[]=[]):NavModule=>({id,label,description,icon,color,href,children});
 const crm=demo?"/demo-crm":"/manager/crm",contracts=demo?"/demo-contrats":"/manager/contrats",report=demo?"/demo-reporting":"/manager/reporting";
 const result=[base("dashboard","Tableau de bord","Présence, priorités et alertes", "dashboard","#3d6187",dashboard)];
 if(admin)result.push(
 base("crm","CRM","Prospects, opportunités et relances","crm","#527b8b",crm,links(crm,[["Vue d’ensemble","ensemble"],["Prospects","prospects"],["Pipeline","pipeline"],["Activités","activites"],["Relances","relances"],["Statistiques","statistiques"]])),
 base("sales","Ventes","Clients, devis, factures et règlements","sales","#69856d",demo?report+"?vue=commercial":"/manager/commercial",demo?[{label:"Aperçu commercial",href:report+"?vue=commercial"},{label:"Contrats clients",href:contracts+"?vue=contrats"}]:links("/manager/commercial",[["Vue d’ensemble","ensemble"],["Clients","clients"],["Devis","devis"],["Factures","factures"],["Avoirs","avoirs"],["Règlements","reglements"],["Facturation récurrente","recurrente"],["Paramètres","parametres"]])),
 base("contracts","Contrats","Prestations, échéances et documents","contracts","#82809b",contracts,links(contracts,[["Liste des contrats","contrats"],["Échéances","echeances"],["Facturation","facturation"],["Revenus récurrents","revenus"]])),
 base("finance","Comptabilité & finance","Journaux, trésorerie, rentabilité","finance","#647e96",demo?report+"?vue=finance":"/manager/finance",demo?[{label:"Aperçu financier",href:report+"?vue=finance"},{label:"Rentabilité",href:report+"?vue=rentabilite"}]:[...links("/manager/finance",[["Vue d’ensemble","ensemble"],["Journaux","journal"],["Écritures à valider","propositions"],["Plan comptable","comptes"],["Balance","balance"],["Grand livre","grandlivre"],["Banques & caisse","banques"],["Charges","charges"]]),{label:"Trésorerie prévisionnelle",href:"/manager/finance/previsions"},{label:"Rentabilité",href:"/manager/finance/rentabilite"}])
 );
 result.push(base("rh","RH & temps","Collaborateurs, pointage et planning","people","#b18a60",demo?report+"?vue=rh":"/pointage",demo?[{label:"Aperçu RH",href:report+"?vue=rh"}]:[...(admin?[{label:"Collaborateurs",href:"/manager/collaborateurs"}]:[]),{label:"Suivi du temps",href:"/pointage"},{label:role==="collaborateur"?"Planning":"Mon planning",href:"/planning"},...(manager?[{label:"Planning équipe",href:"/manager/planning"}]:[]),{label:"Congés & absences",href:"/conges"},...(manager?[{label:"Congés équipe",href:"/manager/conges"}]:[]),{label:"Corrections",href:"/corrections"},...(admin?[{label:"Paie & rémunérations",href:"/manager/paie"},{label:"Règlements de paie",href:"/manager/paie/reglements"}]:[])]),
 base("operations","Opérations","Tâches et qualité de service","operations","#618394",demo?report+"?vue=operations":"/kanban",demo?[{label:"Aperçu opérationnel",href:report+"?vue=operations"}]:[{label:"Kanban",href:"/kanban"},{label:"Rapports & qualité",href:"/rapports"},...(manager?[{label:"Performances",href:"/manager/performances"}]:[]),{label:"Boîte à idées",href:"/idees"}]));
 if(admin)result.push(base("report","Reporting","Indicateurs et pilotage global","report","#536d9a",report,links(report,[["Vue d’ensemble","ensemble"],["Commercial","commercial"],["Finance","finance"],["RH","rh"],["Opérations","operations"],["Rentabilité","rentabilite"]])));
 return result;
}