/* 後台：按鈕代號的中文名稱（資料中心沒給名稱、或名稱就是代號時使用） */
window.HubLabels=(function(){"use strict";var M={
"enroll.step.register":"入學步驟・前往註冊",
"enroll.step.profile":"入學步驟・前往個人專區",
"enroll.step.topup":"入學步驟・前往儲值",
"consult.step.login":"諮詢步驟・前往登入",
"consult.step.buy":"諮詢步驟・前往選購",
"consult.step.form":"諮詢步驟・前往個人專區",
"consult.group.open":"諮詢分類・可獨立下單",
"consult.group.course":"諮詢分類・正課區",
"consult.group.case":"諮詢分類・案例專區",
"consult.group.ai":"諮詢分類・AI 應用專區",
"consult.item.career":"諮詢項目・職涯規劃",
"consult.item.layout":"諮詢項目・版面健檢",
"consult.item.event":"諮詢項目・活動設計",
"consult.item.plan":"諮詢項目・佈局設計",
"consult.item.output":"諮詢項目・輸出強化",
"consult.item.referral":"諮詢項目・校長引薦計畫",
"consult.item.ally":"諮詢項目・戰友輔助",
"consult.item.tutor":"諮詢項目・課後輔導",
"consult.item.case":"諮詢項目・案例指導",
"consult.item.ai":"諮詢項目・AI策略調整",
"study.step.register":"入學步驟・前往註冊",
"study.step.profile":"入學步驟・前往個人專區",
"study.step.topup":"入學步驟・前往儲值",
"consult.step.list":"諮詢步驟・前往選購",
"site.academy":"學院入口・前往官網",
"intro.replay":"本站設定・重看開場",
"app.install":"本站設定・加入主畫面",
"app.installed":"本站設定・已安裝主畫面",
"app.prompt":"本站設定・顯示加入主畫面提示",
"app.inapp.open":"本站設定・App內瀏覽器開啟提示",
"app.deeplink":"本站設定・從App內瀏覽器直達加入主畫面",
"login.privacy":"測驗登入・登入卡隱私權連結",
"rite.privacy":"測驗登入・登入卡隱私權連結",
"quiz.deeplink":"測驗・從App內瀏覽器直達測驗"
},F=["label","target","dest"],has=Object.prototype.hasOwnProperty;
function codeOf(s){if(typeof s!=="string")return"";var t=s.trim(),i=t.lastIndexOf("・"),c=i>=0?t.slice(i+1):t;return has.call(M,c)?c:""}
function name(c){return typeof c==="string"&&has.call(M,c)?M[c]:""}
function fixObj(o){F.forEach(function(f){var c=codeOf(o[f]);c&&(o[f]=M[c])});if(typeof o.k==="string"&&has.call(M,o.k)){var e=function(x){return x===void 0||x===null||x===""};e(o.label)&&("label"in o||"n"in o)&&(o.label=M[o.k]);"target"in o&&e(o.target)&&(o.target=M[o.k])}}
function fix(d,depth){depth=depth||0;if(!d||typeof d!=="object"||depth>12)return d;if(Array.isArray(d)){for(var i=0;i<d.length;i++)fix(d[i],depth+1);return d}fixObj(d);for(var k in d)if(has.call(d,k)&&d[k]&&typeof d[k]==="object")fix(d[k],depth+1);return d}
function safe(d){try{return fix(d)}catch(e){return d}}
return{map:M,name:name,short:function(c){return name(c).replace(/^[^・]*・/,"")},fix:safe}})();
