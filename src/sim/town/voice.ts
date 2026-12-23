import type {Hero} from "../hero";

/** Pick a hero's line by alignment: Good, Neutral, Evil. */
export const voice=<T>(h:Hero,g:T,n:T,e:T):T=>h.alignment==="good"?g:h.alignment==="evil"?e:n;
