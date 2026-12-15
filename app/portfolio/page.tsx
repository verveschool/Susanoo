import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {backendConfig,request,session} from "../../lib/workspace";
import {SignOutButton} from "../account-controls";
import Search from "./search";

const fields = {
  industry:"Industry", years:"Years of experience", languages:"Languages spoken",
  achievements:"Targets and results", goal:"What would you like to do next?",
  preferences:"What would make you switch roles?", availability:"When could you start?"
};
type Profile = {
  name:string; scout:string; membership:string;
  profile:Record<keyof typeof fields,string|number|null>;
  jobs:Array<{id:string; title:string; state:string; note:string|null; open:boolean}>;
};

async function access(){
  if(backendConfig()?.mode!=="synthetic") notFound();
  const token=await session();
  if(!token) redirect("/");
  return token;
}

async function save(form:FormData){
  "use server";
  const token=await access();
  const op=String(form.get("op"));
  const person=String(form.get("person")||"");
  if(person && !/^[a-f0-9-]{36}$/i.test(person)) notFound();
  if(!["invite","accept","revoke","profile","request","unlock","apply"].includes(op)) notFound();
  const details=op==="profile"?Object.fromEntries(Object.keys(fields).map(k=>[k,String(form.get(k)??"").trim()])):
    op==="unlock"?{note:form.get("note")}:{};
  const response=await request("/rest/v1/rpc/portfolio_action",token,{
    op,person:person||null,job:form.get("job"),details
  });
  redirect("/portfolio?"+new URLSearchParams({person,result:response.ok?"saved":"failed"}));
}

export default async function Portfolio({searchParams}:{searchParams:Promise<{person?:string;result?:string}>}){
  const token=await access();
  const {person,result}=await searchParams;
  const roles=await request("/rest/v1/workspace_members?select=role&limit=1",token);
  if(roles.status===401) redirect("/");
  if(!roles.ok) throw Error("Unable to check workspace access");
  const [account]=await roles.json();
  if(account && account.role!=="scout") notFound();
  const scout=!!account;
  const list=scout&&!person;
  const response=await request("/rest/v1/rpc/portfolio_action",token,{
    op:list?"list":"read", person:scout&&person?person:null
  });
  const data=await response.json();
  const profile:Profile|null=response.ok&&!list?data:null;
  const join=!scout&&!response.ok&&data?.message==="Active membership required";
  function action(op:string,label:string,job?:string){
    return <form action={save} className="workflow-card">
      {scout&&person&&<input type="hidden" name="person" value={person}/>}
      {job&&<input type="hidden" name="job" value={job}/>}
      {op==="unlock"&&<label className="field">Why does this role fit? Your member can read this.
        <textarea required maxLength={300} name="note"/></label>}
      <button className="primary" name="op" value={op}>{label}</button>
    </form>
  }
  return <main style={{maxWidth:860,margin:"auto",padding:"24px 16px",overflowWrap:"anywhere"}}>
    <div className="page-title">
      {scout?<Link href={person?"/portfolio":"/"}>{person?"All people":"Workspace"}</Link>:<span>Verveschool</span>}
      <SignOutButton/>
    </div>
    <p className="notice">Test workspace. Use fictional details only. Invitations and applications stay here.</p>
    {result&&<p role="status">{result==="saved"?"Saved.":"Could not save. Check your access and try again."}</p>}
    {list&&response.ok&&<><h1>My portfolio</h1><Search people={data}/></>}
    {join&&<section className="card"><h1>Join Verveschool</h1><p>Use the verified email your Scout invited. If access was withdrawn, contact your Scout.</p>{action("accept","Accept invitation")}</section>}
    {!response.ok&&!join&&<p role="alert">Portfolio unavailable. Check your account and test database setup.</p>}
    {profile&&<>
      <h1>{profile.name}</h1>
      <p>{scout?"Membership · "+profile.membership:"Your Scout is "+profile.scout}</p>
      {scout&&["not invited","expired","invited"].includes(profile.membership)&&action("invite",profile.membership==="not invited"?"Create invitation":"Renew invitation")}
      {scout&&<Link href={"/?view=team&section=candidates&record="+person}>Open Scout record</Link>}
      <section className="section">
        <h2>{scout?"Career profile":"My profile"}</h2>
        <form action={save} className="card workflow-card">
          <div className="form-grid">
            {Object.entries(fields).map(([k,label])=>{
              const value=profile.profile[k as keyof typeof fields];
              return scout?<div key={k}><small>{label}</small><p>{value==null||value===""?"Unknown":value}</p></div>:
                <label key={k} className="field">{label}<input name={k} defaultValue={value??""} maxLength={200}
                  {...(k==="years"?{type:"number",min:0,max:90,step:0.1}:{})}/></label>
            })}
          </div>
          {!scout&&<button className="primary" name="op" value="profile">Save profile</button>}
        </form>
      </section>
      {profile.membership==="active"&&<section className="section">
        <h2>Opportunities</h2>
        {!profile.jobs.length&&<p>No opportunities available.</p>}
        {profile.jobs.map(j=><article className="card workflow-card" key={j.id}>
          <h3>{j.title}</h3><p>{j.state==="requested"?"Access requested":j.state}{!j.open?" · Closed":""}</p>
          {j.note&&<p>{j.note}</p>}
          {j.open&&scout&&["locked","requested"].includes(j.state)&&action("unlock","Unlock application",j.id)}
          {j.open&&!scout&&j.state==="locked"&&action("request","Ask my Scout",j.id)}
          {j.open&&!scout&&j.state==="unlocked"&&action("apply","Apply",j.id)}
        </article>)}
      </section>}
      {scout&&["active","invited"].includes(profile.membership)&&<details><summary>Manage access</summary>
        <p>This removes access and unused unlocks. Linked accounts require manual review to restore.</p>
        {action("revoke","Withdraw access")}
      </details>}
    </>}
  </main>
}
