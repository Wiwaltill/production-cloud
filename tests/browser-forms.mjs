// Real DOM regression: named controls shadow form.action in browsers.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

const endpoint = '/cloud/index.php?page=production&id=7&job=3';
const profile = await mkdtemp(join(tmpdir(), 'production-cloud-browser-'));
const received = [];
const html = `<!doctype html><html><body><form method="post"><input name="action" type="hidden" value="upload"><input name="csrf" type="hidden" value="browser-test"><input type="file" name="file[]" multiple></form><form id="logout" method="post"><input type="hidden" name="action" value="logout"><input type="hidden" name="csrf" value="logout-test"><button aria-label="Abmelden"><i class="bi bi-box-arrow-right"></i></button></form><pre id="result">RUNNING</pre><script type="module">
import {nativeSubmit} from '/cloud/assets/native-submit.mjs';
import {formEndpoint} from '/cloud/assets/form-tools.mjs';
import {uploadSelectionInBackground} from '/cloud/assets/upload-tools.mjs';
const output = document.querySelector('#result');
try {
 const logout=document.querySelector('#logout'),button=logout.querySelector('button'),icon=button.innerHTML;
 const submit=()=>{const event=new SubmitEvent('submit',{cancelable:true,submitter:button});Object.defineProperty(event,'target',{value:logout});nativeSubmit(event,()=>{throw Error('Logout treated as upload');});if(event.defaultPrevented||button.disabled||button.innerHTML!==icon)throw Error('Logout was blocked or replaced with save state');};
 submit();if(new FormData(logout,button).get('action')!=='logout')throw Error('Hidden logout action lost');
 logout.querySelector('[name=action]').remove();button.name='action';button.value='logout';
 submit();if(new FormData(logout,button).get('action')!=='logout')throw Error('Logout submitter action lost');
 const form = document.querySelector('form');
 if (!(form.action instanceof HTMLInputElement)) throw new Error('Named control shadow was not reproduced');
 if (formEndpoint(form) !== location.href) throw new Error('Wrong endpoint');
 const transfer = new DataTransfer();
 for (let i=0;i<35;i++) transfer.items.add(new File(['photo'], 'photo_'+i+'.jpg', {type:'image/jpeg'}));
 form.querySelector('input[type=file]').files = transfer.files;
 let acknowledgements = 0;
 await uploadSelectionInBackground(form, () => {}, {onSaved: () => acknowledgements++});
 if (acknowledgements !== 35) throw new Error('Missing acknowledgements');
 output.textContent = 'PASS: real form action shadow and 35 XHR upload targets';
} catch (error) { output.textContent = 'FAIL: ' + error.message; }
</script></body></html>`;
const server = createServer(async (request, response) => {
  try {
    if (request.method === 'POST' && request.url === endpoint) {
      let body = ''; for await (const chunk of request) body += chunk;
      received.push({url: request.url, body});
      response.writeHead(200, {'Content-Type': 'application/json'});
      response.end(JSON.stringify({ok: true, count: received.length, documents: [], message: 'Datei gespeichert.'}));
    } else if (request.method === 'GET' && request.url === endpoint) {
      response.writeHead(200, {'Content-Type': 'text/html'}); response.end(html);
    } else if (['/cloud/assets/form-tools.mjs', '/cloud/assets/upload-tools.mjs', '/cloud/assets/native-submit.mjs'].includes(request.url)) {
      response.writeHead(200, {'Content-Type': 'text/javascript'});
      response.end(await readFile(new URL('../public/assets/' + request.url.split('/').at(-1), import.meta.url)));
    } else { response.writeHead(404); response.end('Not found'); }
  } catch { response.writeHead(500); response.end('Test server error'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const chrome = process.env.CHROME_BIN || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  const child = spawn(chrome, ['--headless', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--disable-sync', '--no-default-browser-check', '--user-data-dir=' + profile, '--virtual-time-budget=10000', '--dump-dom', `http://127.0.0.1:${server.address().port}${endpoint}`]);
  let output = '', errors = '';
  child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 25000);
  try {
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('exit', resolve); });
    assert.equal(code, 0, errors);
    assert.match(output, /<pre id="result">PASS: real form action shadow and 35 XHR upload targets<\/pre>/);
    assert.equal(received.length, 35);
    for (const request of received) {
      assert.equal(request.url, endpoint);
      assert.equal((request.body.match(/filename="photo_/g) || []).length, 1);
      assert.match(request.body, /name="csrf"\r\n\r\nbrowser-test/);
    }
    console.log('PASS: real Chromium keeps logout icons/actions intact; action shadow and 35 upload targets verified.');
  } finally { clearTimeout(timer); }
} finally { await new Promise(resolve => server.close(resolve)); await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 100}); }
