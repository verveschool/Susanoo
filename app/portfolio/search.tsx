"use client";
import {useState} from "react";
import Link from "next/link";
import {matching} from "../../lib/portfolio-search.mjs";

type Person = {id:string; name:string; industry:string|null; years:number|null; languages:string|null; availability:string|null};

export default function Search({people}:{people:Person[]}) {
  const [query,setQuery]=useState("");
  const rows:Person[]=matching(people,query);
  return <section className="card workflow-card">
    <label className="field">Search my portfolio
      <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Healthtech, Kannada, clinic demos"/>
    </label>
    <p role="status">{rows.length} of {people.length} people</p>
    {!rows.length && <p>{people.length?"Try fewer words.":"No people assigned yet."}</p>}
    {rows.map(p=><Link key={p.id} href={"/portfolio?person="+p.id} prefetch={false}>
      <strong>{p.name}</strong>
      <p>{[p.industry,p.years!=null?p.years+" yrs":"",p.languages,p.availability].filter(Boolean).join(" · ")}</p>
    </Link>)}
  </section>
}
