import test from "node:test";
import assert from "node:assert/strict";
import {issueCode, confirmCode} from "../lib/portfolio-auth.mjs";

const env = {PORTFOLIO_TEST_OTP:"enabled",PORTFOLIO_TEST_INBOXES:" scout@example.test, riya@example.test "};
const config = {mode:"synthetic"};
const email = "riya@example.test";
test("email is off by default and unavailable in production or for other addresses",async()=>{
  let count=0;
  const send=async()=>{count++;return {ok:true}};
  for (const [backend,settings,address] of [
    [config,{},email],[null,env,email],[{mode:"production"},env,email],
    [config,{...env,VERCEL_ENV:"production"},email],[config,env,"someone@example.test"]
  ]) {
    assert.equal(await issueCode(backend,settings,send,address,true),"disabled");
    assert.equal(await confirmCode(backend,settings,send,address,"123456"),null);
  }
  assert.equal(count,0);
});
test("only a Scout invitation can provision a new test account",async()=>{
  const calls=[];
  const send=async(path,token,body)=>{calls.push([path,token,body]);return {ok:true}};
  assert.equal(await issueCode(config,env,send,email),"requested");
  await issueCode(config,env,send,email,true);
  assert.deepEqual(calls,[false,true].map(create_user=>["/auth/v1/otp",undefined,{email,create_user}]));
  assert.equal(await issueCode(config,env,async()=>({ok:false}),email,true),"retry");
  assert.equal(await issueCode(config,env,async()=>{throw Error()},email,true),"retry");
});
test("only the verified matching identity receives a bounded session",async()=>{
  const check=(extra={},code="123456")=>confirmCode(config,env,async(path,token,body)=>{
    if(path==="/auth/v1/verify"){
      assert.deepEqual(body,{type:"email",email,token:code});
      return Response.json({user:{id:"member"},access_token:"test-session",expires_in:3600});
    }
    assert.equal(path,"/auth/v1/user");assert.equal(token,"test-session");
    return Response.json({id:"member",email,email_confirmed_at:"confirmed",...extra});
  },email,code);
  assert.deepEqual(await check(),{token:"test-session",maxAge:1800});
  for(const extra of [{id:"other"},{email:"other@example.test"},{email_confirmed_at:null}])
    assert.equal(await check(extra),null);
  assert.equal(await check({},"bad"),null);
});
