"use client";
import { useRef, type ReactNode } from "react";
import { PanelLeft } from "lucide-react";
export function MobileMenu({children}:{children:ReactNode}){
  const details=useRef<HTMLDetailsElement>(null),summary=useRef<HTMLElement>(null);
  return <details className="mobile-nav" ref={details} onKeyDown={e=>{
    if(e.key==="Escape"&&details.current?.open){e.preventDefault();details.current.open=false;summary.current?.focus();}
  }}>
    <summary aria-label="Navigation menu" ref={summary}><PanelLeft size={21} strokeWidth={1.8} aria-hidden="true"/></summary>
    <nav aria-label="All workspace destinations" onClick={e=>{if((e.target as HTMLElement).closest("a")&&details.current)details.current.open=false;}}>{children}</nav>
  </details>;
}
