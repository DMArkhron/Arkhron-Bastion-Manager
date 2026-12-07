import {LANGUAGES,t} from "./i18n.mjs";
import {normalizeBastion,summarizeOwner,ownershipFor,ownershipPatch,rosterChange} from "./model.mjs";
const ID="arkhron-bastion-manager";
const tr=key=>t(key,game.settings.get(ID,"language"));
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
const Base=HandlebarsApplicationMixin(ApplicationV2);
const gm=()=>!!game.user?.isGM;
const metadata=doc=>doc.getFlag(ID,"bastion");
const allowed=doc=>!!metadata(doc)&&(gm()||doc.testUserPermission(game.user,"OBSERVER"));
const documents=()=>game.journal.filter(allowed).sort((a,b)=>a.name.localeCompare(b.name));
const allOwners=ids=>ids.map(id=>game.actors.get(id)).filter(a=>a?.type==="character");
const readable=a=>gm()||a.testUserPermission(game.user,"OBSERVER");
const canOwn=(a,u)=>a.testUserPermission(u,"OWNER");
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ownership=owners=>ownershipFor(allOwners(owners),Array.from(game.users),canOwn);
const label=(namespace,key)=>{if(!key)return "—";const k=namespace+key;return game.i18n.has(k)?game.i18n.localize(k):key;};
let app=null;
async function rosterEntries(ids=[]){return Promise.all(ids.map(async uuid=>{let actor;try{actor=await fromUuid(uuid);}catch{}const visible=actor&&readable(actor);return {uuid,name:visible?actor.name:tr("Private or missing actor"),img:visible?actor.img:null,visible};}));}
async function pickNPC(excluded=[]){
 const actors=game.actors.filter(a=>a.type==="npc"&&readable(a)&&!excluded.includes(a.uuid)).sort((a,b)=>a.name.localeCompare(b.name));
 if(!actors.length){ui.notifications.warn(tr("No eligible NPCs."));return null;}
 const options=actors.map(a=>`<option value="${escape(a.uuid)}">${escape(a.name)}</option>`).join("");
 return foundry.applications.api.DialogV2.wait({window:{title:tr("Assign NPC")},content:`<label>${tr("Assign NPC")}<select name="npc">${options}</select></label>`,buttons:[{action:"save",label:tr("Save"),default:true,callback:(event,button)=>button.form.elements.npc.value},{action:"cancel",label:tr("Cancel"),callback:()=>null}],rejectClose:false});
}
function nativeFacility(owner,facility){
 const actor=game.actors.get(owner.id),item=actor?.items.get(facility.id);
 const actions=Array.from(item?.system.activities??[]).filter(a=>a.type==="order").map(a=>({id:a.id,name:a.name,enabled:!!a.canUse&&!facility.progress}));
 const facilityType=CONFIG.DND5E.facilities?.types?.[facility.type];
 const typeLabel=facilityType?.label?game.i18n.localize(facilityType.label):facility.type;
 const sizeConfig=CONFIG.DND5E.facilities?.sizes?.[facility.size];
 const orderConfig=CONFIG.DND5E.facilities?.orders?.[facility.order];
 return {...facility,ownerId:owner.id,editable:!!actor?.isOwner,actions,typeLabel,sizeLabel:sizeConfig?.label?game.i18n.localize(sizeConfig.label):facility.size,
   orderLabel:orderConfig?.label?game.i18n.localize(orderConfig.label):label("DND5E.FACILITY.Orders.",facility.order),
   status:tr(facility.disabled?"Disabled":facility.built?"Operational":"Under construction"),statusClass:facility.disabled?"disabled":facility.built?"ready":"building"};
}
async function folder(){
 return game.folders.find(f=>f.type==="JournalEntry"&&f.getFlag(ID,"root")===true)??await Folder.create({name:"Arkhron — Bastions",type:"JournalEntry",flags:{[ID]:{root:true}}});
}
async function saveBastion(doc,data){
 if(!gm())return;
 const clean=normalizeBastion(data);
 clean.owners=allOwners(clean.owners).map(a=>a.id);
 if(!clean.name||!clean.owners.length){ui.notifications.warn(tr("Select at least one owner and enter a name."));return;}
 if(clean.sceneId&&!game.scenes.get(clean.sceneId))clean.sceneId="";
 // Native journal ownership grants linked character owners read access without giving them editing rights.
 const update={name:clean.name,ownership:ownership(clean.owners),flags:{[ID]:{bastion:clean}}};
 if(doc&&allowed(doc)){const {ownership:next,...rest}=update;await doc.update({...rest,...ownershipPatch(doc.ownership,next)});return doc;}
 const parent=await folder();return JournalEntry.create({...update,folder:parent.id});
}
class BastionDashboard extends Base{
 static DEFAULT_OPTIONS={id:"arkhron-bastion-dashboard",classes:["abm-app"],window:{title:"Bastion Manager",resizable:true},position:{width:920,height:680}};
 static PARTS={main:{template:"modules/"+ID+"/templates/dashboard.hbs"}};
 constructor(){super();this.selectedId=null;this.activeTab="overview";this.editing=false;}
 get title(){return tr("Bastion Manager");}
 async _prepareContext(){
  const docs=documents(),doc=docs.find(d=>d.id===this.selectedId)??docs[0];
  if(doc)this.selectedId=doc.id;
  const meta=doc?metadata(doc):null,owners=meta?allOwners(meta.owners).filter(readable).map(summarizeOwner):[];
  for(const owner of owners){owner.editable=!!game.actors.get(owner.id)?.isOwner;owner.facilities=owner.facilities.map(f=>nativeFacility(owner,f));}
  const facilities=owners.flatMap(o=>o.facilities),scene=meta?.sceneId?game.scenes.get(meta.sceneId):null;
  if(this.activeTab==="inhabitants")for(const facility of facilities){const item=game.actors.get(facility.ownerId)?.items.get(facility.id);facility.staff=await Promise.all(["hirelings","defenders"].map(async key=>({key,label:tr(key==="hirelings"?"Hirelings":"Defenders"),entries:await rosterEntries(item?.system[key]?.value??[]),max:Number(item?.system[key]?.max)||0,canAdd:facility.editable&&Number(item?.system[key]?.max)>(item?.system[key]?.value?.length??0)})));}
  const residents=this.activeTab==="inhabitants"?await rosterEntries(meta?.residents??[]):[];
  const sceneVisible=scene&&(gm()||scene.visible);
  const editDoc=this.editing==="new"?null:doc,edit=editDoc?metadata(editDoc):normalizeBastion({});
  return {gm:gm(),editing:!!this.editing,hasBastion:!!doc,selected:doc?{...meta,id:doc.id,name:doc.name}:null,
    bastions:docs.map(d=>({id:d.id,name:d.name,active:d.id===doc?.id,cover:metadata(d)?.cover})),
    tabs:[["overview","Overview","fa-house"],["facilities","Facilities","fa-hammer"],["inhabitants","Inhabitants","fa-people-group"],["map","Map","fa-map"]].map(([id,label,icon])=>({id,label:tr(label),icon,active:id===this.activeTab})),
    overview:this.activeTab==="overview",facilitiesTab:this.activeTab==="facilities",inhabitants:this.activeTab==="inhabitants",mapTab:this.activeTab==="map",
    owners,facilities,residents,counts:{basic:owners.reduce((n,o)=>n+o.basic,0),special:owners.reduce((n,o)=>n+o.special,0),hirelings:owners.reduce((n,o)=>n+o.hirelings,0),defenders:owners.reduce((n,o)=>n+o.defenders,0)},
    scene:sceneVisible?{id:scene.id,name:scene.name,img:scene.background?.src}:null,
    edit,editTitle:tr(editDoc?"Edit bastion":"New bastion"),characters:gm()?game.actors.filter(a=>a.type==="character").sort((a,b)=>a.name.localeCompare(b.name)).map(a=>({id:a.id,name:a.name,img:a.img,checked:edit.owners.includes(a.id)})):[],
    scenes:gm()?game.scenes.map(s=>({id:s.id,name:s.name,selected:s.id===edit.sceneId})):[]};
 }
 _onRender(ctx,opts){
  super._onRender(ctx,opts);const root=this.element;
  const on=(selector,fn)=>{for(const el of root.querySelectorAll(selector))el.addEventListener("click",fn);};
  on("[data-bastion]",e=>{this.selectedId=e.currentTarget.dataset.bastion;this.editing=false;this.render();});
  on("[data-tab]",e=>{this.activeTab=e.currentTarget.dataset.tab;this.render();});
  on("[data-new]",()=>{if(gm()){this.editing="new";this.render();}});
  on("[data-edit]",()=>{if(gm()){this.editing="edit";this.render();}});
  on("[data-cancel]",()=>{this.editing=false;this.render();});
  on("[data-owner]",e=>{const a=game.actors.get(e.currentTarget.dataset.owner);if(a&&readable(a))a.sheet.render({force:true});});
  on("[data-facility]",e=>{const a=game.actors.get(e.currentTarget.dataset.actor),item=a?.items.get(e.currentTarget.dataset.facility);if(a&&readable(a)&&item?.type==="facility")item.sheet.render({force:true});});
  const linked=id=>{const doc=game.journal.get(this.selectedId),a=game.actors.get(id);return doc&&allowed(doc)&&metadata(doc).owners.includes(id)&&a?.isOwner?a:null;};
  const run=async fn=>{try{await fn();}catch(err){console.error(ID,err);ui.notifications.warn(tr("Action unavailable."));}};
  on("[data-add-basic]",e=>run(async()=>{
   const actor=linked(e.currentTarget.dataset.addBasic);if(!actor)return;
   const types=CONFIG.DND5E.facilities.types.basic.subtypes??{};
   const options=Object.entries(types).map(([key,value])=>`<option value="${escape(key)}">${escape(game.i18n.localize(value))}</option>`).join("");
   const value=await foundry.applications.api.DialogV2.wait({window:{title:tr("New basic facility")},content:`<label>${tr("Name")}<input name="name" required maxlength="120"></label><label>${tr("Basic facilities")}<select name="subtype">${options}</select></label>`,buttons:[{action:"save",label:tr("Save"),default:true,callback:(event,button)=>({name:button.form.elements.name.value.trim(),subtype:button.form.elements.subtype.value})},{action:"cancel",label:tr("Cancel")}],rejectClose:false});
   if(!value?.name||!linked(actor.id))return;
   await actor.createEmbeddedDocuments("Item",[{name:value.name,type:"facility",system:{type:{value:"basic",subtype:value.subtype},size:"cramped",building:{built:false,size:"cramped"}}}]);
  }));
  for(const zone of root.querySelectorAll("[data-facility-drop]")){
   zone.addEventListener("dragover",e=>e.preventDefault());
   zone.addEventListener("drop",e=>{e.preventDefault();e.stopPropagation();run(async()=>{
    const actor=linked(zone.dataset.facilityDrop);if(!actor)return;
    const data=TextEditor.getDragEventData(e);if(data.type!=="Item")return;
    const item=await Item.implementation.fromDropData(data);if(item?.type!=="facility"||item.parent||!readable(item)||!linked(actor.id))throw Error("Invalid facility");
    if(item.system.type.value==="special"){const owner=summarizeOwner(actor);if(owner.special>=owner.slots||owner.level<item.system.level)throw Error("Facility requirement");}
    const source=item.toObject();delete source._id;delete source.folder;delete source.ownership;source.system.hirelings.value=[];source.system.defenders.value=[];source.system.progress={value:0,max:null,order:""};
    await actor.createEmbeddedDocuments("Item",[source]);
   });});
  }
  on("[data-order]",e=>run(async()=>{const d=e.currentTarget.dataset,actor=linked(d.actor),item=actor?.items.get(d.item),activity=item?.system.activities.get(d.order);if(item?.type!=="facility"||activity?.type!=="order"||!activity.canUse||item.system.progress.max)return;await activity.use();}));
  on("[data-staff]",e=>run(async()=>{
   const d=e.currentTarget.dataset;if(!["hirelings","defenders"].includes(d.staff))return;
   const actor=linked(d.actor),item=actor?.items.get(d.item);if(item?.type!=="facility")return;
   const remove=d.remove==="true",uuid=remove?d.uuid:await pickNPC(item.system[d.staff].value);if(!uuid||!linked(actor.id))return;
   if(!remove){const npc=await fromUuid(uuid);if(npc?.type!=="npc"||!readable(npc))return;}
   const current=item.system[d.staff],next=rosterChange(current.value,uuid,current.max,remove);if(!next)throw Error("Capacity or duplicate");await item.update({[`system.${d.staff}.value`]:next});
  }));
  on("[data-resident]",e=>run(async()=>{
   if(!gm())return;const doc=game.journal.get(this.selectedId);if(!doc||!allowed(doc))return;
   const d=e.currentTarget.dataset,remove=d.resident==="remove",uuid=remove?d.uuid:await pickNPC(metadata(doc).residents??[]);if(!uuid)return;
   const current=metadata(doc).residents??[],next=rosterChange(current,uuid,1000,remove);if(next)await doc.setFlag(ID,"bastion.residents",next);
  }));
  on("[data-npc]",e=>run(async()=>{const npc=await fromUuid(e.currentTarget.dataset.npc);if(npc&&readable(npc))npc.sheet.render({force:true});}));
  on("[data-scene]",e=>{const scene=game.scenes.get(e.currentTarget.dataset.scene);if(scene&&(gm()||scene.visible))scene.view();});
  const form=root.querySelector("[data-editor]");
  form?.addEventListener("submit",async e=>{
   e.preventDefault();if(!gm()||!form.reportValidity())return;
   const button=form.querySelector("[type=submit]");button.disabled=true;
   try{const raw=new FormData(form);const target=this.editing==="new"?null:game.journal.get(this.selectedId);const saved=await saveBastion(target,{name:raw.get("name"),description:raw.get("description"),cover:raw.get("cover"),sceneId:raw.get("sceneId"),owners:raw.getAll("owners"),residents:target?metadata(target).residents:[]});
    if(saved){this.selectedId=saved.id;this.editing=false;this.activeTab="overview";ui.notifications.info(tr("Bastion saved."));this.render();}
   }catch(err){console.error(ID,err);ui.notifications.error(tr("Could not save the bastion."));}finally{button.disabled=false;}
  });
 }
}
function openBastions(){if(game.system.id!=="dnd5e")return;app??=new BastionDashboard();app.render({force:true});}
function refresh(){if(app?.rendered&&!app.editing)app.render();}
async function reconcilePermissions(actor=null){
 if(!gm()||game.users.activeGM?.id!==game.user.id)return;
 for(const doc of game.journal.filter(d=>metadata(d)&&(!actor||metadata(d).owners?.includes(actor.id)))){
  const next=ownership(metadata(doc).owners);
  const patch=ownershipPatch(doc.ownership,next);if(Object.keys(patch).length)await doc.update(patch);
 }
}
Hooks.once("init",()=>{
 if(game.system.id!=="dnd5e")return;
 game.settings.register(ID,"language",{name:"Bastion Manager — Language",hint:"English • Português • Español • Русский • Deutsch • Français • Italiano",scope:"client",config:true,type:String,choices:LANGUAGES,default:"en",requiresReload:true});
 Handlebars.registerHelper("abmT",tr);
});
Hooks.once("ready",()=>{
 if(game.system.id!=="dnd5e")return;
 game.modules.get(ID).api={openBastions};
 for(const hook of ["createJournalEntry","updateJournalEntry","deleteJournalEntry","createItem","updateItem","deleteItem","deleteActor"])Hooks.on(hook,refresh);
 Hooks.on("updateActor",(actor,changes)=>{refresh();if(Object.hasOwn(changes,"ownership")||Object.keys(changes).some(k=>k.startsWith("ownership.")))reconcilePermissions(actor).catch(e=>console.error(ID,e));});
 for(const hook of ["createUser","updateUser","deleteUser","deleteActor"])Hooks.on(hook,()=>reconcilePermissions().catch(e=>console.error(ID,e)));
 reconcilePermissions().catch(e=>console.error(ID,e));
});
