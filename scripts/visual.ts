/// <reference lib="dom" />
import assert from "node:assert/strict";
import type { Page } from "playwright-core";

function luminance(rgb:string){
  const values=rgb.match(/[\d.]+/g)!.slice(0,3).map(n=>{
    const v=Number(n)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  });
  return values[0]!*.2126+values[1]!*.7152+values[2]!*.0722;
}

/** Evaluate the actual text and surface colours in Chromium, including both
 * ends of the letter gradient. No player data leaves the isolated profile. */
export async function checkVisuals(page:Page){
  const pairs=await page.evaluate(()=>{
    const checks:[string,string,string][]=[];
    for(const selector of [".wall-gap",".wall-damage",".wall-source strong",".wall-actions button",".wall-watch summary",
      ".crew-heading strong",".crew-check",".crew-link",".crew-status",".crew-mix :is(.warn,.muted)",
      ".portraits .creed",".letter-head strong",".letter-date",".letter-subject"]){
      const elements=document.querySelectorAll(selector);
      if(!elements.length)throw new Error("Missing visual fixture "+selector);
      elements.forEach(el=>{
        let surface:Element=el;
        while(getComputedStyle(surface).backgroundColor==="rgba(0, 0, 0, 0)" &&
              getComputedStyle(surface).backgroundImage==="none" && surface.parentElement)surface=surface.parentElement;
        const style=getComputedStyle(surface);
        const bg=style.backgroundImage.match(/rgb\([^)]+\)/g)??[style.backgroundColor];
        const ink=getComputedStyle(el).color;
        for(const color of bg){
          checks.push([selector,ink,color]);
        }
      });
    }
    return checks;
  });
  const ratios=pairs.map(([selector,foreground,background])=>{
    const ink=luminance(foreground),paper=luminance(background);
    return [selector,(Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)] as const;
  });
  for(const [selector,ratio] of ratios)assert.ok(ratio>=4.5,selector+" contrast "+ratio);
  console.log("Minimum sampled contrast "+Math.min(...ratios.map(r=>r[1])).toFixed(2)+":1");

  for(const [width,height,scale] of [[320,640,200],[390,844,100],[1366,768,100],[3840,2160,150]] as const){
    await page.setViewportSize({width,height});
    await page.evaluate(n=>{document.documentElement.style.fontSize=n+"%";},scale);
    const failures=await page.evaluate(()=>{
      const all=Array.from(document.querySelectorAll(".wall-watch,.wall-brief,.wall-actions button,.wall-forces,.letter,.filed-crews button,.desk-actions button,.living-town"));
      return all.filter(el=>el.scrollWidth>el.clientWidth+1||el.getBoundingClientRect().height<44&&el.matches("button"))
        .map(e=>e.className);
    });
    assert.deepEqual(failures,[],"Siege, crew and letter at "+width+" / "+scale+"%");
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{document.documentElement.style.fontSize="100%";});
  const brace=page.locator(".wall-actions button").first();
  await brace.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.ok(await brace.evaluate(el=>el.matches(":focus-visible")&&parseFloat(getComputedStyle(el).outlineWidth)>=3));
  const margin=page.locator(".wall-gap");
  assert.equal(await margin.innerText(),"9 short");
  await page.keyboard.press("Enter");
  await page.locator(".wall-gap:focus").waitFor();
  assert.equal(await margin.innerText(),"4 short");
  assert.equal(await page.locator(".wall-damage").count(),0);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.locator(".wall-gap:focus").waitFor();
  assert.equal(await margin.innerText(),"2 spare");
  assert.equal(await page.locator(".wall-actions button").count(),0);
  console.log("Siege preparation, focus, contrast and touch checks passed");
}
