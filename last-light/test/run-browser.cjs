// Run with Node 22+ and a Chromium-based browser. Uses a fresh local test profile.
const {spawn} = require('node:child_process');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {createServer} = require('node:http');
const {once} = require('node:events');
const {setTimeout: pause} = require('node:timers/promises');

const staticFiles = new Map([
  ['index.html','text/html'], ['game.js','text/javascript'], ['core.js','text/javascript'],
  ['style.css','text/css'], ['test/browser.html','text/html']
]);
const site = createServer(async (req,res) => {
  if (!req.url.startsWith('/last-light/')) { res.writeHead(404).end(); return; }
  const name = req.url.slice('/last-light/'.length) || 'index.html';
  if (!staticFiles.has(name)) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(join(__dirname,'..',name));
    res.writeHead(200,{'Content-Type':staticFiles.get(name)+'; charset=utf-8'}).end(data);
  } catch { res.writeHead(500).end(); }
});

async function until(f, limit = 12000) {
  const end = Date.now()+limit;
  while (Date.now()<end) {
    const result = await f();
    if (result) return result;
    await pause(80);
  }
  throw Error('Timed out waiting for the browser test');
}

async function main() {
  const exe = process.argv[2];
  if (!exe) throw Error('Usage: node test/run-browser.cjs <path to Chrome or Edge>');
  const profile = await mkdtemp(join(tmpdir(),'last-light-test-'));
  let ws, browser;
  try {
    const listening = once(site,'listening');
    site.listen(0,'127.0.0.1');
    await listening;
    const url = `http://127.0.0.1:${site.address().port}/last-light/test/browser.html`;
    browser = spawn(exe, ['--headless=new','--disable-gpu','--no-first-run',
      '--remote-debugging-port=0',`--user-data-dir=${profile}`,url],{stdio:'ignore'});
    await once(browser,'spawn');
    const port = await until(async()=>{
      try { return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]; }
      catch { return null; }
    });
    const page = await until(async()=>{
      try { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.url===url); }
      catch { return null; }
    });
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let id=0;
    const evaluate = expression => new Promise((resolve,reject)=>{
      const request = ++id;
      const timer = setTimeout(()=>reject(Error('Browser did not reply')),4000);
      ws.onmessage = e => {
        const msg=JSON.parse(e.data);
        if(msg.id!==request) return;
        clearTimeout(timer);
        if(msg.error) reject(Error(msg.error.message));
        else resolve(msg.result.result.value);
      };
      ws.send(JSON.stringify({id:request,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
    });
    const result=await until(async()=>{
      const s=await evaluate("document.querySelector('#result')?.textContent");
      return s && s!=='RUNNING' ? s : null;
    });
    if(!result.startsWith('PASS:')) throw Error(result);
    process.stdout.write(result+'\n');
  } finally {
    site.close();
    ws?.close();
    if(browser?.pid && browser.exitCode===null && browser.signalCode===null){
      const closed=once(browser,'exit');browser.kill();await closed;
    }
    // Chromium's child processes may briefly hold profile locks after exit.
    await rm(profile,{recursive:true,force:true,maxRetries:12,retryDelay:150});
  }
}
main().catch(e=>{process.stderr.write(String(e)+'\n');process.exitCode=1;});
