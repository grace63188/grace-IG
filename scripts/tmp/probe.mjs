// TEMP probe (removed before merge)
const B='https://gracesampler.com';
const H={'user-agent':'grace-ig-auto/1.0 (+GitHub Actions)'};
const flat=(s)=>s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/\s+/g,' ');
async function get(u){const r=await fetch(u,{headers:H,redirect:'follow'});const t=await r.text();const hd={};for(const k of ['cache-control','age','x-cache','cf-cache-status','x-litespeed-cache','x-kinsta-cache','x-cache-status','server','x-powered-by','link'])if(r.headers.get(k))hd[k]=r.headers.get(k);return {s:r.status,url:r.url,t,hd};}
const pats=[/Enrollment is now closed/gi,/停止招生/g,/加入購物車/g,/add-to-cart|add_to_cart/gi,/tutor-course-card/g,/tutor-pagination|page-numbers/g,/course-category\//g,/Enroll(ment)?[^<]{0,40}/gi,/tutor-enrollment[\w-]*/g,/tutor-course-sidebar[\w-]*/g,/pause[\w-]*/gi,/closed/gi];
async function show(u,ctx=300){const r=await get(u);console.log(`\n### ${u} -> ${r.s} ${r.url} len=${r.t.length} ${JSON.stringify(r.hd)}`);const f=flat(r.t);for(const p of pats){const m=[...f.matchAll(p)];if(!m.length)continue;console.log(`  ${p}: ${m.length}x`);for(const x of m.slice(0,3))console.log('    …'+f.slice(Math.max(0,x.index-ctx),x.index+ctx).replace(/<(?!\/?(a|button|h\d|del|ins|span|div)\b)[^>]*>/g,'')+'…');}return r;}
await show(B+'/courses/');
await show(B+'/courses/page/2/',80);
await show(B+'/course/page/2/',80);
await show(B+'/course/?nocache='+Date.now(),120);
await show(B+'/courses/%e5%b0%88%e5%b1%acsampler%e6%99%ba%e5%9b%8a%e7%ab%99%e5%ad%a3%e5%ba%a6%e6%b7%b1%e8%ab%87%e6%97%a5/',250);
await show(B+'/courses/%e6%b1%ba%e7%ad%96%e5%ba%95%e5%b1%a4%e9%82%8f%e8%bc%af%e5%be%9e%e7%a0%b4%e8%a7%a3%e9%80%83%e9%81%bf%e6%85%a3%e6%80%a7%e5%88%b0%e7%9f%a5%e8%a1%8c%e5%90%88%e4%b8%80%e7%9a%84%e5%88%a4%e6%96%b7%e6%a1%86/',250);
for (const u of ['/wp-json/tutor/v1/courses','/wp-json/tutor/v1/course-info/5366','/wp-json/wp/v2/courses/5366?_fields=id,status,class_list,acf,taxonomy_info,featured_image_src_large,meta,modified_gmt','/wp-json/wp/v2/courses?search=x&_fields=id&status=private','/wp-json/wc/store/v1/products/5368?_fields=id,name,is_purchasable,is_in_stock,add_to_cart,extensions,stock_availability']){const r=await get(B+u);console.log(`\n### ${u} -> ${r.s}\n${r.t.slice(0,1500)}`);}
const r=await get(B+'/wp-json/');try{const j=JSON.parse(r.t);console.log('\n### namespaces',j.namespaces);console.log('routes tutor:',Object.keys(j.routes).filter(k=>/tutor/.test(k)).slice(0,40));}catch(e){console.log('index err',r.s)}
