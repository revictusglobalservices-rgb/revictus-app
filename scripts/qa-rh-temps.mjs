import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({headless:true}),base=process.env.QA_BASE_URL??"http://127.0.0.1:3100";
let passed=0;
try{
 for(const theme of ["light","dark"])for(const width of [1440,768,390,320]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,deviceScaleFactor:1,hasTouch:width<901});
  const page=await context.newPage();
  const go=async url=>{const r=await page.goto(base+url);assert.equal(r.status(),200);await page.locator("main h1").waitFor();await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Débordement "+url);};
  await go("/demo-rh?vue=planning");
  if(theme==="dark"){await page.locator(".rev-theme-toggle").click();await page.waitForFunction(()=>document.documentElement.dataset.theme==="dark")}
  await page.getByRole("button",{name:"Mois",exact:true}).click();
  assert.ok(await page.locator(".rh-calendar th").count()>30);
  await page.getByRole("button",{name:"Semaine",exact:true}).click();
  await page.getByRole("button",{name:"Ajouter Ricardo 2026-12-05",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"Modifier un créneau"});
  assert.ok(await dialog.isVisible());
  await dialog.getByLabel("Objectif (minutes)").fill("240");
  await dialog.getByRole("button",{name:"Enregistrer",exact:true}).click();
  assert.ok(await page.getByRole("button",{name:"Ricardo 2026-12-05 travail",exact:true}).isVisible());
  await go("/demo-rh?role=collaborateur");
  const original=await page.locator(".rh-timer").innerText();
  await page.getByRole("button",{name:/Signaler un oubli/}).click();
  const report=page.getByRole("dialog",{name:"Signaler un oubli"});
  await report.getByLabel("Type d’oubli").selectOption("Départ oublié");
  await report.getByLabel("Heure estimée").fill("14:40");
  await report.getByRole("button",{name:"Envoyer au manager"}).click();
  assert.equal(await page.locator(".rh-timer").innerText(),original,"Le signalement ne modifie pas les heures");
  assert.ok(await page.getByText("En attente",{exact:true}).isVisible());
  assert.equal(await page.getByRole("button",{name:"Corriger",exact:true}).count(),0);
  await go("/demo-rh?vue=suivi");
  await page.getByRole("button",{name:/Signalements \(/}).click();
  let larissa=page.locator(".rh-record").filter({hasText:"Larissa"});
  await larissa.getByRole("button",{name:"Traiter"}).click();
  const correction=page.getByRole("dialog",{name:"Régulariser le pointage"});
  await correction.getByRole("button",{name:"Valider et passer Online"}).click();
  assert.ok(await larissa.getByText("Validé",{exact:true}).isVisible());
  let ricardo=page.locator(".rh-record").filter({hasText:"Ricardo"});
  await ricardo.getByRole("button",{name:"Traiter"}).click();
  await correction.getByLabel("Motif obligatoire").fill("Départ confirmé dans la simulation");
  await correction.getByRole("button",{name:"Valider",exact:true}).click();
  assert.ok(await ricardo.getByText("Validé",{exact:true}).isVisible());
  await page.getByRole("button",{name:"Présence en direct"}).click();
  assert.ok(await page.locator(".rh-record").filter({hasText:"Larissa"}).getByText("Online",{exact:true}).isVisible());
  assert.ok(await page.locator(".rh-record").filter({hasText:"Ricardo"}).getByText("Offline",{exact:true}).isVisible());
  await page.getByRole("button",{name:"Historique",exact:true}).click();
  assert.ok(await page.getByText("Historique des interventions",{exact:true}).isVisible());
  assert.ok(await page.locator(".rh-history").count()>=2);
  await go("/demo-rh?role=collaborateur");
  assert.ok(await page.getByText("Validé",{exact:true}).isVisible());
  assert.ok(await page.getByText("Offline",{exact:true}).isVisible());
  console.log("PASS RH",theme,width);passed++;await context.close();
 }
}finally{await browser.close()}
console.log("RH parcours réussis",passed);
