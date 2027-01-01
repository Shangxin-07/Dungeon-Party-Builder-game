import {expect,it} from "vitest";
import {appealKinds,appealStory,appealStoryCount} from "./town/appealStories";

it.each(appealKinds)("cycles six complete %s appeals before repeating a debate",kind=>{
  const stories=Array.from({length:6},(_,i)=>appealStory(kind,i));
  expect(appealStoryCount).toBe(stories.length);
  expect(new Set(stories.map(s=>s.title)).size).toBe(6);
  for(let i=0;i<6;i++){
    expect(appealStory(kind,i+6)).toEqual(stories[i]);
    expect(appealStory(kind,i+12)).toEqual(stories[i]);
  }
});

it("gives every appeal three distinct arguments and three different closing letters",()=>{
  const seen=new Set<string>();
  for(const kind of appealKinds){
    for(let i=0;i<appealStoryCount;i++){
      const {title,request,lines,outcome}=appealStory(kind,i);
      expect(Object.keys(lines).sort()).toEqual(["evil","good","neutral"]);
      expect(Object.keys(outcome).sort()).toEqual(["decline","fund","share"]);
      for(const words of [title,request,...Object.values(lines),...Object.values(outcome)]){
        expect(words.trim()).toBeTruthy();
        expect(seen.has(words)).toBe(false);
        seen.add(words);
      }
    }
  }
});
