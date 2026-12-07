import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeBastion,specialSlots,facilitySummary,summarizeOwner,ownershipFor,ownershipPatch,rosterChange} from "../scripts/model.mjs";
test("bastion data deduplicates owners and validates document IDs",()=>{
 const id="abcdefghijklmnop";assert.deepEqual(normalizeBastion({name:"  Keep ",owners:[id,id,"bad"],sceneId:"bad"}),{name:"Keep",description:"",cover:"",owners:[id],residents:[],sceneId:""});
});
test("staff assignments enforce capacity and uniqueness and preserve existing native UUIDs",()=>{
 const a="Actor.abcdefghijklmnop",b="Actor.1234567890123456",c="Compendium.foo.bar.Actor.abcdefghijklmnop";
 assert.deepEqual(rosterChange([c],a,2),[c,a]);assert.equal(rosterChange([a],a,2),null);assert.equal(rosterChange([a],b,1),null);assert.equal(rosterChange([],b,0),null);assert.equal(rosterChange([],"bad",2),null);assert.deepEqual(rosterChange([a,c],c,0,true),[a]);
 assert.deepEqual(normalizeBastion({residents:[a,a,"bad",b]}).residents,[a,b]);
});
test("native special facility capacity follows D&D 2024 levels",()=>{
 assert.deepEqual([1,5,8,9,13,17,20].map(specialSlots),[0,2,2,4,5,6,6]);
});
test("facility summaries preserve native construction and order information",()=>{
 const f=facilitySummary({id:"one",name:"Workshop",system:{type:{value:"special"},order:"craft",progress:{value:3,max:7},hirelings:{value:["a","b"],max:2},defenders:{value:["c"],max:4}}});
 assert.equal(f.built,true);assert.equal(f.progress.pct,43);assert.equal(f.hirelings,2);assert.equal(f.defenders,1);
 const owner=summarizeOwner({id:"a",name:"A",system:{details:{level:9}},items:[{id:"f",type:"facility",system:{type:{value:"special"}}},{id:"sword",type:"weapon"}]});
 assert.equal(owner.special,1);assert.equal(owner.slots,4);assert.equal(owner.facilities.length,1);
});
test("only linked character owners receive observer access",()=>{
 const owners=[{id:"hero"}],users=[{id:"gm",isGM:true},{id:"owner"},{id:"stranger"}];
 assert.deepEqual(ownershipFor(owners,users,(a,u)=>a.id==="hero"&&u.id==="owner"),{default:0,owner:2});
 assert.deepEqual(ownershipPatch({default:0,former:2},{default:0,owner:2}),{"ownership.-=former":null,"ownership.owner":2});
});
