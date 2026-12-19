import type {Hero} from "../hero";

/** Pick a hero's line by alignment: Good, Neutral, Evil. */
export const voice=(h:Hero,g:string,n:string,e:string)=>h.alignment==="good"?g:h.alignment==="evil"?e:n;
