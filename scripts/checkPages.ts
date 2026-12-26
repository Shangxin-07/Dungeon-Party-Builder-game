/** Smoke test the deployed app in a disposable profile after the Pages run finishes. */
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {GAME_VERSION} from "../src/version";

const commit=process.argv[2]??execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
assert.match(commit,/^[0-9a-f]{7,40}$/);
const version=process.argv[3]??GAME_VERSION;
const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
try{
  const page=await browser.newPage();
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  const url="https://shangxin-07.github.io/Dungeon-Party-Builder-game/";
  const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  assert.ok(response?.ok(),"Could not load "+url);
  await page.locator(".townbar").waitFor();
  const label=page.locator(".masthead .version");
  assert.equal(await label.textContent(),"("+version+")");
  assert.equal(await label.getAttribute("title"),"Build "+commit.slice(0,7));
  assert.deepEqual(errors,[]);
  console.log(url,version,commit.slice(0,7),"camp loaded");
}finally{
  await browser.close();
}
