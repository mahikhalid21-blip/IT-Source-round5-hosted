// Local test runner. Requires an already migrated NEW EMPTY disposable database.
// Does not create/drop databases or install dependencies. Never deploy this runner.
import {spawn,spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import pg from 'pg';
import fs from 'node:fs';
const db=new URL(process.env.DATABASE_URL||'');
if(!['localhost','127.0.0.1'].includes(db.hostname)||!db.pathname.includes('review')||process.env.SECURITY_TEST_ALLOW!=='1')throw new Error('Explicit opt-in and local disposable review database required');
const port='5110';
const base={...process.env,LOCAL_DEMO:'1',NODE_ENV:'production',PORT:port,REVIEW_URL:`http://127.0.0.1:${port}`,SECURITY_TEST_ALLOW:'1',SESSION_SECRET:crypto.randomBytes(32).toString('hex'),SETUP_SECRET:crypto.randomBytes(32).toString('hex')};
for(const k of ['EMAIL_ENABLED','WHATSAPP_ENABLED','AI_ENABLED','ENABLE_SOCIAL_AUTH','ENABLE_SETUP','STORAGE_ENABLED','RESTRICTED_DEMO','REPL_ID'])delete base[k];
const pool=new pg.Pool({connectionString:base.DATABASE_URL});
const count=await pool.query('select count(*)::int as n from users');await pool.end();
if(count.rows[0].n!==0)throw new Error('A NEW EMPTY review database is required; this runner will not delete existing records');
let active;
const outcomes=[];
function run(args,env=base){const r=spawnSync(args[0],args.slice(1),{env,stdio:'inherit',timeout:120000});if(r.status!==0)throw new Error(`${args[0]} failed`)}
async function stop(){if(!active)return;const p=active;active=undefined;const exited=new Promise(r=>p.once('exit',r));p.kill('SIGTERM');await Promise.race([exited,new Promise(r=>setTimeout(r,5000))]);if(p.exitCode===null&&p.signalCode===null){p.kill('SIGKILL');await exited}}
async function start(env,mock=false){
 const throttlePool=new pg.Pool({connectionString:base.DATABASE_URL});await throttlePool.query("delete from auth_throttle");await throttlePool.end();
 active=spawn('node',mock?['--import','tsx','script/security-file-mock.mts']:['dist/index.cjs'],{env,stdio:'inherit'});
 for(let i=0;i<100;i++){if(active.exitCode!==null)throw new Error('Test server exited');try{await fetch(base.REVIEW_URL,{signal:AbortSignal.timeout(500)});return}catch{}await new Promise(r=>setTimeout(r,100))}
 throw new Error('Test server startup timeout');
}
function rejection(name,env,expected){const r=spawnSync('node',['dist/index.cjs'],{env,encoding:'utf8',timeout:10000});const pass=r.status!==null&&r.status!==0&&(r.stderr+r.stdout).includes(expected);outcomes.push({name,pass});if(!pass)throw new Error(name+' failed')}
try{
 run(['npm','run','check']);run(['npm','run','build']);
 run(['node','--import','tsx','script/security-compatibility-tests.mts']);
 run(['node','--import','tsx','script/security-service-tests.mts']);
 const restricted={...base,RESTRICTED_DEMO:'1',ENABLE_SETUP:'1',STORAGE_ENABLED:'1',PRIVATE_OBJECT_DIR:'/mock/private'};
 await start(restricted,true);run(['node','script/security-demo-tests.mjs'],restricted);await stop();
 const defaults={...base,RESTRICTED_DEMO:'1',REPL_ID:'unused-test-id'};
 await start(defaults);run(['node','script/security-default-tests.mjs'],defaults);await stop();
 run(['node','--import','tsx','-e',"import('./server/seed.ts').then(m=>m.seed()).then(()=>process.exit(0))"]);
 await start(base);run(['node','script/review-round4-tests.mjs'],{...base,REVIEW_TESTS_ALLOW:'1'});
 run(['node','--import','tsx','script/sla-breach-tests.mjs'],{...base,REVIEW_TESTS_ALLOW:'1'});await stop();
 rejection('Known seed passwords rejected',{...base,RESTRICTED_DEMO:'1'},'Known seed password found');
 const missing={...base};delete missing.SESSION_SECRET;rejection('Missing session secret rejected',missing,'SESSION_SECRET');
 rejection('Same session and setup secrets rejected',{...base,SETUP_SECRET:base.SESSION_SECRET},'Use different SESSION_SECRET');
 fs.mkdirSync('.security-results',{recursive:true});fs.writeFileSync('.security-results/startup.json',JSON.stringify({testedAt:new Date().toISOString(),results:outcomes,total:outcomes.length,passed:outcomes.filter(x=>x.pass).length},null,2));
}finally{await stop();console.log('ALL_TEST_APP_PROCESSES_STOPPED')}
