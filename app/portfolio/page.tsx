import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {cookies} from "next/headers";
import {confirmCode,issueCode} from "../../lib/portfolio-auth.mjs";
import {backendConfig,request,session,sessionCookie,validId} from "../../lib/workspace";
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

async function signInWithCode(form:FormData){
  "use server";
  const config=backendConfig();
  if(config?.mode!=="synthetic" || process.env.PORTFOLIO_TEST_OTP!=="enabled") notFound();
  const email=String(form.get("email")??"").trim();
  if(form.get("intent")==="send"){
    await issueCode(config,process.env,request,email);
    redirect("/portfolio?result=check");
  }
  const verified=await confirmCode(config,process.env,request,email,String(form.get("code")??"").trim());
  if(!verified) redirect("/portfolio?result=invalid");
  (await cookies()).set(sessionCookie,verified.token,{
    httpOnly:true,sameSite:"lax",path:"/",maxAge:verified.maxAge,
    secure:process.env.NODE_ENV==="production" && !config.endpoint.startsWith("http://127.0.0.1"),
  });
  redirect("/portfolio");
}

function Entry({result}:{result?:string}){
  return <main><section className="card entry">
    <h1>Sign in to Verveschool</h1>
    <p>Test workspace. Use the email your Scout invited.</p>
    {result==="check"&&<p role="status">If the account is eligible, check your inbox for a code.</p>}
    {result==="invalid"&&<p role="alert">That code didn’t work. Check the email and try a fresh code.</p>}
    <form className="workflow-card" action={signInWithCode}>
      <label className="field">Email<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <label className="field">One-time code<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10}/></label>
      <button name="intent" value="verify" className="primary">Sign in</button>
      <button name="intent" value="send">Get a new code</button>
    </form>
    <Link href="/">Workspace sign-in</Link>
  </section></main>;
}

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
  if(person && !validId(person)) notFound();
  if(!["invite","accept","revoke","profile","request","unlock","apply"].includes(op)) notFound();
  const details=op==="profile"?Object.fromEntries(Object.keys(fields).map(k=>[k,String(form.get(k)??"").trim()])):
    op==="unlock"?{note:form.get("note")}:{};
  const response=await request("/rest/v1/rpc/portfolio_action",token,{
    op,person:person||null,job:form.get("job"),details
  });
  let result=response.ok?"saved":"failed";
  if(response.ok && op==="invite"){
    const receipt=await response.json();
    result=await issueCode(backendConfig(),process.env,request,receipt?.email,true);
  }
  redirect("/portfolio?"+new URLSearchParams({person,result}));
}

export default async function Portfolio({searchParams}:{searchParams:Promise<{person?:string;result?:string}>}){
  const config=backendConfig();
  if(config?.mode!=="synthetic") notFound();
  const {person,result}=await searchParams;
  if(person && (typeof person!=="string" || !validId(person))) notFound();
  const codes=process.env.PORTFOLIO_TEST_OTP==="enabled";
  const token=await session();
  if(!token) return codes?<Entry result={result}/>:redirect("/");
  const roles=await request("/rest/v1/workspace_members?select=role&limit=1",token);
  if(roles.status===401) return codes?<Entry result={result}/>:redirect("/");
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
  const inactive=!scout&&!response.ok&&data?.message==="Active membership required";
  const invitation=inactive?await request("/rest/v1/rpc/portfolio_action",token,{op:"invitation"}):null;
  const join=invitation?.ok && (await invitation.json())===true;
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
    <p className="notice">Test workspace. Use fictional details only. {codes?"Codes are restricted to approved test inboxes.":"Email is off."} Applications stay private.</p>
    {result&&<p role="status">{result==="saved"?"Saved.":
      result==="requested"?"Code requested. Ask the member to check their test inbox.":
      result==="disabled"?"Invitation saved. No code was sent. Check the test inbox settings.":
      result==="retry"?"Invitation saved. The code request failed. Try again.":
      "Could not save. Check your access and try again."}</p>}
    {list&&response.ok&&<><h1>My portfolio</h1><Search people={data}/></>}
    {join&&<section className="card"><h1>Join Verveschool</h1><p>Accept your Scout’s invitation to see opportunities and update your profile.</p>{action("accept","Accept invitation")}</section>}
    {inactive&&invitation?.ok&&!join&&<section className="card">
      <h1>No active invitation</h1>
      <p>Check that you signed in with the email your Scout invited. If the email is right, ask your Scout to check your access.</p>
    </section>}
    {!response.ok&&!invitation?.ok&&<p role="alert">Portfolio unavailable. Check your account and test database setup.</p>}
    {profile&&<>
      <h1>{profile.name}</h1>
      <p>{scout?"Membership · "+profile.membership:"Your Scout is "+profile.scout}</p>
      {scout&&["not invited","expired","invited","cancelled"].includes(profile.membership)&&action("invite",profile.membership==="invited"&&result==="retry"?"Retry delivery":profile.membership==="invited"||profile.membership==="expired"?"Renew invitation":"Create invitation")}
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
        <p>{profile.membership==="invited"?"You can invite them again later.":"This removes access and unused unlocks. Linked accounts require manual review to restore."}</p>
        {action("revoke",profile.membership==="invited"?"Cancel invitation":"Withdraw access")}
      </details>}
    </>}
  </main>
}
