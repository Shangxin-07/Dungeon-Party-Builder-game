import {Icon} from "./Icon";

/** Decorative only. The heading or status beside the mark carries its meaning. */
export function Moment({kind}:{kind:"decision"|"honour"}){
  if(kind==="honour")return <Icon icon={{sheet:"components",cell:15}} name="Honour" size={28} className="moment"/>;
  return <svg className="moment" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
    <path fill="#994836" stroke="#ffca77" d="M2 5h20v15H2z"/>
    <path fill="#f8d591" stroke="#643521" d="m2 5 10 9L22 5Z"/>
    <circle cx="12" cy="14" r="3" fill="#a12329" stroke="#ffe1a6"/>
  </svg>;
}
