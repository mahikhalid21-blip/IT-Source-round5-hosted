// Local-only regression tests. Uses a NEW disposable DB; creates synthetic users.
import pg from 'pg';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import fs from 'node:fs';
const root = process.env.REVIEW_URL || 'http://127.0.0.1:5110';
if (process.env.SECURITY_TEST_ALLOW !== '1' || !/^http:\/\/127\.0\.0\.1:\d+$/.test(root) || !/review/.test(new URL(process.env.DATABASE_URL).pathname)) throw new Error('Disposable loopback review only');
const pool = new pg.Pool({connectionString:process.env.DATABASE_URL});
const results=[];
function check(name, pass, detail='') { results.push({name,pass:!!pass,detail}); console.log(`${pass?'PASS':'FAIL'} ${name}`); }
const cookies={};
async function req(who,path,method='GET',body) {
 const r=await fetch(root+path,{method,headers:{...(cookies[who]?{cookie:cookies[who]}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual'});
 const text=await r.text();let data;try{data=JSON.parse(text)}catch{data=text}
 return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
}
for (const path of ['/api/tickets','/api/users','/api/sla-rules','/api/uploads/request-url','/objects/uploads/tenant/company-a/12345678-1234-1234-1234-123456789abc','/api/secretary/files','/api/admin/dashboard/summary']) {
 const r=await req('none',path,path.includes('request-url')?'POST':'GET',{name:'test.txt',size:14,contentType:'text/plain'} && (path.includes('request-url')?{name:'test.txt',size:14,contentType:'text/plain'}:undefined));
 check('Anonymous blocked '+path,r.status===401);
}
for (const [path,method,body] of [['/api/public/tenants','GET'],['/api/public/tenants/company-a/user-count','GET'],['/api/public/register','POST',{tenantId:'company-a',name:'Intruder',username:'intruder',password:'not-real-12345'}]]) {
 check('Hosted public route disabled '+path,(await req('none',path,method,body)).status===403);
}
const password=crypto.randomBytes(24).toString('hex');
const setupBody={username:'security-admin',password,name:'Synthetic admin',email:'admin@review.invalid',setupKey:process.env.SETUP_SECRET};
check('Bad setup key denied',(await req('none','/api/setup/init-admin','POST',{...setupBody,setupKey:'invalid'})).status===403);
const races=await Promise.all([req('none','/api/setup/init-admin','POST',setupBody),req('none','/api/setup/init-admin','POST',setupBody)]);
check('Atomic first-admin creation',races.map(x=>x.status).sort().join(',')==='201,409',races.map(x=>x.status).join(','));
const n=await pool.query('select count(*)::int as n from users where is_system_admin=true');
check('Exactly one first admin',n.rows[0].n===1);
const hash=await bcrypt.hash(password,10);
for (const id of ['company-a','company-b']) await pool.query('insert into tenants(id,name) values($1::varchar,$1::text)',[id]);
const defs={a:['employee','company-a',false],b:['employee','company-b',false],engineer:['engineer',null,true],tenantadmin:['admin','company-a',false]};
for (const [key,[role,tenant,eng]] of Object.entries(defs)) await pool.query(`insert into users(id,username,password,name,email,role,tenant_id,is_engineer) values($1::varchar,$1::text,$2,$1::text,$3,$4,$5,$6)`,['sec_'+key,hash,key+'@review.invalid',role,tenant,eng]);
await pool.query("insert into engineer_company_assignments(id,engineer_id,company_id) values('sec_assignment','sec_engineer','company-a')");
for(const who of ['admin','a','b','engineer','tenantadmin']) {
 const r=await req(who,'/api/auth/login','POST',{username:who==='admin'?'security-admin':'sec_'+who,password});
 check('Restricted login '+who,r.status===200);cookies[who]=r.cookie;
}
const body={name:'synthetic.txt',size:14,contentType:'text/plain'};
const upload=await req('a','/api/uploads/request-url','POST',body);
check('Own tenant upload succeeds',upload.status===200, String(upload.status));
const ownPath=upload.data.objectPath;
check('Upload bound to tenant from session',typeof ownPath==='string' && ownPath.startsWith('/objects/uploads/tenant/company-a/'));
const spoof=await req('a','/api/uploads/request-url','POST',{...body,tenantId:'company-b'});
check('Client cannot select foreign upload tenant',spoof.status===200 && spoof.data.objectPath.startsWith('/objects/uploads/tenant/company-a/'));
if(typeof ownPath==='string') {
 for(const [who,expected] of [['a',200],['b',403],['engineer',200],['admin',200]]) check('Tenant file read '+who,(await req(who,ownPath)).status===expected);
 const r=await req('a',ownPath);check('Authorized download private',r.headers.get('cache-control')==='private, no-store');
}
check('Engineer cannot upload to unassigned company',(await req('engineer','/api/uploads/request-url','POST',{...body,tenantId:'company-b'})).status===403);
const personal=await req('admin','/api/uploads/request-url','POST',body);
check('Staff personal upload succeeds',personal.status===200 && personal.data.objectPath.startsWith('/objects/uploads/user/'));
if(personal.data.objectPath) check('Tenant cannot read staff private object',(await req('a',personal.data.objectPath)).status===403);
for (const path of ['/objects/uploads/old-uuid','/objects/secretary/secret.txt','/objects/uploads/tenant/company-b/12345678-1234-1234-1234-123456789abc','/objects/uploads/tenant/company-a/not-a-uuid']) check('Unowned or invalid file path denied '+path,(await req('a',path)).status===403);
for (const [method,path,body] of [['GET','/api/secretary/files'],['POST','/api/secretary/files/upload',{name:'test.txt'}],['POST','/api/secretary/files/upload-url',{name:'test.txt'}],['GET','/api/secretary/files/download/mock/private/secretary/test.txt'],['DELETE','/api/secretary/files/mock/private/secretary/test.txt']]) {
 check('Tenant admin denied shared secretary '+method+path,(await req('tenantadmin',path,method,body)).status===403);
 check('IT admin shared secretary '+method+path,(await req('admin',path,method,body)).status===200);
}
check('Secretary foreign bucket denied',(await req('admin','/api/secretary/files/download/other/private/secretary/test.txt')).status===403);
check('Secretary foreign prefix denied',(await req('admin','/api/secretary/files/download/mock/private/uploads/test.txt')).status===403);
check('Hosted weak new password denied',(await req('admin','/api/users','POST',{username:'weak-test',password:'admin123',name:'Weak',email:'weak@review.invalid',role:'employee',tenantId:'company-a'})).status===400);
// Existing sessions must lose access before any storage call after account disable.
await pool.query("update users set status='inactive' where id='sec_a'");
if(ownPath) check('Inactive file session denied',(await req('a',ownPath)).status===401);
await pool.end();
fs.mkdirSync('.security-results',{recursive:true});
fs.writeFileSync('.security-results/results.json',JSON.stringify({testedAt:new Date().toISOString(),scope:'Local mocked storage adapter, real PostgreSQL and app routes',results,total:results.length,passed:results.filter(x=>x.pass).length},null,2));
process.exitCode=results.some(x=>!x.pass)?1:0;
