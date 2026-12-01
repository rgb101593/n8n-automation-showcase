const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const workflowNames = ['weekly-property-report-intake','delivery-assurance'];
const root = join(__dirname,'..');
function read(kind,name) { return JSON.parse(readFileSync(join(root,kind,name + '.json'),'utf8')); }
function run(code, input) {
  const context = input === undefined ? {} : {$input:{first:()=>({json:input})}};
  return JSON.parse(JSON.stringify(vm.runInNewContext('(function(){\n' + code + '\n})()', context, {timeout:1000})));
}
function example(name, mutate=()=>{}) {
  const w = read('workflows',name);
  const [, , input, out] = w.nodes;
  const fixture = run(input.parameters.jsCode)[0].json;
  mutate(fixture);
  return run(out.parameters.jsCode,fixture)[0].json;
}

for (const name of workflowNames) {
  test(name + ': manual graph, no credentials, reproducible example', () => {
    const w = read('workflows',name);
    const [, start, fixture, output] = w.nodes;
    assert.equal(w.active,false);
    assert.deepEqual(w.nodes.map(n=>n.type),[
      'n8n-nodes-base.stickyNote','n8n-nodes-base.manualTrigger','n8n-nodes-base.code','n8n-nodes-base.code'
    ]);
    assert.deepEqual(w.pinData,{});
    for (const node of w.nodes) {
      assert.equal(node.credentials,undefined);
      assert.doesNotMatch(node.parameters?.jsCode ?? '', /\b(fetch|require|process|WebSocket|XMLHttpRequest)\b/);
    }
    assert.deepEqual(Object.keys(w.connections),[start.name,fixture.name]);
    assert.equal(w.connections[start.name].main[0][0].node,fixture.name);
    assert.equal(w.connections[fixture.name].main[0][0].node,output.name);
    assert.deepEqual(example(name),read('examples',name));
  });
}
test('intake uses newest unique revision and weighted totals', () => {
  const r = example(workflowNames[0]);
  assert.equal(r.status,'ready');
  assert.deepEqual(r.totals,{units:210,occupied:194,rentCollectedCents:24800000,openWorkOrders:21,occupancyPercent:92.38});
  assert.deepEqual(r.exceptions.map(x=>x.code),['replay_ignored','out_of_scope','superseded_revision']);
});
test('intake blocks conflicting newest revisions and excludes partial totals', () => {
  const r = example(workflowNames[0], x=>x.deliveries.push({...x.deliveries[1],sourceId:'demo-conflict',occupied:80}));
  assert.equal(r.totals,null);
  assert.deepEqual(r.blockers.map(x=>x.code),['ambiguous_latest_revision']);
});
test('intake blocks missing required reports and impossible occupied units', () => {
  const missing = example(workflowNames[0], x=>{x.deliveries=x.deliveries.filter(r=>r.propertyId !== 'RIDGE');});
  assert.equal(missing.status,'blocked');
  assert.equal(missing.blockers[0].code,'missing_property');
  const bad = example(workflowNames[0], x=>{x.deliveries[3].occupied=999;});
  assert.equal(bad.totals,null);
  assert.ok(bad.blockers.some(x=>x.code==='invalid_values'));
});
test('monitor separates outputs, attempts, grace and intentional skips', () => {
  const r = example(workflowNames[1]);
  assert.deepEqual(r.results.map(x=>x.status),['verified','no_run','execution_failed','missing_output','intentionally_skipped','awaiting_grace','verified_late']);
  assert.equal(r.alertCandidates.length,4);
  assert.equal(new Set(r.alertCandidates.map(a=>a.dedupeKey)).size,4);
  assert.deepEqual(r.unmatchedObservedOccurrences,['orchard-intake@2026-09-20T12:00:00Z']);
});
test('monitor dedupes repeated observations, rejects ambiguity, ignores future evidence', () => {
  const retry = example(workflowNames[1], x=>x.observed.push({...x.observed[1]}));
  assert.equal(retry.results[0].attempts.length,2);
  assert.throws(()=>example(workflowNames[1], x=>{x.expected.push({...x.expected[0]});}),/Duplicate expected occurrence/);
  const before = example(workflowNames[1], x=>{x.checkedAt='2026-09-21T12:08:00Z';});
  assert.equal(before.results[0].status,'awaiting_grace');
  assert.equal(before.results[0].attempts.length,1);
});
