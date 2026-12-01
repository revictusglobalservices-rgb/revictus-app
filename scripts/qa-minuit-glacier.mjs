import { chromium } from "playwright";
import assert from "node:assert/strict";
const base=process.env.QA_BASE_URL??"http://127.0.0.1:3100";
const routes=[
 ["/demo-accueil","Bonjour"],["/demo-accueil?role=collaborateur","Bonjour"],["/demo-mobile","Tableau de bord"],
 ["/demo-mobile?vue=collaborateurs","Collaborateurs"],["/demo-mobile?vue=horaires","Mes horaires"],["/demo-mobile?vue=horaires-fixe","Mes horaires"],["/demo-mobile?vue=kanban","Kanban"],
 ...["prospects","pipeline","activites","relances","statistiques"].map(v=>["/demo-crm?vue="+v,"CRM"]),
 ...["contrats","echeances","facturation","revenus"].map(v=>["/demo-contrats?vue="+v,"Contrats"]),
 ...["ensemble","commercial","finance","rh","operations","rentabilite"].map(v=>["/demo-reporting?vue="+v,"Reporting"])
];
const browser=await chromium.launch({headless:true});
const failures=[];let passed=0;
try{
 for(const theme of ["light","dark"]) for(const width of [1440,768,390,320]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,deviceScaleFactor:1,hasTouch:width<901});
  const page=await context.newPage();
  await page.goto(base+"/demo-accueil");
  const toggle=page.locator(".rev-theme-toggle");await toggle.waitFor();
  if(theme==="dark")await toggle.click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  await page.reload();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  for(const [route,heading] of routes){
   try{
    const res=await page.goto(base+route,{waitUntil:"domcontentloaded",timeout:30000});
    assert.equal(res?.status(),200);
    const h=page.locator("main h1").first();await h.waitFor({state:"visible"});
    assert.match(await h.innerText(),new RegExp(heading,"i"));
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator("html").getAttribute("data-theme"),theme);
    const bg=await page.locator("body").evaluate(e=>getComputedStyle(e).backgroundColor);
    assert.equal(bg,theme==="dark"?"rgb(13, 32, 44)":"rgb(237, 245, 247)");
    if(theme==="dark"){const whiteCards=await page.locator(".card,.card-2,.rev-topbar,.rev-quick-nav,.rev-app-tile").evaluateAll(els=>els.filter(e=>getComputedStyle(e).backgroundColor==="rgb(255, 255, 255)").length);assert.equal(whiteCards,0,"surface blanche dans le thème sombre");}
    if(route.startsWith("/demo-accueil")){assert.equal(await page.locator(".rev-launcher-logo").count(),0);assert.equal(await page.locator(".rev-profile-trigger .rev-avatar-placeholder").count(),1);assert.equal(await page.locator(".rev-theme-toggle").innerText(),"");assert.equal(await page.locator(".rev-sidebar-profile").count(),0);const profile=page.locator(".rev-profile-trigger");await profile.click();assert.ok(await page.getByRole("button",{name:"Déconnexion",exact:true}).isVisible());assert.ok(await page.getByRole("button",{name:"Déconnexion",exact:true}).isDisabled());assert.ok(await page.getByText("Pointage rapide →",{exact:true}).isVisible());const rect=await page.locator(".rev-profile-menu").boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width+1,"menu profil déborde");await page.keyboard.press("Escape");assert.equal(await page.locator(".rev-profile-menu").count(),0);assert.equal(await page.locator(".rev-sidebar-logo").evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0)");const tiles=page.locator(".rev-app-tile");assert.equal(await tiles.count(),route.includes("collaborateur")?3:8);assert.equal(await tiles.first().locator(".rev-app-icon svg").count(),1);const gradients=await tiles.locator(".rev-app-icon").evaluateAll(els=>els.map(e=>getComputedStyle(e).backgroundImage));assert.ok(gradients.every(g=>g.includes("linear-gradient")));assert.equal(new Set(gradients).size,gradients.length,"Chaque application a son propre dégradé");}

    const geometry=await page.evaluate(()=>{
     const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
     const icons=[...document.querySelectorAll(".rev-quick-nav svg")].filter(visible);
     const labels=[...document.querySelectorAll(".rev-quick-nav span")].filter(visible);
     const row=document.querySelector(".rev-mobile-records tbody tr");
     const name=document.querySelector(".rev-record-name");
     const kpi=document.querySelector(".rev-kpi-card");
     return {viewport:innerWidth,docWidth:document.documentElement.scrollWidth,icons:icons.map(x=>Math.round(x.getBoundingClientRect().top)),labelOffset:labels.map((x,i)=>Math.abs((x.getBoundingClientRect().left+x.getBoundingClientRect().right)/2-(icons[i].getBoundingClientRect().left+icons[i].getBoundingClientRect().right)/2)),row:row?getComputedStyle(row).display:null,nameWidth:name?name.getBoundingClientRect().width:null,primary:getComputedStyle(document.documentElement).getPropertyValue("--primary").trim().toUpperCase(),sidebar:getComputedStyle(document.documentElement).getPropertyValue("--sidebar-bg").trim().toUpperCase(),font:getComputedStyle(document.body).fontFamily,kpi:kpi?getComputedStyle(kpi).backgroundColor:null};
    });
    assert.equal(geometry.primary,"#287E98");assert.equal(geometry.sidebar,"#102C3B");
    assert.match(geometry.font,/Inter/i);
    assert.ok(geometry.docWidth<=geometry.viewport+2, "débordement global "+JSON.stringify(geometry));
    if(width<=900){
     assert.ok(geometry.icons.length>=4,"Navigation mobile absente");assert.ok(Math.max(...geometry.icons)-Math.min(...geometry.icons)<=1,"Icônes non alignées");assert.ok(geometry.labelOffset.every(x=>x<2),"Libellés non centrés");
     if(route.includes("collaborateurs")){assert.equal(geometry.row,"grid");assert.ok(geometry.nameWidth>100,"Nom compressé");}
    }else if(route.includes("collaborateurs"))assert.equal(geometry.row,"table-row");
    if(route.includes("collaborateurs")){const menu=page.locator(".rev-record-menu summary").first();await menu.click();assert.ok(await page.getByRole("button",{name:"Modifier",exact:true}).first().isVisible());assert.ok(await page.getByRole("button",{name:"Modifier",exact:true}).first().isDisabled());}
    if(route.includes("role=collaborateur")){assert.ok(await page.getByText("Ma journée",{exact:true}).isVisible());assert.equal(await page.locator(".rev-module-nav").getByText("CRM",{exact:true}).count(),0);}
    if(route.includes("vue=horaires")&&!route.includes("fixe"))assert.ok(await page.getByRole("button",{name:/Arrêter le travail/}).isDisabled());
    if(route==="/demo-accueil"&&width<=900){await page.locator(".rev-quick-nav button").click();assert.ok(await page.locator(".rev-sidebar-frame").isVisible());await page.locator(".rev-drawer-close").click();assert.equal(await page.locator(".rev-sidebar-frame").isVisible(),false)}
    if(route==="/demo-accueil"&&width>900){await page.locator(".rev-desktop-menu").click();assert.equal(await page.locator(".rev-sidebar-frame").isVisible(),false);await page.locator(".rev-desktop-menu").click();assert.ok(await page.locator(".rev-sidebar-frame").isVisible());}
    passed++;console.log("PASS",theme,width,route);
   }catch(e){failures.push({theme,width,route,error:String(e.message).slice(0,350)});console.error("FAIL",theme,width,route,String(e.message).slice(0,350));}
  }await context.close();
 }
}finally{await browser.close()}
console.log(JSON.stringify({passed,failed:failures.length,failures},null,2));
if(failures.length)process.exitCode=1;
