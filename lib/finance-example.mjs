// Read-only, fictional teaching example. Never a company accounting source.
export const financeExample = Object.freeze({
  currency:'INR', period:'November 2026', agreement:{id:'DEMO-AGREEMENT-v1',brand:'Synthetic Partner A',entity:'Synthetic Legal Entity A',basis:'Illustrative fixed amount, not a rate or approved fee rule'},
  placements:[{id:'DEMO-PL-01',role:'Illustrative support role',estimate:10000000,earned:10000000},{id:'DEMO-PL-02',role:'Illustrative sales role',estimate:10000000,earned:0}],
  invoice:{id:'DEMO-INV-01',entitlement:'DEMO-PL-01',net:10000000,tax:1800000,due:'2026-11-30'},
  receipts:[{id:'DEMO-RCP-01',received:7000000,allocated:5900000}],
  adjustments:[{id:'DEMO-ADJ-01',amount:-800000,reason:'Illustrative credit'}],
});
export function exampleMetrics(example=financeExample){
  const sum=(items,field)=>items.reduce((n,item)=>n+item[field],0);
  const estimate=sum(example.placements,'estimate'),earned=sum(example.placements,'earned');
  const invoiceNet=example.invoice.net,invoiceGross=invoiceNet+example.invoice.tax;
  const received=sum(example.receipts,'received'),allocated=sum(example.receipts,'allocated'),adjustments=sum(example.adjustments,'amount');
  if(![estimate,earned,invoiceNet,invoiceGross,received,allocated,adjustments].every(Number.isSafeInteger)||
      example.receipts.some(r=>r.received<0||r.allocated<0||r.allocated>r.received)||
      allocated>invoiceGross+adjustments) throw new Error('Invalid synthetic lineage');
  return {estimate,earned,invoiceNet,invoiceGross,received,allocated,adjustments,open:invoiceGross+adjustments-allocated,unallocated:received-allocated};
}
