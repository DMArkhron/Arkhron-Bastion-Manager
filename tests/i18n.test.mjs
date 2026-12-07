import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {LANGUAGES,keys,t} from "../scripts/i18n.mjs";
test("all seven locales cover the dashboard text and default to English",()=>{
 assert.equal(Object.keys(LANGUAGES).length,7);
 assert.equal(t("Bastions"),"Bastions");
 for(const key of keys)for(const lang of Object.keys(LANGUAGES))assert.ok(t(key,lang));
 const html=readFileSync(new URL("../templates/dashboard.hbs",import.meta.url),"utf8");
 for(const [,key] of html.matchAll(/\{\{abmT "([^"]+)"\}\}/g))assert.ok(keys.includes(key),key);
});
