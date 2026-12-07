const bounded=(v,max)=>String(v??"").trim().slice(0,max);
export function normalizeBastion(data={}){
 const owners=Array.isArray(data.owners)?[...new Set(data.owners.filter(v=>typeof v==="string"&&/^[A-Za-z0-9]{16}$/.test(v)))]:[];
 const residents=Array.isArray(data.residents)?[...new Set(data.residents.filter(v=>typeof v==="string"&&/^Actor\.[A-Za-z0-9]{16}$/.test(v)))]:[];
 return {name:bounded(data.name,120),description:bounded(data.description,4000),cover:bounded(data.cover,500),owners,residents,sceneId:typeof data.sceneId==="string"&&/^[A-Za-z0-9]{16}$/.test(data.sceneId)?data.sceneId:""};
}
export function rosterChange(values,uuid,max,remove=false){
 const current=Array.isArray(values)?[...values]:[];
 if(remove)return current.filter(v=>v!==uuid);
 if(typeof uuid!=="string"||!/^Actor\.[A-Za-z0-9]{16}$/.test(uuid)||current.includes(uuid)||current.length>=Number(max||0))return null;
 return [...current,uuid];
}
export function specialSlots(level){
 const n=Number(level)||0;return n>=17?6:n>=13?5:n>=9?4:n>=5?2:0;
}
export function facilitySummary(item){
 const s=item.system??{},max=Math.max(0,Number(s.progress?.max)||0),value=Math.min(max,Math.max(0,Number(s.progress?.value)||0));
 return {id:item.id,name:item.name,img:item.img,type:s.type?.value??"basic",subtype:s.type?.subtype??"",size:s.size??"cramped",order:s.order??"",built:s.type?.value==="special"||!!s.building?.built,disabled:!!s.disabled,
   progress:max?{value,max,pct:Math.round(value/max*100),order:s.progress?.order??""}:null,
   hirelings:Array.isArray(s.hirelings?.value)?s.hirelings.value.length:0,hirelingMax:Number(s.hirelings?.max)||0,
   defenders:Array.isArray(s.defenders?.value)?s.defenders.value.length:0,defenderMax:Number(s.defenders?.max)||0};
}
export function summarizeOwner(actor){
 const level=Number(actor.system?.details?.level??0)||0,facilities=Array.from(actor.items??[]).filter(i=>i.type==="facility").map(facilitySummary);
 return {id:actor.id,name:actor.name,img:actor.img,level,facilities,basic:facilities.filter(f=>f.type==="basic").length,special:facilities.filter(f=>f.type==="special").length,slots:specialSlots(level),hirelings:facilities.reduce((n,f)=>n+f.hirelings,0),defenders:facilities.reduce((n,f)=>n+f.defenders,0)};
}
export function ownershipFor(owners,users,canOwn){
 const ownership={default:0};
 for(const u of users)if(!u.isGM&&owners.some(a=>canOwn(a,u)))ownership[u.id]=2;
 return ownership;
}
export function ownershipPatch(previous={},next={}){
 const patch={};
 for(const k of Object.keys(previous))if(!Object.hasOwn(next,k))patch["ownership.-="+k]=null;
 for(const [k,v] of Object.entries(next))if(previous[k]!==v)patch["ownership."+k]=v;
 return patch;
}
