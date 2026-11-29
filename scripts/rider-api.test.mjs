import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import axios from 'axios';

const code=ts.transpileModule(readFileSync(new URL('../lib/riderAuth.ts',import.meta.url),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText;
function client(reply, platform='android'){
  const calls=[],vault=new Map();
  const instance=axios.create({adapter:async cfg=>{
    calls.push(cfg);
    const [status,data]=await reply(cfg);
    const res={status,data,headers:{},config:cfg,statusText:String(status)};
    if(status>=400)throw new axios.AxiosError('API error',undefined,cfg,null,res);
    return res;
  }});
  const modules={
    axios:{...axios,create:()=>instance},'react-native':{Platform:{OS:platform}},
    'expo-secure-store':{setItemAsync:async(k,v)=>vault.set(k,v),getItemAsync:async k=>vault.get(k),deleteItemAsync:async k=>vault.delete(k)},
    './environment':{apiUrl:p=>p},'./sessionStorage':{sessionStorage:{getItem:async()=>null}}
  };
  const ctx={exports:{},process:{env:{}},require:key=>modules[key],URL};
  vm.runInNewContext(code,ctx);
  return {api:ctx.exports,calls,vault};
}
const guest={accessToken:'one',refreshToken:'refresh1',user:{id:'rider',isGuest:true}};
test('signed out calls do not reach the network',async()=>{
  const c=client(()=>[500,{}]);await assert.rejects(c.api.riderRequest('rider/me'),/Sign in/);assert.equal(c.calls.length,0);
});
test('native stores only refresh in the vault and sends access token on rider calls',async()=>{
  const c=client(cfg=>cfg.url==='auth/guest'?[201,guest]:[200,[]]);await c.api.authenticate('guest');
  assert.deepEqual([...c.vault.values()],['refresh1']);assert.equal(c.api.currentSession().refreshToken,undefined);
  assert.deepEqual(await c.api.riderRequest('rider/feed/rides'),[]);assert.equal(c.calls.at(-1).headers.Authorization,'Bearer one');
});
test('parallel expired requests share one refresh and retry with the rotated token',async()=>{
  let rotations=0;const c=client(async cfg=>{
    if(cfg.url==='auth/guest')return [201,guest];
    if(cfg.url==='auth/refresh'){rotations++;await new Promise(r=>setTimeout(r,10));return [200,{...guest,accessToken:'two',refreshToken:'refresh2'}];}
    return cfg.headers.Authorization==='Bearer two'?[200,[]]:[401,{}];
  });await c.api.authenticate('guest');await Promise.all([c.api.riderRequest('rider/me'),c.api.riderRequest('rider/me')]);
  assert.equal(rotations,1);assert.deepEqual([...c.vault.values()],['refresh2']);
});
test('invalid refreshed credentials clear the session',async()=>{
 const c=client(cfg=>cfg.url==='auth/guest'?[201,guest]:[401,{message:'Expired'}]);await c.api.authenticate('guest');
 await assert.rejects(c.api.riderRequest('rider/me'),/Expired/);assert.equal(c.api.currentSession(),null);assert.equal(c.vault.size,0);
});
test('rate limits expose the retry delay without automatically retrying',async()=>{
 const c=client(()=>[429,{message:'Wait',retryAfter:44}]);await assert.rejects(c.api.authenticate('guest'),e=>e.retryAfter===44);assert.equal(c.calls.length,1);
});
test('browser auth never writes a token to the native vault',async()=>{
 const c=client(()=>[201,{user:guest.user,accessToken:'one'}],'web');await c.api.authenticate('guest');assert.equal(c.vault.size,0);
});
test('action body, maintenance, invalid payload and offline failures remain observable',async()=>{
 let mode=0;
 const c=client(cfg=>{
  if(cfg.url==='auth/guest')return [201,guest];
  if(mode===0)return [400,{message:'Ride is full'}];
  if(mode===1)return [503,{message:'Maintenance'}];
  if(mode===2)return [200,'invalid'];
  throw new Error('Offline');
 });await c.api.authenticate('guest');
 await assert.rejects(c.api.riderRequest('rider/actions',{operation:'join_ride'}),/full/);
 assert.equal(c.calls.at(-1).method,'post');assert.equal(JSON.parse(c.calls.at(-1).data).operation,'join_ride');
 for(const expected of [/Maintenance/,/invalid response/,/Offline/]){mode++;await assert.rejects(c.api.riderRequest('rider/me'),expected);}
});
