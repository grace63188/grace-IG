/* 後台：資料中心回報 IG直播 自動同步已啟用時，直播時間區塊改為同步狀態顯示 */
(function(){"use strict";
var S=null,L=window.HubLabels||(window.HubLabels={map:{},name:function(){return""},short:function(){return""},fix:function(d){return d}}),orig=L.fix;
var Q={failure:"失敗",cancelled:"已取消",timed_out:"逾時",skipped:"略過",startup_failure:"無法啟動",action_required:"需要處理"};
L.fix=function(d){var r=orig?orig.call(L,d):d;try{if(r&&typeof r==="object"&&!Array.isArray(r)&&"hasToken"in r&&"live"in r){S=r;setTimeout(apply,0)}}catch(e){}return r};
function ms(v){if(!v)return 0;if(typeof v==="number")return v;var t=Date.parse(v);return isNaN(t)?0:t}
function why(a){if(a.lastNote==="no_token")return"尚未設定金鑰";if(a.lastNote==="network"||!a.lastStatus)return"連不上 GitHub";if(a.lastStatus===401||a.lastStatus===403)return"金鑰失效或權限不足";if(a.lastStatus===404)return"找不到更新流程";return"GitHub 回應 "+a.lastStatus}
function state(){var a=S.auto,r=S.run,at=r?Math.max(ms(r.updatedAt),ms(r.createdAt)):0;
if(a.lastOk===false&&ms(a.lastAt)>=at)return{k:"bad",why:why(a),at:ms(a.lastAt)};
if(!r)return S.runErr?{k:"bad",why:"查不到上次同步結果"}:{k:"ok"};
if(r.status!=="completed")return{k:"run"};
if(r.conclusion!=="success")return{k:"bad",why:"GitHub 執行"+(Q[r.conclusion]||"失敗")};
return{k:"ok"}}
function fmt(t){try{var o={};new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(new Date(t)).forEach(function(x){o[x.type]=x.value});return o.year+"."+o.month+"."+o.day+" "+o.hour+":"+o.minute}catch(e){return""}}
function css(){if(document.getElementById("lv-auto-css"))return;var s=document.createElement("style");s.id="lv-auto-css";
s.textContent=".lv-auto{margin:0 0 12px;padding-bottom:12px;border-bottom:1px solid rgba(163,163,160,.32)}.lv-auto .st{padding:0;font-size:13.5px}.lv-auto .st.on{color:var(--ink)}.lv-hid{display:none!important}.lv-re{appearance:none;border:0;background:none;padding:12px 2px;margin-left:auto;font:inherit;font-size:12.5px;color:var(--ink-3);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.lv-re:hover{color:var(--ink-2)}.lv-re:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:4px}";
document.head.appendChild(s)}
function apply(){try{var sec=document.getElementById("s-live");if(!sec||!S||!S.auto||S.auto.installed!==true)return;
var body=sec.querySelector(".lv-body"),go=body&&body.querySelector("#lvgo");if(!go||body.querySelector("#lvtk"))return;
var re=body.querySelector(".lv-re");if(body.querySelector(".lv-auto")){if(re)re.hidden=go.getAttribute("aria-busy")==="true";return}
css();var st=state(),p=document.createElement("p");p.className="lv-auto";
var sp=document.createElement("span"),dot=document.createElement("i");sp.className="st "+(st.k==="bad"?"ban":st.k==="ok"?"on":"");sp.appendChild(dot);
sp.appendChild(document.createTextNode(st.k==="bad"?"IG直播日期自動同步失敗："+st.why:st.k==="run"?"IG直播日期同步中…":"IG直播日期已自動同步"));
p.appendChild(sp);body.insertBefore(p,body.firstChild);
var dt=body.querySelectorAll(".lv-kv dt");for(var i=0;i<dt.length;i++){if(dt[i].textContent==="最後更新")dt[i].textContent="最後同步";else if(dt[i].textContent==="上次執行")dt[i].textContent="同步結果"}
if(st.at){var dd=null;for(i=0;i<dt.length;i++)if(dt[i].textContent==="同步結果")dd=dt[i].nextElementSibling;if(dd){dd.textContent="";var f=document.createElement("span"),fi=document.createElement("i"),sm=document.createElement("small");f.className="st ban";f.appendChild(fi);f.appendChild(document.createTextNode("失敗"));sm.className="en";sm.textContent=fmt(st.at);dd.appendChild(f);dd.appendChild(sm)}}
go.classList.add("lv-hid");var row=go.parentNode;
if(st.k==="bad"){var b=document.createElement("button");b.type="button";b.className="lv-re";b.textContent="重新同步";b.addEventListener("click",function(){go.click()});row.appendChild(b)}
else if(row&&row.children.length===1)row.classList.add("lv-hid")}catch(e){}}
function watch(){new MutationObserver(apply).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-busy"]});apply()}
document.body?watch():document.addEventListener("DOMContentLoaded",watch)})();
