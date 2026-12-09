"use client";
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){
  return <main><section className="card entry" role="alert"><h1>Workspace unavailable</h1><p>We could not retrieve the permitted records. Existing records have not been replaced with sample data.</p><button className="primary verve-primary" onClick={reset}>Try again</button>{" "}<a href="/">Return to sign-in or overview</a></section></main>;
}
