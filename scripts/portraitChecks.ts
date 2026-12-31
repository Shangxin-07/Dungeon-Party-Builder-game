import assert from "node:assert/strict";
import type {Page} from "playwright-core";

export async function portraitChecks(page:Page,save:string){
  await page.evaluate(raw=>{
    localStorage.setItem("dpb-slot-1",raw);
    localStorage.setItem("dpb-slot-2","unreadable");
    localStorage.setItem("dpb-active-slot","1");
  },save);
  const storage=()=>page.evaluate(()=>JSON.stringify({...localStorage}));
  const before=await storage();
  await page.goto("http://game.test/?playtest=portraits");
  const book=page.locator(".portrait-book");
  await book.waitFor();
  const guild=book.getByRole("combobox",{name:"Guild",exact:true});
  assert.equal(await guild.inputValue(),"1");
  assert.equal(await guild.locator("option").count(),2);
  const layers=()=>book.locator(".portrait").evaluateAll(faces=>faces.map(face=>
    [...face.querySelectorAll<HTMLElement>(".face-part")].map(p=>[p.dataset.layer,p.style.backgroundPosition,
      p.style.clipPath,p.style.filter,p.style.left,p.style.top,p.style.width,p.style.height])));
  const original=await layers();
  assert.equal(original.length,7);
  for(const face of original)assert.deepEqual(face,original[0]);
  const preview=book.getByRole("combobox",{name:"Preview alignment"});
  for(const id of ["evil","good","neutral"]){
    await preview.selectOption(id);
    assert.equal(await book.locator(".insignia."+id).count(),4);
    assert.deepEqual(await layers(),original);
  }
  await book.getByLabel("Equipment").uncheck();
  assert.equal(await book.locator(".kit-rail,.portrait-kit").count(),0);
  await book.getByLabel("Equipment").check();
  await book.getByLabel("Greyscale").check();
  await book.locator(".monochrome").waitFor();
  const hero=book.getByRole("combobox",{name:"Hero",exact:true});
  await hero.selectOption({index:1});
  assert.equal(await preview.inputValue(),"");
  assert.equal(await book.locator("aside h2").innerText(),await hero.locator("option:checked").innerText());
  await guild.selectOption("0");
  assert.equal(await book.locator("aside h2").innerText(),"Esme");
  const esme=await layers();
  assert.ok(esme[0]?.some(part=>part[0]==="beards"&&part[3]?.includes("hue-rotate")));
  await hero.selectOption("study15");
  assert.notDeepEqual(await layers(),esme);
  for(const [width,height,scale] of [[320,640,100],[390,844,100],[1366,768,100],[1366,768,200],[2560,1440,100],[3840,2160,100]] as const){
    await page.setViewportSize({width,height});
    await page.evaluate(s=>document.documentElement.style.fontSize=s+"%",scale);
    const overflow=await book.evaluate(el=>[el,...el.querySelectorAll(".study-controls,.portrait-pair,.study-sheet,.kit-rail,aside")]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
    assert.deepEqual(overflow,[],"Portrait layout at "+width+" / "+scale+"%");
    const widths=await book.locator(".portrait-pair .portrait").evaluateAll(nodes=>nodes.map(e=>Math.round(e.getBoundingClientRect().width)));
    const small=Math.round(Math.min(120,Math.max(48,width*.04)));
    const dialogue=width<1200||scale===200?64:height<=820?76:96;
    assert.deepEqual(widths,[small,small,small,small,dialogue,dialogue]);
  }
  const gallery=book.locator(".face-gallery");
  await gallery.locator("summary").click();
  const heads=gallery.locator("[data-face]");
  await heads.first().waitFor();
  assert.equal(await heads.count(),96);
  const background=gallery.getByRole("combobox",{name:"Background",exact:true});
  const colours=()=>gallery.locator(".portrait").evaluateAll(nodes=>[...new Set(nodes.map(n=>getComputedStyle(n).backgroundColor))]);
  const normal=await colours();
  for(const [value,colour] of [["lime","rgb(192, 255, 0)"],["pink","rgb(255, 0, 183)"]] as const){
    await background.selectOption(value);
    assert.deepEqual(await colours(),[colour]);
  }
  await background.selectOption("normal");
  assert.deepEqual(await colours(),normal);
  await gallery.getByRole("slider").fill("1");
  await gallery.locator('[data-age="0"]').first().waitFor();
  assert.equal(await gallery.locator('[data-layer="beards"]').count(),0);
  for(const [age,cut] of [["3","crop"],["6","crop"],["8","growing"]] as const){
    await gallery.getByRole("slider").fill(age);
    const hair=gallery.locator('[data-cut="'+cut+'"]');
    await hair.first().waitFor();
    assert.equal(await hair.count(),96);
    assert.equal(await gallery.locator('[data-layer="fringe"]').count(),0);
  }
  await gallery.getByRole("slider").fill("9");
  await gallery.locator('[data-layer="fringe"]').first().waitFor();
  assert.equal(await gallery.locator('[data-layer="roots"]').count(),12);
  assert.equal(await gallery.locator("[data-cut]").count(),0);
  await gallery.getByRole("slider").fill("90");
  await gallery.locator('[data-age="10"]').first().waitFor();
  await gallery.getByRole("combobox",{name:"Kit",exact:true}).selectOption("fighter");
  await gallery.locator('[data-layer="hats"]').first().waitFor();
  await gallery.locator("summary").click();
  assert.equal(await storage(),before);
  console.log("Portrait layers, alignment, equipment, scale and read-only slots passed");
}
