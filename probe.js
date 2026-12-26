const http=require("http");const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wd=async(m,p,b)=>{const r=await fetch("http://localhost:4444"+p,{method:m,headers:{"content-type":"application/json"},body:b===undefined?undefined:JSON.stringify(b)}),j=await r.json();if(!r.ok)throw new Error(JSON.stringify(j.value).slice(0,200));return j.value;};
(async()=>{const html=`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="height:2000px;margin:0"><style>button{-webkit-user-select:none;user-select:none}</style><div style="height:500px">top</div><button id=b style="width:200px;height:60px">press me</button><div style="height:200px"></div><button id=c style="position:fixed;left:0;bottom:0;width:200px;height:60px">fixed</button><script>window.L=[];["pointerdown","pointerup","pointercancel","touchstart","touchend","click"].forEach(k=>addEventListener(k,e=>L.push(Math.round(performance.now())+" "+k+" "+Math.round(e.clientX)+","+Math.round(e.clientY)+" "+(e.target.id||e.target.tagName)),true))</script>`;
http.createServer((q,r)=>{r.writeHead(200,{"content-type":"text/html"});r.end(html)}).listen(8123);
let v;for(let k=0;!v;k++)try{v=await wd("POST","/session",{capabilities:{alwaysMatch:{browserName:"Safari",platformName:"iOS","safari:useSimulator":true,"safari:deviceUDID":process.env.UDID}}});}catch(e){console.log(e.message);if(k>4)throw e;await sleep(5000);}
const S="/session/"+v.sessionId,js=(s,...a)=>wd("POST",S+"/execute/sync",{script:s,args:a});await wd("POST",S+"/url",{url:"http://localhost:8123/"});await sleep(1500);
const act=(x,y,o={})=>wd("POST",S+"/actions",{actions:[{type:"pointer",id:o.id||"f",parameters:{pointerType:o.t||"touch"},actions:[{type:"pointerMove",duration:0,x,y,origin:o.origin||"viewport"},{type:"pointerDown",button:0},...(o.p?[{type:"pause",duration:o.p}]:[]),{type:"pointerUp",button:0}]}]});
const run=async(name,f)=>{await js("window.L=[]");const t=Date.now();try{await f();}catch(e){console.log(name,"ERR",e.message);}const d=Date.now()-t;await sleep(700);console.log(name,d+"ms",(await js("return window.L")).join(" | "));};
const rect=id=>js("const r=document.getElementById(arguments[0]).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,scrollY].map(Math.round)",id);
for(const sc of [0,200]){await js("scrollTo(0,"+sc+")");await sleep(400);console.log("scroll",sc,await rect("b"),await rect("c"));
for(const id of ["b","c"]){const [x,y,s]=await rect(id);
await run(id+" touch viewport",()=>act(x,y));await run(id+" touch +scroll",()=>act(x,y+s));await run(id+" touch pause50",()=>act(x,y+s,{p:50}));
const el=await wd("POST",S+"/element",{using:"css selector",value:"#"+id});const k=Object.keys(el)[0];
await run(id+" element click",()=>wd("POST",S+"/element/"+el[k]+"/click",{}));await js("scrollTo(0,"+sc+")");await run(id+" touch origin element",()=>act(0,0,{origin:el}));await run(id+" mouse",()=>act(x,y+s,{t:"mouse",id:"m"}));
await wd("DELETE",S+"/actions").catch(e=>console.log(e.message));}}
await wd("DELETE",S);process.exit(0);})().catch(e=>{console.log(e);process.exit(1)});
