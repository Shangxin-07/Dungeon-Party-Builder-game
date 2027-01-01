import {expect,it} from "vitest";
import {regionV1} from "./town/region";
import {villages} from "./town/villages";
import {storyCount,villageStory,villageVoices} from "./town/villageStories";

it("keeps ten distinct local voices on each chart without renaming a contact",()=>{
  for(let seed=0;seed<256;seed++){
    const places=villages(regionV1(seed));
    const voices=places.map(villageVoices);
    expect(voices.map(x=>x.keeper)).toEqual(places.map(v=>v.contact));
    expect(new Set(voices.flatMap(x=>[x.keeper,x.neighbour])).size).toBe(10);
    expect(voices).toEqual(villages(regionV1(seed)).map(villageVoices));
  }
});

it("uses all six requests per speaker before repeating and keeps distinct memories",()=>{
  const asks=new Set<string>(),actions=new Set<string>();
  expect(storyCount).toBe(6);
  for(const v of villages(regionV1(4))){
    for(let i=0;i<storyCount;i++){
      const story=villageStory(v,i);
      expect(villageStory(v,i+storyCount)).toEqual(story);
      for(const ask of [story.keeper,story.neighbour]){
        expect(ask).toMatch(/[.?!]$/);
        asks.add(ask);
      }
      for(const action of [story.keeperTask,story.neighbourTask]){
        expect(action).toMatch(/^[a-z].*[a-z]$/);
        actions.add(action);
      }
    }
  }
  expect(asks.size).toBe(60);
  expect(actions.size).toBe(60);
});

it("reconstructs an earlier request after other visits and a map reload",()=>{
  const fort=()=>villages(regionV1(4)).find(v=>v.site.id==="village-1")!;
  const v=fort();
  const earlier=villageStory(v,0);
  expect(villageVoices(v)).toEqual({keeper:"Hilda",neighbour:"Enid",role:"Bell ringer"});
  expect(earlier.keeperTask).toBe("tested the turn inside the gate with a loaded cart");
  expect(earlier.neighbourTask).toBe("read the miners’ letters aloud to their families");
  expect(villageStory(v,19)).not.toEqual(earlier);
  expect(villageStory(fort(),0)).toEqual(earlier);
});
