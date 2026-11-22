// Deterministic local schema and library compatibility checks. No provider calls.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as schemas from '../shared/schema';
import {z} from 'zod';
import {fromZodError} from 'zod-validation-error';
import ExcelJS from 'exceljs';
import {XMLParser,XMLBuilder} from 'fast-xml-parser';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
if(process.env.SECURITY_TEST_ALLOW!=='1')throw new Error('Explicit local test opt-in required');
const data=JSON.parse(fs.readFileSync('script/schema-compat-fixtures.json','utf8'));
const revive=(x:any):any=>x&&typeof x==='object'?(x.$fixtureDate?new Date(x.$fixtureDate):Array.isArray(x)?x.map(revive):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,revive(v)]))):x;
const results:any[]=[];
function check(name:string,pass:boolean){results.push({name,pass});console.log((pass?'PASS ':'FAIL ')+name)}
for(const f of data.fixtures){
 const schema=(schemas as any)[f.name];const parsed=schema.safeParse(revive(f.input));
 check(f.name+' accepts prior valid fixture',parsed.success);
 let same=false;if(parsed.success){try{assert.deepEqual(parsed.data,revive(f.expected));same=true}catch{}}
 check(f.name+' preserves normalized output',same);
 const bad=schema.safeParse(null);check(f.name+' rejects invalid object',!bad.success);
 let formatted=false;if(!bad.success){try{const message=fromZodError(bad.error).message;formatted=typeof message==='string'&&message.length>0}catch{}}
 check(f.name+' validation error formatter works',formatted);
}
check('User enum rejects unknown role',!schemas.insertUserSchema.safeParse({username:'Synthetic',password:'Synthetic only',name:'Synthetic',email:'synthetic@review.invalid',role:'unknown'}).success);
check('Project nested milestone type rejected',!schemas.insertProjectSchema.safeParse({name:'Synthetic',startDate:'2026-01-01',endDate:'2026-01-02',milestones:[{id:'m',title:'Synthetic',completed:'yes'}]}).success);
const project=schemas.insertProjectSchema.parse({name:'Synthetic',startDate:'2026-01-01',endDate:'2026-01-02',unknown:'not stored'});
check('Project omitted arrays retain defaults',Array.isArray(project.engineerIds)&&project.engineerIds.length===0&&Array.isArray(project.milestones)&&project.milestones.length===0);
check('Unknown object field stripped',!('unknown'in project));
check('Constrained array rejects oversized input',!z.array(z.string()).max(2).safeParse(['a','b','c']).success);
const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Synthetic');sheet.columns=[{header:'Name',key:'name'},{header:'Count',key:'count'}];sheet.addRow({name:'Synthetic review',count:3});
const buffer=await book.xlsx.writeBuffer();check('XLSX export writes ZIP buffer',buffer.byteLength>100);
const read=new ExcelJS.Workbook();await read.xlsx.load(buffer);check('XLSX roundtrip retains cells',read.getWorksheet('Synthetic')?.getCell('A2').value==='Synthetic review'&&read.getWorksheet('Synthetic')?.getCell('B2').value===3);
const xml=new XMLBuilder().build({root:{name:'Synthetic',count:3}});const parsedXML=new XMLParser().parse(xml);check('XML builder/parser compatible',parsedXML.root.name==='Synthetic'&&parsedXML.root.count===3);
const qs=require('qs');check('HTTP query parse remains compatible',qs.parse('items[0]=a&items[1]=b').items.join(',')==='a,b');
const uuid=require('uuid');check('UUID API still works for SDK/export dependencies',uuid.validate(uuid.v4()));
const glob=require('glob');check('Legacy glob consumer compatible with minimatch override',glob.sync('TEST-SUMMARY-*.json',{cwd:process.cwd()}).includes('TEST-SUMMARY-round5.json'));
fs.mkdirSync('.security-results',{recursive:true});fs.writeFileSync('.security-results/compatibility.json',JSON.stringify({testedAt:new Date().toISOString(),scope:'60 prior-version insert/select schema fixtures, normalization, rejection and error formatting; local library roundtrips only',baseline:data.baseline,results,total:results.length,passed:results.filter(x=>x.pass).length},null,2));process.exitCode=results.some(x=>!x.pass)?1:0;
