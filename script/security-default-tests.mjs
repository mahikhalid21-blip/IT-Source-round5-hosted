// Checks default-off switches against the actual built production server,
// kept on loopback. No external storage adapter or keys are used.
import pg from 'pg';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import fs from 'node:fs';
if(process.env.SECURITY_TEST_ALLOW!=='1'||!process.env.REVIEW_URL?.startsWith('http://127.0.0.1:')||!/review/.test(new URL(process.env.DATABASE_URL).pathname))throw new Error('Disposable loopback only');
const results=[];const check=(name,pass)=>{results.push({name,pass:!!pass});console.log((pass?'PASS ':'FAIL ')+name)};
const root=process.env.REVIEW_URL;
let r=await fetch(root+'/api/setup/init-admin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'not-created',password:crypto.randomBytes(16).toString('hex'),setupKey:process.env.SETUP_SECRET})});
check('Hosted setup disabled without ENABLE_SETUP',r.status===403);
r=await fetch(root+'/api/login');check('Social login disabled without explicit opt-in',r.status===503);
for(const path of ['/.env','/server/routes.ts','/script/security-demo-tests.mjs']){
 r=await fetch(root+path);const body=await r.text();
 check('No private source served at '+path,!body.includes(process.env.SESSION_SECRET)&&!body.includes(process.env.SETUP_SECRET)&&!body.includes('app.post(')&&!body.includes('new pg.Pool'));
}
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});const password=crypto.randomBytes(24).toString('hex');const hash=await bcrypt.hash(password,10);
await pool.query(`insert into users(id,username,password,name,email,role,is_system_admin) values('default_probe','default-probe',$1,'Synthetic probe','probe@review.invalid','admin',true)`,[hash]);
r=await fetch(root+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'default-probe',password})});check('Built production login works on loopback',r.status===200);const cookie=r.headers.get('set-cookie')?.split(';')[0];
for(const [method,path,body]of [['POST','/api/uploads/request-url',{name:'probe.txt',size:14,contentType:'text/plain'}],['GET','/api/secretary/files'],['GET','/objects/uploads/user/default_probe/12345678-1234-1234-1234-123456789abc']]){
 r=await fetch(root+path,{method,headers:{cookie,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});check('Storage disabled by default '+path,r.status===503);
}
await pool.end();fs.mkdirSync('.security-results',{recursive:true});fs.writeFileSync('.security-results/defaults.json',JSON.stringify({testedAt:new Date().toISOString(),scope:'Built production server on loopback, restricted defaults',results,passed:results.filter(x=>x.pass).length,total:results.length},null,2));process.exitCode=results.some(x=>!x.pass)?1:0;
