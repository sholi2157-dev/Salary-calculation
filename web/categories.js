(function(root){
'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
function preferences(value={}) {
 const result={mainCurrency:['₪','$'].includes(value.mainCurrency)?value.mainCurrency:'₪',defaultCategory:typeof value.defaultCategory==='string'?value.defaultCategory:'עצמאי',categoryCurrencies:{}};
 for(const [name,currency] of Object.entries(value.categoryCurrencies||{}))if(['₪','$'].includes(currency))Object.defineProperty(result.categoryCurrencies,name,{value:currency,enumerable:true,writable:true,configurable:true});
 return result;
}
function defaultName(categories,prefs){return categories.some(c=>c.name===prefs.defaultCategory)?prefs.defaultCategory:categories.find(c=>c.name==='עצמאי')?.name||categories[0]?.name||'עצמאי';}
function currency(name,prefs){return Object.hasOwn(prefs.categoryCurrencies,name)?prefs.categoryCurrencies[name]:prefs.mainCurrency;}
/** The workplaces whose currency would not be [currency]: what a change of the default has to ask about. */
function others(categories,prefs,currency){return categories.map(c=>c.name).filter(n=>api.currency(n,prefs)!==currency);}
/**
 * A new default currency. [everywhere]: every workplace takes it; otherwise each existing workplace keeps the currency it
 * shows now, also one that only followed the old default. Saved shifts, recurring ones and a running one are not part of this.
 */
function setMain(categories,prefs,currency,everywhere){
 const next=preferences(prefs);
 for(const {name} of categories)Object.defineProperty(next.categoryCurrencies,name,{value:everywhere?currency:api.currency(name,prefs),enumerable:true,writable:true,configurable:true});
 next.mainCurrency=currency;
 return preferences(next);
}
function rename(data,oldName,newName,rate,money){
 const next=clone(data),name=newName.trim();
 if(!name)throw Error('יש להזין שם למקום העבודה');
 if(next.categories.some(c=>c.name===name&&c.name!==oldName))throw Error('כבר יש מקום עבודה בשם הזה');
 if(!Number.isFinite(rate)||rate<0||!['₪','$'].includes(money))throw Error('תעריף או מטבע לא תקינים');
 const old=next.categories.find(c=>c.name===oldName);
 if(oldName&&!old)throw Error('מקום העבודה השתנה. פתח את ההגדרות מחדש');
 next.categories=old?next.categories.map(c=>c===old?{...c,name,defaultRate:rate}:c):[...next.categories,{name,defaultRate:rate}];
 next.entries=next.entries.map(e=>oldName&&e.category===oldName?{...e,category:name}:e);
 next.webPreferences=preferences(next.webPreferences);
 if(oldName===next.webPreferences.defaultCategory)next.webPreferences.defaultCategory=name;
 if(oldName!==name)delete next.webPreferences.categoryCurrencies[oldName];
 Object.defineProperty(next.webPreferences.categoryCurrencies,name,{value:money,enumerable:true,writable:true,configurable:true});
 return next;
}
function remove(data,name){
 const next=clone(data),target=defaultName(next.categories,next.webPreferences);
 if(name===target)throw Error('לפני מחיקת מקום ברירת המחדל יש לבחור מקום אחר כברירת מחדל');
 if(!next.categories.some(c=>c.name===name))throw Error('מקום העבודה לא נמצא');
 next.categories=next.categories.filter(c=>c.name!==name);
 next.entries=next.entries.map(e=>e.category===name?{...e,category:target}:e);
 delete next.webPreferences.categoryCurrencies[name];
 return next;
}
const api={preferences,defaultName,currency,others,setMain,rename,remove};if(typeof module!=='undefined')module.exports=api;else root.WorkCategories=api;
})(globalThis);
