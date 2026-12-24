import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";

/** A short explanation next to the control, available on touch and keyboard too. */
export function Action({reason,children,...props}:Omit<ComponentProps<"button">,"disabled">&{reason?:string}) {
  return <button type="button" className="btn" {...props} disabled={!!reason}>
    {children}{reason&&<span className="blocked"> · {reason}</span>}
  </button>;
}

/** The browser makes the background inert, including a menu beneath a confirmation. */
export function Modal({name,close,children,kind}:{
  name:string;close:()=>void;children:ReactNode;kind:"menu"|"confirm"|"inbox";
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className={kind+"-backdrop"} aria-label={name}
    role={kind==="confirm"?"alertdialog":"dialog"}
    onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===e.currentTarget)close();}}>
    {children}
  </dialog>;
}
