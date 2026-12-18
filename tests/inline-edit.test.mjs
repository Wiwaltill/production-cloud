import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {applyEditResult, bindInlineEditing, postEdit} from '../public/assets/inline-edit.mjs';

test('Edits send form data with credentials and JSON negotiation without automatic retries', async () => {
  const body = {csrf: 'token', notes: 'draft'};
  const result = await postEdit('/index.php', body, async (url, options) => {
    assert.equal(options.body, body); assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-Requested-With'], 'XMLHttpRequest');
    return {ok: true, json: async () => ({ok: true, patches: []})};
  });
  assert.equal(result.ok, true);
  let requests = 0;
  await assert.rejects(postEdit('/', {}, async () => { requests++; throw new Error('offline'); }), /Speicherstatus unklar/);
  assert.equal(requests, 1);
  await assert.rejects(postEdit('/', {}, async () => ({ok: false, json: async () => ({message: 'Ungültige Menge'})})), /Ungültige Menge/);
});
function viewFixture() {
  const rows = new Map();
  const count = {textContent: '2'}, table = {hidden: false}, empty = {hidden: true}, title = {value: 'draft'};
  const addNode = id => ({id, matches: selector => selector === `tr[data-material-id="${id}"]`, replaceWith(node) { rows.set(id, node); }, remove() { rows.delete(id); }});
  rows.set(1, addNode(1)); rows.set(2, addNode(2));
  const list = {append(node) { rows.set(node.id, node); }};
  const section = {querySelector(selector) {
    const id = selector.match(/^\[data-material-id="(\d+)"\]$/)?.[1];
    return id ? rows.get(Number(id)) : {'[data-material-list]': list, '[data-material-count]': count, '[data-material-table]': table, '[data-material-empty]': empty}[selector];
  }};
  const displayed = {replaceWith(node) { this.updated = node; }};
  const doc = {querySelector: () => displayed, createElement(tag) {
    const container = {children: []};
    Object.defineProperty(container, 'innerHTML', {set(html) {
      const id = Number(html.match(/data-material-id="(\d+)"/)?.[1]);
      const node = tag === 'tbody' ? addNode(id) : {matches: selector => html.includes(selector.slice(1, -1))};
      container.children = [node]; container.firstElementChild = node; container.content = container;
    }});
    return container;
  }};
  const form = {closest: () => section, querySelector: () => title};
  return {doc, form, section, rows, displayed, count, table, empty, title};
}
test('Only the saved material row is replaced; other row drafts and the add form remain intact', () => {
  const f = viewFixture();
  const other = f.rows.get(2); other.draft = 'unsaved other position';
  applyEditResult(f.doc, f.form, {patches: [], material: {id: 1, row: '<tr data-material-id="1"></tr>', count: 2}});
  assert.equal(f.rows.get(2), other); assert.equal(other.draft, 'unsaved other position');
  assert.equal(f.title.value, 'draft'); assert.equal(f.count.textContent, '2');
  applyEditResult(f.doc, f.form, {patches: [], material: {id: 3, row: '<tr data-material-id="3"></tr>', count: 3}});
  assert.equal(f.rows.size, 3); assert.equal(f.table.hidden, false);
});
test('Removing the last material restores the empty state and keeps the editor available', () => {
  const f = viewFixture(); f.rows.delete(2);
  applyEditResult(f.doc, f.form, {patches: [], material: {id: 1, row: null, count: 0}});
  assert.equal(f.rows.size, 0); assert.equal(f.count.textContent, '0');
  assert.equal(f.table.hidden, true); assert.equal(f.empty.hidden, false);
  assert.equal(f.title.value, 'draft');
});
test('Details patches update display fragments and canonical job title without replacing the edit form', () => {
  const f = viewFixture();
  applyEditResult(f.doc, f.form, {patches: [{target: 'job-heading', html: '<div data-job-heading>Saved</div>'}], fields: {title: 'Licht'}, material: null});
  assert.ok(f.displayed.updated); assert.equal(f.title.value, 'Licht');
  assert.equal(f.rows.size, 2);
});
test('All patches are validated before any display or draft is changed', () => {
  const f = viewFixture();
  assert.throws(() => applyEditResult(f.doc, f.form, {patches: [{target: 'job-heading', html: '<div data-job-heading></div>'}, {target: 'other-form', html: '<form></form>'}]}), /Ungültiger/);
  assert.equal(f.displayed.updated, undefined); assert.equal(f.title.value, 'draft');
});
test('Background saves queue in order, keep failed drafts, and reset only successful new material forms', async () => {
  let handler, calls = 0;
  const applied = [];
  const doc = {addEventListener: (type, fn) => { handler = fn; }};
  const feedback = {classList: {add() {}, remove() {}}, hidden: true};
  class Body { constructor(form) { this.name = form.name; } }
  bindInlineEditing(doc, {Body, send: async (url, body) => { if (++calls === 1) throw new Error('invalid'); return {ok: true, name: body.name, message: 'Gespeichert'}; }, apply: (doc, form, result) => applied.push(result.name)});
  function form(name, adding = false) {
    const field = {disabled: false, value: 'unsaved'};
    const section = adding ? {querySelector: () => feedback} : null;
    return {name, dataset: {}, action: {value: 'save'}, getAttribute: () => null, ownerDocument: {URL: 'https://cloud.example/index.php?page=production&id=1', baseURI: 'https://cloud.example/index.php'}, field, resets: 0,
      matches: () => true, closest: () => section, querySelector: () => feedback, querySelectorAll: () => [field],
      setAttribute() {}, removeAttribute() {}, reset() { this.resets++; }};
  }
  const failed = form('failed'), added = form('added', true);
  // New material form has no material_id; feedback is provided by its section.
  added.querySelector = () => null;
  const submit = form => handler({target: form, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }});
  submit(failed); submit(failed); submit(added);
  assert.equal(failed.field.disabled, true);
  await setImmediate();
  assert.equal(calls, 2); assert.deepEqual(applied, ['added']);
  assert.equal(failed.field.value, 'unsaved'); assert.equal(failed.resets, 0);
  assert.equal(added.resets, 1); assert.equal(failed.field.disabled, false);
});

test('Automatic production status updates the existing status selector after saving',()=>{
 const status={value:'planning'};
 applyEditResult({}, {querySelector:selector=>selector==='[name="status"]'?status:null,closest:()=>null}, {patches:[],fields:{status:'running'}});
 assert.equal(status.value,'running');
});
