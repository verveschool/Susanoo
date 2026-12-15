"use client";
import {useState} from "react";
import Link from "next/link";
import {matching} from "../../lib/portfolio-search.mjs";

type Person = {id:string; name:string; industry:string|null; years:number|null; languages:string|null; availability:string|null; requests?:string[]};

export default function Search({people}:{people:Person[]}) {
  const [query,setQuery]=useState("");
  const [requestsOnly,setRequestsOnly]=useState(false);
  const pending=people.filter(p=>p.requests?.length);
  const source=requestsOnly?pending:people;
  const rows:Person[]=matching(source,query);
  return <section className="card workflow-card">
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button type="button" className={requestsOnly?"outline":"primary"} aria-pressed={!requestsOnly} onClick={()=>setRequestsOnly(false)}>Everyone ({people.length})</button>
      <button type="button" className={requestsOnly?"primary":"outline"} aria-pressed={requestsOnly} onClick={()=>setRequestsOnly(true)}>Waiting for you ({pending.length})</button>
    </div>
    <label className="field">Search my portfolio
      <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Healthtech, Kannada, clinic demos"/>
    </label>
    <p role="status">{rows.length} of {source.length} {source.length===1?"person":"people"}</p>
    {!rows.length && <p>{source.length?"Try fewer words.":requestsOnly?"No pending requests.":"No people assigned yet."}</p>}
    {rows.map(p=><Link key={p.id} href={"/portfolio?person="+p.id} prefetch={false}>
      <strong>{p.name}</strong>
      {!!p.requests?.length&&<p>Asked to apply for {p.requests.join(" · ")}</p>}
      <p>{[p.industry,p.years!=null?p.years+" yrs":"",p.languages,p.availability].filter(Boolean).join(" · ")}</p>
    </Link>)}
  </section>
}
