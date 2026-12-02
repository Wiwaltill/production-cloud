import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {bindJobCreation, postJob, applyJobResult} from '../public/assets/job-tools.mjs';

test('Background job requests preserve CSRF data and ask for JSON', async () => {
  const body = {csrf: 'token', template_id: 'audio'};
  const result = await postJob('/index.php', body, async (url, options) => {
    assert.equal(url, '/index.php'); assert.equal(options.body, body);
    assert.equal(options.headers['X-Requested-With'], 'XMLHttpRequest');
    assert.equal(options.credentials, 'same-origin');
    return {ok: true, json: async () => ({ok: true, count: 1})};
  });
  assert.equal(result.count, 1);
});
test('Network and validation errors do not retry mutations', async () => {
  let calls = 0;
  await assert.rejects(postJob('/', {}, async () => { calls++; throw new Error('offline'); }), /Verbindung/);
  assert.equal(calls, 1);
  await assert.rejects(postJob('/', {}, async () => ({ok: false, json: async () => ({ok: false, message: 'Keine Berechtigung'})})), /Keine Berechtigung/);
  await assert.rejects(postJob('/', {}, async () => ({ok: true, json: async () => { throw new Error('html'); }})), /Status der Aktion unklar/);
});
function queueFixture(send) {
  let listener;
  const feedback = {hidden: true, textContent: '', classList: {add() {}, remove() {}}};
  const section = {querySelector: () => feedback};
  const doc = {addEventListener: (type, handler) => { listener = handler; }};
  const applied = [];
  class Body { constructor(form) { this.name = form.name; } }
  bindJobCreation(doc, {send, apply: (doc, section, result) => applied.push(result.name), Body});
  function form(name, quick = true) {
    const control = {disabled: false};
    return {name, dataset: {}, action: {value: 'save'}, getAttribute: () => null, ownerDocument: {URL: 'https://cloud.example/index.php?page=production&id=1', baseURI: 'https://cloud.example/index.php'}, control, resets: 0,
      matches: () => true, closest: () => section, setAttribute() {}, removeAttribute() {},
      querySelector: selector => selector === '[data-job-template-id]' && quick ? {} : null,
      querySelectorAll: () => [control], reset() { this.resets++; }};
  }
  function submit(form) { listener({target: form, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }}); }
  return {form, submit, applied, feedback};
}
test('Rapid selections queue in click order and suppress repeat clicks without resetting other forms', async () => {
  const requests = [], finish = [];
  const f = queueFixture((url, body) => new Promise(resolve => { requests.push(body.name); finish.push(resolve); }));
  const audio = f.form('audio'), lighting = f.form('lighting');
  f.submit(audio); f.submit(audio); f.submit(lighting);
  assert.equal(audio.control.disabled, true); assert.equal(lighting.control.disabled, true);
  await setImmediate(); assert.deepEqual(requests, ['audio']);
  finish[0]({name: 'audio', message: 'angelegt'});
  await setImmediate(); assert.deepEqual(requests, ['audio', 'lighting']);
  finish[1]({name: 'lighting', message: 'angelegt'});
  await setImmediate(); assert.deepEqual(f.applied, ['audio', 'lighting']);
  assert.equal(audio.resets + lighting.resets, 0);
  assert.equal(audio.control.disabled, false); assert.equal(lighting.control.disabled, false);
});
test('Failed selection does not block the next job, and manual form resets only on success', async () => {
  let calls = 0;
  const f = queueFixture(async (url, body) => { if (++calls === 1) throw new Error('abgelehnt'); return {name: body.name, message: 'angelegt'}; });
  const failed = f.form('audio'), manual = f.form('custom', false);
  f.submit(failed); f.submit(manual);
  await setImmediate();
  assert.equal(calls, 2); assert.deepEqual(f.applied, ['custom']);
  assert.equal(failed.resets, 0); assert.equal(manual.resets, 1);
  assert.equal(failed.control.disabled, false);
});
test('Malformed job snapshot is rejected before touching existing navigation or drafts', () => {
  assert.throws(() => applyJobResult({}, {}, {count: 1, rows: '', tabs: '', used_templates: ['invalid"id']}), /Ungültige/);
});

test('Job snapshot updates rows and tabs, hides used templates, and keeps a manual draft', () => {
  const previousTabs = {replaceWith(node) { this.next = node; }};
  const newTabs = {matches: selector => selector === 'nav[data-job-tabs]'};
  const doc = {querySelector: () => previousTabs, createElement: () => ({content: {firstElementChild: newTabs, children: [newTabs]}})};
  const rowList = {innerHTML: 'old rows'}, count = {textContent: '1'}, quick = {hidden: false};
  const audioForm = {hidden: false}, lightForm = {hidden: false};
  const buttons = [{dataset: {jobTemplateId: 'audio'}, closest: () => audioForm}, {dataset: {jobTemplateId: 'lighting'}, closest: () => lightForm}];
  const discipline = {disabled: true}, draft = {value: 'Unfinished stage name'};
  const options = [{value: ''}, {value: 'audio'}, {value: 'lighting'}];
  const select = {value: 'audio', options, form: {querySelector: () => discipline}};
  const section = {
    querySelector: selector => ({'[data-job-list]': rowList, '[data-job-count]': count, '[data-job-quick]': quick})[selector],
    querySelectorAll: selector => selector === '[data-job-template-id]' ? buttons : [select]
  };
  applyJobResult(doc, section, {count: 2, rows: 'new rows', tabs: '<nav></nav>', used_templates: ['audio']});
  assert.equal(previousTabs.next, newTabs); assert.equal(rowList.innerHTML, 'new rows'); assert.equal(count.textContent, '2');
  assert.equal(audioForm.hidden, true); assert.equal(lightForm.hidden, false); assert.equal(quick.hidden, false);
  assert.equal(options[1].disabled, true); assert.equal(select.value, ''); assert.equal(discipline.disabled, false);
  assert.equal(draft.value, 'Unfinished stage name');
  applyJobResult(doc, section, {count: 3, rows: 'three rows', tabs: '<nav></nav>', used_templates: ['audio', 'lighting']});
  assert.equal(quick.hidden, true);
});
