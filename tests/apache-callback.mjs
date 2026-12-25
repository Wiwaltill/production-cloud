// Exercise the actual shipped .htaccess with Apache, not the PHP test router.
import {mkdtemp, mkdir, writeFile, copyFile, chmod, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const exec = promisify(execFile);
const root = await mkdtemp(join(tmpdir(), 'pc-apache-callback-'));
let container;
try {
  await chmod(root, 0o755);
  for (const prefix of ['', 'cloud']) {
    const directory = join(root, prefix);
    await mkdir(directory, {recursive:true, mode:0o755});
    await copyFile(new URL('../public/.htaccess', import.meta.url), join(directory,'.htaccess'));
    await writeFile(join(directory,'portal-login.php'), `<?php header('Content-Type: application/json'); echo json_encode(['script'=>$_SERVER['SCRIPT_NAME'],'query'=>$_GET,'method'=>$_SERVER['REQUEST_METHOD'],'post'=>$_POST]);`, {mode:0o644});
  }
  const started = await exec('docker',['run','--rm','-d','-p','127.0.0.1::80','-v',root+':/var/www/html:ro','php:8.2-apache','sh','-ec','a2enmod rewrite >/dev/null; sed -i "s/AllowOverride None/AllowOverride All/g" /etc/apache2/apache2.conf; exec apache2-foreground']);
  container = started.stdout.trim();
  const port = (await exec('docker',['port',container,'80/tcp'])).stdout.trim();
  const base = 'http://'+port;
  let ready = false;
  for(let n=0;n<100;n++) {try {const r=await fetch(base+'/portal-login',{redirect:'manual',signal:AbortSignal.timeout(1000)});if(r.status===200){ready=true;break;}}catch{}await delay(200);}
  if(!ready){const logs=await exec('docker',['logs',container]);throw new Error('Apache callback failed to start: '+logs.stdout+logs.stderr);}
  for (const prefix of ['', '/cloud']) for(const slash of ['', '/']) {
    const state='a'.repeat(64),code='b'.repeat(64);
    const response=await fetch(base+prefix+'/portal-login'+slash+'?code='+code+'&state='+state,{redirect:'manual'});
    assert.equal(response.status,200,'Extensionless callback is served internally');
    const body=await response.json();
    assert.equal(body.script,prefix+'/portal-login.php');
    assert.deepEqual(body.query,{code,state},'Apache preserves both SSO parameters');
    assert.equal(response.headers.get('location'),null,'No external redirect changes the callback');
  }
  for (const prefix of ['', '/cloud']) {
    const response=await fetch(base+prefix+'/portal-login',{method:'POST',body:new URLSearchParams({SAMLResponse:'synthetic-response',RelayState:'a'.repeat(64)}),redirect:'manual'});
    assert.equal(response.status,200);const body=await response.json();
    assert.equal(body.method,'POST');assert.equal(body.post.SAMLResponse,'synthetic-response');
    assert.equal(response.headers.get('location'),null,'SAML POST must not be redirected externally');
  }
  console.log('PASS actual Apache .htaccess: /portal-login, code/state preservation and subdirectory installs');
} finally {
  if(container)await exec('docker',['rm','--force',container]).catch(()=>{});
  await rm(root,{recursive:true,force:true});
}
