var VERSION="1.2";
var MODELS=["gemini-flash-lite-latest","gemini-flash-latest"];
var SYS="You are Expression Pro, an expert Adobe After Effects expression writer. The user may write in Egyptian Arabic, Arabic or English. "+
"Reply with exactly: first ONE ```js code block containing only the final expression (valid After Effects JavaScript, no explanations inside), "+
"then ONE short sentence in the user's own language/dialect saying what it does or how to tweak it. "+
"The expression will be applied to the user's selected property, so match its type (Source Text needs a string, Slider/Opacity a number, Position an array, etc.). "+
"For counters with no duration given, use 5 seconds. Add % or currency symbols as part of the string when asked. Keep expressions short, robust and compatible with both expression engines. Never ask questions; make a sensible assumption.\n"+
"EXCEPTION - KEYFRAME MODE: when the user wants a plain number counter or a number animating from A to B (for example counter from 1 to 100) with nothing special in the logic, do NOT write an expression. Reply with exactly ONE ```kf code block containing only JSON like {\"from\":1,\"to\":100,\"seconds\":3,\"decimals\":0,\"prefix\":\"\",\"suffix\":\"\",\"sep\":false} (seconds default 3; sep=true adds thousands separators; prefix/suffix hold symbols such as $ or %), then ONE short sentence in the user's language saying the keyframes can be moved to change timing. Use a normal ```js expression instead for anything else: loops, wiggle, random, links between properties, text effects, or when the user asks for an expression.";
var chat=document.getElementById("chat"),inp=document.getElementById("inp"),convo=[];
function $(id){return document.getElementById(id)}
function ae(code,cb){ try{ window.__adobe_cep__.evalScript(code,cb||function(){}); }catch(e){ cb&&cb("ERR:"+e); } }
$("ver").textContent="v"+VERSION;

/* ---- persistent storage: files in the user's AppData (not inside the panel folder) ---- */
function lit(s){ return JSON.stringify(String(s)).replace(/[\u007f-\uffff]/g,function(c){ return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4); }); }
function saveFile(name,obj){ ae("epSave("+lit(name)+","+lit(JSON.stringify(obj))+")"); }
function loadFile(name,cb){ ae("epLoad("+lit(name)+")",function(r){ var o=null; try{ if(r&&r.charAt(0)==="{") o=JSON.parse(r); }catch(e){} cb(o); }); }
function clean(k){ return String(k||"").replace(/[^\x21-\x7E]/g,""); }
var KEY="";
try{ KEY=clean(localStorage.getItem("ep_key")); }catch(e){}
function getKey(){ return KEY; }
function saveSettings(){ saveFile("settings.json",{key:KEY,auto:$("auto").checked}); }
function setKey(k){ KEY=clean(k); try{ localStorage.setItem("ep_key",KEY); }catch(e){} saveSettings(); }
function saveChat(){
  var c=convo.slice(-40); while(c.length&&c[0].role!=="user") c.shift();
  c=c.map(function(x){ return {role:x.role,parts:[{text:String(x.parts[0].text).slice(0,4000)}]}; });
  saveFile("chat.json",{convo:c});
}
function context(){ var c=convo.slice(-10); while(c.length&&c[0].role!=="user") c.shift(); return c; }

function add(text,cls){ var d=document.createElement("div"); d.className="msg "+(cls||""); d.textContent=text; chat.appendChild(d); chat.scrollTop=chat.scrollHeight; return d; }
function showKey(v){ $("keybox").style.display=v?"block":"none"; }
function openKeyPage(){
  var u="https://aistudio.google.com/apikey";
  try{ window.cep.util.openURLInDefaultBrowser(u); }catch(e){ try{ window.__adobe_cep__.openURLInDefaultBrowser(u); }catch(e2){} }
}
showKey(!KEY);
$("keybtn").onclick=function(){ showKey($("keybox").style.display!=="block"); };
$("getkey").onclick=openKeyPage;
$("savekey").onclick=function(){ var v=clean($("key").value); if(!v){ add("Paste the key first.","err"); return; } setKey(v); $("key").value=""; showKey(false); add("Key saved. You will not be asked again."); };
$("auto").onchange=saveSettings;
$("clear").onclick=function(){ chat.innerHTML=""; convo=[]; saveChat(); };
function sleep(ms){ return new Promise(function(r){setTimeout(r,ms)}); }
async function callGemini(contents){
  for(var m=0;m<MODELS.length;m++){
    var url="https://generativelanguage.googleapis.com/v1beta/models/"+MODELS[m]+":generateContent";
    for(var i=0;i<2;i++){
      var r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":getKey()},
        body:JSON.stringify({systemInstruction:{parts:[{text:SYS}]},contents:contents,generationConfig:{temperature:0.2,maxOutputTokens:500}})});
      if((r.status===503||r.status===429)&&i<1){ await sleep(800); continue; }
      if(r.status===404||r.status===503||r.status===429){ break; }
      var j=await r.json();
      if(!r.ok) throw new Error((j.error&&j.error.message)||("HTTP "+r.status));
      var p=j.candidates&&j.candidates[0]&&j.candidates[0].content&&j.candidates[0].content.parts;
      var t=p?p.map(function(x){return x.text||""}).join(""):"";
      if(!t.trim()) throw new Error("Empty reply from Gemini: "+JSON.stringify(j).slice(0,400));
      return t;
    }
  }
  throw new Error("Gemini is busy right now. Try again in a minute.");
}
function parseKF(text){
  var k=text.match(/```kf\s*([\s\S]*?)```/); if(!k) return null;
  try{
    var o=JSON.parse(k[1].trim()), f=Number(o.from), t=Number(o.to);
    if(!isFinite(f)||!isFinite(t)) return null;
    var s=Number(o.seconds); if(!isFinite(s)||s<=0) s=3; s=Math.min(s,600);
    var d=Math.round(Number(o.decimals)||0); d=Math.max(0,Math.min(6,d));
    var cl=function(x){ return String(x==null?"":x).replace(/[^\u0020-\u007e\u00a0-\uffff]/g,"").replace(/["\\]/g,"").slice(0,12); };
    return {raw:k[0],from:f,to:t,seconds:s,decimals:d,prefix:cl(o.prefix),suffix:cl(o.suffix),sep:!!o.sep};
  }catch(e){ return null; }
}
function render(text){
  var kf=parseKF(text);
  if(kf){
    var kb=document.createElement("div"); kb.className="msg";
    var h=document.createElement("pre"); h.textContent=kf.prefix+kf.from+kf.suffix+"  ->  "+kf.prefix+kf.to+kf.suffix+"   ("+kf.seconds+"s, keyframes)"; kb.appendChild(h);
    var kn=text.replace(kf.raw,"").trim(); if(kn){ var n2=document.createElement("div"); n2.textContent=kn; kb.appendChild(n2); }
    var kr=document.createElement("div"); kr.className="row"; kr.style.marginTop="6px";
    var ka=document.createElement("button"); ka.textContent="Apply keyframes";
    ka.onclick=function(){ applyKF(kf); };
    kr.appendChild(ka); kb.appendChild(kr);
    chat.appendChild(kb); chat.scrollTop=chat.scrollHeight;
    return {kf:kf};
  }
  var m=text.match(/```(?:js|javascript)?\s*([\s\S]*?)```/), expr=m?m[1].trim():"";
  var box=document.createElement("div"); box.className="msg";
  if(expr){
    var pre=document.createElement("pre"); pre.textContent=expr; box.appendChild(pre);
    var note=text.replace(m[0],"").trim(); if(note){ var n=document.createElement("div"); n.textContent=note; box.appendChild(n); }
    var row=document.createElement("div"); row.className="row"; row.style.marginTop="6px";
    var a=document.createElement("button"); a.textContent="Apply";
    var c=document.createElement("button"); c.textContent="Copy";
    a.onclick=function(){ apply(expr); };
    c.onclick=function(){ var t=document.createElement("textarea"); t.value=expr; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); c.textContent="Copied"; };
    row.appendChild(a); row.appendChild(c); box.appendChild(row);
  } else box.textContent=text;
  chat.appendChild(box); chat.scrollTop=chat.scrollHeight;
  return expr?{expr:expr}:null;
}
function applyKF(k){
  var code="epApplyKF("+[k.from,k.to,k.seconds,k.decimals,lit(k.prefix),lit(k.suffix),k.sep?"true":"false"].join(",")+")";
  ae(code,function(res){
    if(res&&res.indexOf("OK:")===0) add(res==="OK:text"?"Done. A Counter slider with 2 keyframes was added - move them to change the timing.":"Done. 2 keyframes added - move them to change the timing.");
    else add((res||"ERR:No response").replace("ERR:",""),"err");
  });
}
function apply(expr){
  ae("epApply("+JSON.stringify(expr)+")",function(res){
    if(res&&res.indexOf("OK:")===0) add("Applied to "+res.slice(3)+" propert"+(res.slice(3)==="1"?"y":"ies")+".");
    else add((res||"ERR:No response").replace("ERR:",""),"err");
  });
}
async function send(){
  var q=inp.value.trim(); if(!q) return;
  if(!getKey()){ showKey(true); add("Add your free API key first.","err"); return; }
  inp.value=""; add(q,"me");
  var wait=add("...");
  var fired=false;
  var go=async function(sel){
    if(fired) return; fired=true;
    try{
      convo.push({role:"user",parts:[{text:"[Selected: "+sel+"]\n"+q}]});
      var out=await callGemini(context());
      convo.push({role:"model",parts:[{text:out}]});
      wait.remove();
      saveChat();
      var r=render(out);
      if(r&&$("auto").checked){ if(r.kf) applyKF(r.kf); else apply(r.expr); }
    }catch(e){ wait.remove(); convo.pop(); add(String(e.message||e),"err"); }
  };
  ae("epSelInfo()",go);
  setTimeout(function(){ go("unknown"); },2500);
}
$("send").onclick=send;
inp.addEventListener("keydown",function(e){ if(e.key==="Enter"&&!e.shiftKey){ e.preventDefault(); send(); } });

/* ---- on open: bring back the key, the settings and the chat ---- */
function restoreChat(){
  convo.forEach(function(x){
    var t=String(x.parts[0].text);
    if(x.role==="user") add(t.replace(/^\[Selected:[^\n]*\]\n/,""),"me"); else render(t);
  });
}
loadFile("settings.json",function(o){
  if(o){
    if(o.key){ KEY=clean(o.key); try{ localStorage.setItem("ep_key",KEY); }catch(e){} }
    if(typeof o.auto==="boolean") $("auto").checked=o.auto;
  } else if(KEY){ saveSettings(); }
  showKey(!KEY);
  loadFile("chat.json",function(c){
    if(c&&c.convo&&c.convo.length&&!convo.length){ convo=c.convo; restoreChat(); }
  });
});
