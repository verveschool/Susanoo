"use client";
import {useEffect,useState,useTransition,type FormEvent} from "react";
import {LogOut} from "lucide-react";
import {signIn,signOut} from "./operations";
export function SignInForm(){
  const [ready,setReady]=useState(false),[error,setError]=useState("");
  const [pending,start]=useTransition();
  useEffect(()=>setReady(true),[]);
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!ready||pending)return;
    const data=new FormData(e.currentTarget);setError("");
    start(async()=>{
      try{const result=await signIn(data);if(result.href)window.location.assign(result.href);else setError(result.error);}
      catch{setError("Sign-in was interrupted. Try again.");}
    });
  }
  return <form method="post" onSubmit={submit}>
    <label className="field">Email<input name="email" type="email" required autoComplete="username" maxLength={254}/></label>
    <label className="field">Password<input name="password" type="password" required autoComplete="current-password" maxLength={4096}/></label>
    {error&&<p role="alert" className="form-error">{error}</p>}
    <button type="submit" className="verve-primary primary" disabled={!ready||pending} aria-busy={pending}>{pending?"Signing in…":"Sign in"}</button>
  </form>;
}
export function SignOutButton({className}:{className?:string}){
  const [ready,setReady]=useState(false),[error,setError]=useState("");
  const [pending,start]=useTransition();
  useEffect(()=>setReady(true),[]);
  return <form className={className} method="post" onSubmit={e=>{
    e.preventDefault();if(!ready||pending)return;
    start(async()=>{try{const result=await signOut();if(result.href)window.location.assign(result.href);else setError(result.error);}
      catch{setError("Could not confirm sign out. Refresh and try again.");}});
  }}>
    <button className="outline" type="submit" disabled={!ready||pending} aria-label="Sign out" aria-busy={pending}><LogOut size={16} strokeWidth={1.8} aria-hidden="true"/><span>{pending?"Signing out…":"Sign out"}</span></button>
    {error&&<p role="alert" className="form-error">{error}</p>}
  </form>;
}
