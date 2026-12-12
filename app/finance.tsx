import { backendConfig } from "../lib/workspace";
import { financeExample, exampleMetrics } from "../lib/finance-example.mjs";
import { money } from "../lib/money.mjs";
import { href, type View } from "./workspace-shell";

const metrics=[
  {key:"estimate",label:"Estimated fees",definition:"Potential fee amounts; not earned or collectible.",source:"Requirement/placement estimates with an approved agreement basis"},
  {key:"earned",label:"Earned fees",definition:"Recorded contractual entitlement; separate from invoicing.",source:"Verified placement and applicable agreement version"},
  {key:"invoiceNet",label:"Invoiced · before tax",definition:"Issued invoice amounts before applicable tax.",source:"Issued invoice lines"},
  {key:"invoiceGross",label:"Invoiced · including tax",definition:"Issued invoice amounts including applicable tax, before adjustments.",source:"Issued invoice totals and tax lines"},
  {key:"received",label:"Payments received",definition:"Verified receipts, independent of their invoice allocation.",source:"Reconciled bank or payment receipts"},
  {key:"allocated",label:"Payments allocated",definition:"Receipt amounts linked to the invoice or line.",source:"Receipt allocations net of reversals"},
  {key:"adjustments",label:"Adjustments",definition:"Recorded credits, debits and compensating entries.",source:"Approved adjustment records"},
  {key:"open",label:"Open balance",definition:"Gross invoice amount, plus applicable adjustments, less valid allocations.",source:"Invoice, adjustments and allocation ledger"},
] as const;

export function FinancialSummary({view,compact=false}:{view:View;compact?:boolean}){
  const example=backendConfig()?.mode==="synthetic";
  const figures=example?exampleMetrics():null;
  const chosen=compact?metrics.filter(m=>["estimate","earned","invoiceGross","received"].includes(m.key)):metrics;
  return <section className="section financial-summary" aria-labelledby="finance-summary">
    <div className="section-head"><div><h2 id="finance-summary">Financial {compact?"summary":"stages"}</h2><p>{example?"Synthetic example · "+financeExample.period+" · "+financeExample.currency:"Reconciliation pending · reporting period and currency not verified"}</p></div>
      {compact&&<a className="record-link" href={href(view,"finance")}>Inspect finance</a>}</div>
    {!example&&<p className="notice">No verified financial feed is connected. Unavailable is not zero; no revenue, fee or cash total is inferred from hiring records.</p>}
    <dl className="finance-metrics">{chosen.map(m=><div key={m.key}>
      <dt>{m.label}</dt><dd><strong>{figures?<a className="record-link" href={href(view,"finance")+"#trace-"+m.key}>{money(figures[m.key])}</a>:"Unavailable"}</strong><p>{m.definition}</p>{!compact&&<small>Source required: {m.source}</small>}</dd>
    </div>)}</dl>
  </section>;
}

export function FinancePage({view,collections=false}:{view:View;collections?:boolean}){
  const example=backendConfig()?.mode==="synthetic",f=financeExample,m=exampleMetrics();
  return <><div className="page-title"><div><h1>{collections?"Collections":"Finance"}</h1><p>{example?"Read-only synthetic lineage · no live financial records":"Commercial readiness · verified amounts not connected"}</p></div></div>
    <FinancialSummary view={view}/>
    {example?<section className="section" aria-labelledby="trace-title">
      <div className="section-head"><h2 id="trace-title">Trace the synthetic balance</h2><span className="status-chip">Illustrative · not contractual</span></div>
      <p>This fictional example demonstrates the separation of estimates, entitlement, invoice, receipt and allocation. It is not the production fee, tax, or collection model.</p>
      <ol className="finance-trace">
        <li id="trace-estimate"><h3>Agreement version & estimates</h3><p>{f.agreement.brand} · {f.agreement.entity} · {f.agreement.id}</p><p>{f.agreement.basis}</p>{f.placements.map(p=><p key={p.id}>{p.id} · {p.role} · Estimated {money(p.estimate)}</p>)}</li>
        <li id="trace-earned"><h3>Placement & entitlement</h3>{f.placements.map(p=><p key={p.id}>{p.id} · Recorded illustrative earned fee {money(p.earned)}</p>)}</li>
        <li id="trace-invoiceNet"><h3>Invoice</h3><p>{f.invoice.id} · entitlement {f.invoice.entitlement} · before tax {money(m.invoiceNet)}</p><p id="trace-invoiceGross">Illustrative tax {money(f.invoice.tax)} · including tax {money(m.invoiceGross)} · due {f.invoice.due}</p></li>
        <li id="trace-received"><h3>Receipt</h3>{f.receipts.map(r=><p key={r.id}>{r.id} · received {money(r.received)}</p>)}<p id="trace-allocated">Applied to {f.invoice.id}: {money(m.allocated)} · unallocated {money(m.unallocated)}</p></li>
        <li id="trace-adjustments"><h3>Adjustment</h3>{f.adjustments.map(a=><p key={a.id}>{a.id} · {a.reason} · {money(a.amount)}</p>)}</li>
        <li id="trace-open"><h3>Open balance</h3><p>{money(m.invoiceGross)} invoice + ({money(m.adjustments)}) adjustments − {money(m.allocated)} allocated = <strong>{money(m.open)}</strong> remaining.</p></li>
      </ol>
      <p className="notice">Read-only synthetic example. No posting, collection messages or bank transactions are supported here.</p>
    </section>:<section className="section"><h2>{collections?"Collections readiness":"Financial source and definition gate"}</h2><ul className="rules">
      <li>Confirm executed agreement versions, entitlement trigger and calculation basis.</li><li>Reconcile placements and issued invoices, including tax and adjustments.</li><li>Import verified receipts and separately validate allocations and reversals.</li><li>Approve report period, currency treatment, reconciliation and finance access before displaying totals.</li>
    </ul><p>Until then, any fees, invoices, payments and balances remain unavailable.</p><a className="record-link" href={href(view,"readiness")}>View rules & readiness</a></section>}
  </>;
}
