import test from 'node:test';
import assert from 'node:assert/strict';
import {financeExample,exampleMetrics} from '../lib/finance-example.mjs';
test('illustrative lineage separates money stages and partial receipt allocation',()=>{
  const m=exampleMetrics();
  assert.equal(m.estimate,20000000);assert.equal(m.earned,10000000);
  assert.equal(m.invoiceNet,10000000);assert.equal(m.invoiceGross,11800000);
  assert.equal(m.received,7000000);assert.equal(m.allocated,5900000);
  assert.equal(m.unallocated,1100000);assert.equal(m.adjustments,-800000);assert.equal(m.open,5100000);
  assert.throws(()=>exampleMetrics({...financeExample,receipts:[{received:100,allocated:101}]}),/Invalid synthetic lineage/);
});
