// Run against a NEW synthetic review DB and the local review server only.
import pg from 'pg';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import fs from 'node:fs';
const url = process.env.DATABASE_URL;
if (!url || !/round4|review/.test(new URL(url).pathname) || process.env.REVIEW_TESTS_ALLOW !== '1') throw new Error('Requires an explicitly allowed disposable review DB');
const pool = new pg.Pool({connectionString:url});
const root = process.env.REVIEW_URL || 'http://127.0.0.1:5104';
if (!/^http:\/\/127\.0\.0\.1:/.test(root)) throw new Error('Loopback review server only');
const results=[];
const output=process.env.REVIEW_RESULTS_DIR || '.review-results';
fs.mkdirSync(output,{recursive:true});
function check(name, pass, detail='') { results.push({name,pass:!!pass,detail}); console.log(`${pass?'PASS':'FAIL'} ${name}${pass?'':': '+detail}`); }
const ids = Object.fromEntries(['a','b','admin','manager','employee','engineer','maintenance','viewer','ticketA','ticketB','reportA','reportB','draftA','branchA','branchB','deviceA','deviceB','partA','partB'].map(k=>[k,`review4_${k}_${crypto.randomUUID()}`]));
const password=crypto.randomBytes(24).toString('hex'), hash=await bcrypt.hash(password,10);
for(const key of ['a','b']) await pool.query('insert into tenants(id,name,status) values($1,$2,$3)',[ids[key],`Review Company ${key.toUpperCase()}`,'active']);
const roles={admin:['admin',null,true,false],manager:['manager',ids.a,false,false],employee:['employee',ids.a,false,false],engineer:['engineer',null,false,true],maintenance:['maintenance_manager',null,false,false],viewer:['client_viewer',ids.a,false,false]};
const users={};
for(const [key,[role,tenantId,admin,engineer]] of Object.entries(roles)) {
 const r=await pool.query(`insert into users(id,username,password,name,email,role,tenant_id,is_system_admin,is_engineer) values($1::varchar,$1::text,$2,$3,$4,$5,$6,$7,$8) returning *`,[ids[key],hash,`Review ${key}`,`${key}@review.invalid`,role,tenantId,admin,engineer]);
 const u=r.rows[0]; users[key]={id:u.id,username:u.username,name:u.name,email:u.email,role:u.role,tenantId:u.tenant_id,isSystemAdmin:u.is_system_admin,isEngineer:u.is_engineer};
}
await pool.query('insert into engineer_company_assignments(id,engineer_id,company_id) values($1,$2,$3)',[crypto.randomUUID(),ids.engineer,ids.a]);
for(const k of ['A','B']) {
 const tenant=ids[k.toLowerCase()];
 await pool.query(`insert into branches(id,name,tenant_id) values($1,$2,$3)`,[ids['branch'+k],`Branch ${k}`,tenant]);
 await pool.query(`insert into tickets(id,title,description,tenant_id,created_by_user_id,priority) values($1,$2,$3,$4,$5,'high')`,[ids['ticket'+k],`Review ticket ${k}`,'Synthetic review',tenant,ids.admin]);
 await pool.query(`insert into devices(id,name,type,serial_number,model,tenant_id,location,purchase_date) values($1::varchar,$2,'laptop',$1::text,'Review',$3,'Review',now())`,[ids['device'+k],`Device ${k}`,tenant]);
 await pool.query(`insert into spare_parts(id,part_code,name,tenant_id) values($1::varchar,$1::text,$2,$3)`,[ids['part'+k],`Part ${k}`,tenant]);
 await pool.query(`insert into company_reports(id,tenant_id,engineer_id,title,problem_description,root_cause,solution,recommendations,status) values($1,$2,$3,$4,'Review','Review','Review','Review','published')`,[ids['report'+k],tenant,ids.engineer,`Report ${k}`]);
 await pool.query(`insert into ticket_messages(id,ticket_id,sender_id,text) values($1,$2,$3,'Synthetic message')`,[crypto.randomUUID(),ids['ticket'+k],ids.admin]);
}
await pool.query(`insert into company_reports(id,tenant_id,engineer_id,title,problem_description,root_cause,solution,recommendations,status) values($1,$2,$3,'Draft A','Review','Review','Review','Review','draft')`,[ids.draftA,ids.a,ids.engineer]);
const cookies={};
async function request(who,path,method='GET',body) {
 const r=await fetch(root+path,{method,headers:{...(cookies[who]?{Cookie:cookies[who]}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 let data;try{data=await r.json()}catch{data=null}
 return {status:r.status,data,headers:r.headers};
}
for(const who of ['admin','manager','employee','engineer','maintenance']) {
 const r=await request(who,'/api/auth/login','POST',{username:ids[who],password});
 check(`Login ${who}`,r.status===200,JSON.stringify(r));
 cookies[who]=r.headers.get('set-cookie')?.split(';')[0];
}
for(const [method,path,body] of [['GET','/api/sla-rules'],['POST','/api/sla-rules',{}],['GET','/api/projects']]) {
 const r=await request('none',path,method,body);check(`Unauthenticated ${method} ${path}`,r.status===401||r.status===403,String(r.status));
}
for(const who of ['manager','employee','engineer','maintenance']) {
 const r=await request(who,'/api/sla-rules','POST',{name:'No',priority:'high',responseTimeHours:2,resolutionTimeHours:8});
 check(`SLA write rejected ${who}`,r.status===403,String(r.status));
}
let r=await request('admin','/api/sla-rules');check('SLA read admin',r.status===200,JSON.stringify(r.data));
const rule=r.data?.find(x=>x.priority==='high');
if(rule){
 for(const [label,body] of [['negative hours',{responseTimeHours:-1}],['fractional hours',{responseTimeHours:1.5}],['wrong type',{responseTimeHours:'2'}],['resolution before response',{responseTimeHours:20,resolutionTimeHours:2}],['unknown field',{isSystemAdmin:true}]]){
  r=await request('admin',`/api/sla-rules/${rule.id}`,'PATCH',body);check(`SLA validation ${label}`,r.status===400,String(r.status));
 }
 r=await request('admin',`/api/sla-rules/${rule.id}`,'PATCH',{name:'Review high SLA',responseTimeHours:3,resolutionTimeHours:9});check('SLA valid save',r.status===200,JSON.stringify(r.data));
 r=await request('admin','/api/sla-rules','POST',{name:'Duplicate',priority:'high',responseTimeHours:3,resolutionTimeHours:9});check('Duplicate priority rejected',r.status===409,String(r.status));
}
r=await request('admin','/api/tickets','POST',{title:'Review SLA ticket',description:'Synthetic test',tenantId:ids.a,createdByUserId:ids.admin,priority:'high'});
check('New ticket created using stored SLA',r.status===201,JSON.stringify(r.data));
if(r.status===201){const t=r.data;check('New SLA 3h / 9h due dates',Math.abs((new Date(t.slaResponseDueAt)-new Date(t.createdAt))/3600000-3)<0.01 && Math.abs((new Date(t.slaResolveDueAt)-new Date(t.createdAt))/3600000-9)<0.01);
 for(const status of ['in_progress','resolved','closed']){const q=await request('admin',`/api/tickets/${t.id}`,'PATCH',{status});check(`Ticket lifecycle ${status}`,q.status===200&&q.data?.status===status,JSON.stringify(q.data));}
}
for(const who of ['manager','employee','engineer']){
 for(const path of [`/api/tickets/${ids.ticketB}`,`/api/tickets/${ids.ticketB}/messages`,`/api/tickets/${ids.ticketB}/events`,`/api/branches/${ids.branchB}`,`/api/reports/${ids.reportB}`]){
  const q=await request(who,path);check(`Cross-company denied ${who} ${path.split('/')[2]} ${path.split('/').at(-1).startsWith('review4')?'single':path.split('/').at(-1)}`,[403,404].includes(q.status),String(q.status));
 }
 for(const path of ['/api/tickets','/api/devices','/api/users','/api/spare-parts']){
  const q=await request(who,path);check(`Scoped list ${who} ${path}`,(path==='/api/spare-parts'&&who!=='manager') ? q.status===403 : q.status===200 && Array.isArray(q.data) && q.data.every(x=>!x.tenantId||x.tenantId===ids.a),JSON.stringify(q.data));
 }
}
for(const who of ['manager','employee','engineer']){const q=await request(who,'/api/projects');check(`Projects denied ${who}`,q.status===403,String(q.status));}
for(const who of ['admin','maintenance']){const q=await request(who,'/api/projects');check(`Projects staff ${who}`,q.status===200,String(q.status));}
r=await request('manager',`/api/reports/${ids.draftA}`);check('Client cannot read own-company draft',r.status===403||r.status===404,String(r.status));
r=await request('manager',`/api/reports/${ids.reportA}`,'PUT',{title:'No'});check('Client cannot edit report',r.status===403,String(r.status));
r=await request('manager',`/api/users/${ids.manager}`,'PATCH',{role:'admin'});check('Manager cannot promote self to IT admin',r.status===403,String(r.status));
r=await request('manager','/api/users','POST',{username:'no_'+crypto.randomUUID(),password:'not-a-real-account',name:'No',email:'none@review.invalid',role:'maintenance_manager',tenantId:ids.a});check('Manager cannot create IT staff',r.status===403,String(r.status));
// Direct SQL tests intentionally OMIT application tenant filters.
for(const who of ['manager','employee','engineer','viewer','maintenance','admin']){
 const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL ROLE itsource_app');
  const u=users[who], staff=who==='admin'||who==='maintenance';
  await c.query(`select set_config('app.user_id',$1,true),set_config('app.tenant_id',$2,true),set_config('app.is_staff',$3,true),set_config('app.is_engineer',$4,true)`,[u.id,u.tenantId||'',String(staff),String(who==='engineer')]);
  for(const table of ['tickets','branches','devices','spare_parts','company_reports']){
   const q=await c.query(`select tenant_id from ${table}`);check(`DB unfiltered SELECT ${who} ${table}`,staff?q.rows.some(x=>x.tenant_id===ids.b):q.rows.every(x=>x.tenant_id===ids.a));
  }
  if(!staff){const q=await c.query('update tickets set title=$1 where id=$2 returning id',['Unauthorized',ids.ticketB]);check(`DB cross-company UPDATE ${who}`,q.rowCount===0);}
  await c.query('ROLLBACK');
 }finally{c.release()}
}
const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL ROLE itsource_app');const q=await c.query('select id from tickets');check('DB empty identity denies all rows',q.rowCount===0);await c.query('ROLLBACK');const reset=await c.query("select current_user, current_setting('app.tenant_id',true) tenant");check('Transaction resets role and identity',reset.rows[0].current_user!=='itsource_app'&&!reset.rows[0].tenant);}finally{c.release()}
// Concurrent requests must never share an identity via the pool.
const concurrent=await Promise.all(Array.from({length:20},(_,i)=>request(i%2?'admin':'employee','/api/tickets').then(q=>({q,staff:!!(i%2)}))));check('20 concurrent requests keep company contexts separate',concurrent.every(({q,staff})=>q.status===200&&(staff||q.data.every(t=>t.tenantId===ids.a))));
// SQL writes and linked-child probes, all rolled back.
for (const who of ['manager','engineer','viewer']) {
 const c=await pool.connect();try{
  await c.query('BEGIN');await c.query('SET LOCAL ROLE itsource_app');const u=users[who];
  await c.query("select set_config('app.user_id',$1,true),set_config('app.tenant_id',$2,true),set_config('app.is_staff','false',true),set_config('app.is_engineer',$3,true)",[u.id,u.tenantId||'',String(who==='engineer')]);
  const del=await c.query('delete from tickets where id=$1 returning id',[ids.ticketB]);check(`DB cross-company DELETE ${who}`,del.rowCount===0);
  for(const [label,query,args] of [
   ['INSERT foreign ticket',"insert into tickets(id,title,description,tenant_id,created_by_user_id) values($1,'Denied','Denied',$2,$3)",[crypto.randomUUID(),ids.b,u.id]],
   ['MOVE ticket to foreign company','update tickets set tenant_id=$1 where id=$2',[ids.b,ids.ticketA]],
   ['INSERT foreign message',"insert into ticket_messages(id,ticket_id,sender_id,text) values($1,$2,$3,'Denied')",[crypto.randomUUID(),ids.ticketB,u.id]],
   ['SPOOF child company',"insert into ticket_events(id,tenant_id,ticket_id,type) values($1,$2,$3,'CREATED')",[crypto.randomUUID(),ids.a,ids.ticketB]]]){
    await c.query('SAVEPOINT probe');let denied=false;try{await c.query(query,args)}catch(e){denied=e.code==='42501'}await c.query('ROLLBACK TO SAVEPOINT probe');check(`DB ${label} ${who}`,denied);
  }
  await c.query('ROLLBACK');
 }finally{c.release()}
}
// Role changes take effect before the old session can use another endpoint.
await pool.query("update users set role='employee',tenant_id=$1 where id=$2",[ids.a,ids.maintenance]);
r=await request('maintenance','/api/projects');check('Stale staff session loses privilege immediately',r.status===403,String(r.status));
await pool.query("update users set role='maintenance_manager',tenant_id=null where id=$1",[ids.maintenance]);
await pool.query("update users set status='inactive' where id=$1",[ids.employee]);
r=await request('employee','/api/tickets');check('Inactive account session rejected immediately',r.status===401,String(r.status));
await pool.query("update users set status='active' where id=$1",[ids.employee]);
// Refresh employee login for browser checks after deliberate session revocation.
// Login test already used five requests, so use the manager session for tenant
// page smoke checks; employee browser phase logs in separately after restart.
delete cookies.employee;
if(process.env.REVIEW_BROWSER_STATE_PATH) fs.writeFileSync(output+'/review-password.txt',password,{mode:0o600});
if(process.env.REVIEW_BROWSER_STATE_PATH) fs.writeFileSync(process.env.REVIEW_BROWSER_STATE_PATH,JSON.stringify({users,cookies,ids}),{mode:0o600});
fs.writeFileSync(output+'/api-results.json',JSON.stringify({testedAt:new Date().toISOString(),results,passed:results.filter(x=>x.pass).length,total:results.length},null,2));
await pool.end();
process.exitCode=results.some(x=>!x.pass)?1:0;
