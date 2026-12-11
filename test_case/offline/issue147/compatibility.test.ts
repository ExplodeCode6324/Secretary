import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { hash, shapeDefinition } from '../../../src/pi_secretary/src/store.ts';
import { countStream, withApp, cycles, memory } from './helpers/regression-harness.ts';
import { selectInputProjection } from '../../../src/pi_secretary/src/input-projection.ts';
import type { Context } from '../../../src/pi_secretary/src/contracts.ts';

test('exact pre147 contract accepts historical v1 shape but rejects v2 receipts and cycle records',async()=>{
  const fixture=new URL('./fixtures/',import.meta.url);
  const manifest=JSON.parse(fs.readFileSync(new URL('pre147-manifest.json',fixture),'utf8'));
  const bytes=fs.readFileSync(new URL('pre147-contracts.schema.json',fixture));
  assert.equal(manifest.commit,'6b26b4c9a97e101fd5085357649ac771eba8a128');
  assert.equal(hash(bytes),manifest.sha256);
  const ajv=new Ajv2020({strict:false,allErrors:true});
  (addFormats as unknown as (a:Ajv2020)=>void)(ajv);
  const oldRecord=ajv.compile(JSON.parse(bytes.toString()));
  const oldReceipt=ajv.getSchema('urn:secretary:contracts:v1#/$defs/InputProjectionReceipt')!;
  await withApp('issue147-old-schema-',countStream().stream,async f=>{
    f.app.host.accept('Synthetic upgrade compatibility source');await f.app.host.drain();await f.app.host.compact();
    const cycle=cycles(f.app)[0];assert.equal(cycle.state,'COMPLETE');
    assert.equal(oldRecord(cycle),false,'old schema rejects new authoritative record');
    const context=f.app.store.get<Context>('Context',f.app.host.session.last_context_id!);
    const selected=selectInputProjection({store:f.app.store,consciousness:memory(f.app),messages:f.app.store.read(context.raw_context),
      model:f.app.host.model,protectedFromIndex:999,searchReady:true});
    assert(selected.receiptRef);
    const receipt=f.app.store.read<Record<string,unknown>>(selected.receiptRef);
    shapeDefinition('InputProjectionReceipt',receipt);
    assert.equal(oldReceipt(receipt),false,'old shapeDefinition contract rejects version2 before write');
    const {previous_receipt_ref:_,...common}=receipt;
    assert.equal(oldReceipt({...common,version:1}),true,'unchanged historical v1 shape remains accepted');
    assert.throws(()=>shapeDefinition('InputProjectionReceipt',{...receipt,version:3}),/INVALID_InputProjectionReceipt/);
  });
});
