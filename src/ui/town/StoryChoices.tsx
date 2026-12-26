import { heirlooms } from "../../content/heirlooms";
import type { Hero } from "../../sim/hero";
import { awaySet, type TownState } from "../../sim/town";
import { tribute, tributeQuest, type Tribute } from "../../sim/town/legacy";
import { projectTerms } from "../../sim/town/leadership";
import { opinion } from "../../sim/town/loyalty";
import { choices } from "../../sim/town/routes";
import { chapterChoice, decideStory, nextFloor, tales, type Thread } from "../../sim/town/stories";
import { ix } from "../game";
import type { Act } from "./shared";

export function StoryChoices({town,hero,thread:q,act}:{town:TownState;hero:Hero;thread:Thread;act:Act}){
  if(awaySet(town).has(hero.id))return <p>Decide when {hero.name} returns.</p>;
  const a=tales[q.key];
  const score=opinion(town,hero.id).score;
  const trust=(amount:number)=>"Trust "+score+" → "+Math.min(10,score+amount);
  if(q.chapter==="lead"||q.stage==="offer"){
    const map=q.chapter==="lead";
    const floor=map?nextFloor(q):a.floor;
    return <div className="story-choices">
      <p>Complete a normal delve with {hero.name} to floor {floor} or deeper without retreating.
        {floor>town.dungeon.floors.length?" You can take the lead now and wait for that floor to open.":""} No one leaves yet.</p>
      {map?<button className="btn" onClick={()=>act(t=>chapterChoice(ix,t,q.who,"follow"))}>Follow map · floor {floor}</button>:<>
        <p>The approach changes how {hero.name} finds the clue and tells the story. All five are free and offer the same rewards.</p>
        {choices(q.key,hero).map((path,i)=><div className="story-route" key={path.action}>
          <button className="btn" onClick={()=>act(t=>decideStory(ix,t,q.who,"accept",i))}>{path.action}</button>
          <details><summary>Preview clue</summary>{path.discovery}</details>
        </div>)}
      </>}
    </div>;
  }
  if(q.chapter==="found"){
    const [name,stat,,gift]=heirlooms[q.key];
    const {gold,morale,item,amount}=projectTerms(q.key);
    return <div className="story-choices">
      <button className="btn" onClick={()=>act(t=>chapterChoice(ix,t,q.who,"keep"))}>
        <strong>Keep {name}</strong>Store as an offhand item · +2 {stat}, +1 evasion when equipped
      </button>
      <button className="btn" disabled={town.gold<gold} onClick={()=>act(t=>chapterChoice(ix,t,q.who,"give"))}>
        <strong>{gift}{gold?" · "+gold+" gold":""}</strong>+{morale} morale at home · {trust(2)}
        {!town.leadership?.projects?.includes(q.key)&&" · +"+amount+" "+ix.item(item).name+" and happier recruits"}
      </button>
      {town.gold<gold&&<p className="warn">Short of {gold-town.gold} gold.</p>}
    </div>;
  }
  if(q.stage!=="found")return null;
  return <div className="story-choices">
    <p>Either choice · {trust(1)}</p>
    <button className="btn" onClick={()=>act(t=>decideStory(ix,t,q.who,"keep"))}>
      <strong>{a.keep}</strong>{a.reward} · {hero.name} gains +2 {a.stat}. The next map leads two floors deeper.
    </button>
    <button className="btn" onClick={()=>act(t=>decideStory(ix,t,q.who,"share"))}>
      <strong>{a.share}</strong>+6 morale at home. The next map leads one floor deeper.
    </button>
  </div>;
}

export function TributeChoices({town,v,act}:{town:TownState;v:Tribute;act:Act}){
  const q=tributeQuest(town,v);
  return <div className="story-choices">
    <button className="btn" onClick={()=>act(t=>tribute(ix,t,v.id,"honour"))}>Hold a wake · +3 morale at home</button>
    <button className="btn" onClick={()=>act(t=>tribute(ix,t,v.id,"avenge"))}>Avenge on floor {v.floor} · +8 morale</button>
    {q&&<button className="btn" onClick={()=>act(t=>tribute(ix,t,v.id,"finish"))}>Finish {tales[q.key].title} · floor {tales[q.key].floor} · +1 {tales[q.key].stat}</button>}
  </div>;
}
