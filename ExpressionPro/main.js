var VERSION="1.4";
var MODELS=["gemini-flash-lite-latest","gemini-flash-latest"];
var SYS="You are Expression Pro, an expert Adobe After Effects expression writer. The user may write in Egyptian Arabic, Arabic or English. "+
"Reply with exactly: first ONE ```js code block containing only the final expression (valid After Effects JavaScript, no explanations inside), "+
"then ONE short sentence in the user's own language/dialect saying what it does or how to tweak it. "+
"The expression will be applied to the user's selected property, so match its type (Source Text needs a string, Slider/Opacity a number, Position an array, etc.). "+
"The selection line also says which expression engine the project uses: if it says legacy, write ES3 only (var, no let, const, arrow functions or template strings). "+
"Write clean, readable code: put every number the user may want to tweak in a named variable on the first lines (for example amp = 50;) and use those names below, and put each step on its own line instead of one long line. "+
"For counters with no duration given, use 5 seconds. Add % or currency symbols as part of the string when asked. Keep expressions robust and compatible with both expression engines. Never ask questions; make a sensible assumption.\n"+
"EXCEPTION - KEYFRAME MODE: when the user wants a plain number counter or a number animating from A to B (for example counter from 1 to 100) with nothing special in the logic, do NOT write an expression. Reply with exactly ONE ```kf code block containing only JSON like {\"from\":1,\"to\":100,\"seconds\":3,\"decimals\":0,\"prefix\":\"\",\"suffix\":\"\",\"sep\":false} (seconds default 3; sep=true adds thousands separators; prefix/suffix hold symbols such as $ or %), then ONE short sentence in the user's language saying the keyframes can be moved to change timing. Use a normal ```js expression instead for anything else: loops, wiggle, random, links between properties, text effects, or when the user asks for an expression.";
var chat=document.getElementById("chat"),inp=document.getElementById("inp"),convo=[],busy=false;
function $(id){return document.getElementById(id)}
function ae(code,cb){ try{ window.__adobe_cep__.evalScript(code,cb||function(){}); }catch(e){ cb&&cb("ERR:"+e); } }
$("ver").textContent="v"+VERSION;
inp.setAttribute("dir","auto");

/* ---- persistent storage: files in the user's AppData (not inside the panel folder) ---- */
function lit(s){ return JSON.stringify(String(s)).replace(/[\u007f-\uffff]/g,function(c){ return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4); }); }
var saveWarned=false;
function warnSave(){
  if(saveWarned) return; saveWarned=true;
  add("Cannot save your key and chat between sessions. In After Effects open Edit > Preferences > Scripting & Expressions, tick \"Allow Scripts to Write Files and Access Network\", then reopen the panel.","err");
}
function saveFile(name,obj){ ae("epSave("+lit(name)+","+lit(JSON.stringify(obj))+")",function(r){ if(!r||r.indexOf("OK")!==0) warnSave(); }); }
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

function add(text,cls){ var d=document.createElement("div"); d.className="msg "+(cls||""); d.setAttribute("dir","auto"); d.textContent=text; chat.appendChild(d); chat.scrollTop=chat.scrollHeight; return d; }
function showKey(v){ $("keybox").style.display=v?"block":"none"; }
function openURL(u){
  try{ window.cep.util.openURLInDefaultBrowser(u); }catch(e){ try{ window.__adobe_cep__.openURLInDefaultBrowser(u); }catch(e2){} }
}
function openKeyPage(){ openURL("https://aistudio.google.com/apikey"); }
/* ---- updates: compares this version with the newest release; the download page is the website ---- */
var UPDATE_PAGE="https://library.ahmedshehatastudio.com/expression-pro";
var RELEASE_API="https://api.github.com/repos/ahmedshehatavg-coder/expression-pro/releases/latest";
function vnum(s){ var p=String(s||"").replace(/^[^0-9]*/,"").split("."); return [parseInt(p[0],10)||0,parseInt(p[1],10)||0,parseInt(p[2],10)||0]; }
function isNewer(a,b){ var x=vnum(a),y=vnum(b); for(var i=0;i<3;i++){ if(x[i]!==y[i]) return x[i]>y[i]; } return false; }
async function checkUpdate(manual){
  var latest="";
  try{
    var r=await fetch(RELEASE_API,{headers:{"Accept":"application/vnd.github+json"}});
    if(r.ok){ var j=await r.json(); latest=String(j.tag_name||""); }
  }catch(e){}
  if(!latest){ if(manual) add("Could not check for updates now. Check your internet connection and try again.","err"); return; }
  if(isNewer(latest,VERSION)){
    $("upd").classList.add("new"); $("upd").textContent="Update "+latest.replace(/^v/,"");
    var d=add("A new version ("+latest.replace(/^v/,"")+") is available. You have "+VERSION+".");
    var b=document.createElement("button"); b.textContent="Download update"; b.style.marginTop="6px"; b.style.display="block";
    b.onclick=function(){ openURL(UPDATE_PAGE); };
    d.appendChild(b);
  } else if(manual) add("You have the latest version ("+VERSION+").");
}
showKey(!KEY);
$("keybtn").onclick=function(){ showKey($("keybox").style.display!=="block"); };
$("getkey").onclick=openKeyPage;
$("savekey").onclick=function(){ var v=clean($("key").value); if(!v){ add("Paste the key first.","err"); return; } setKey(v); $("key").value=""; showKey(false); add("Key saved. You will not be asked again."); };
$("auto").onchange=saveSettings;
$("upd").onclick=function(){ if($("upd").classList.contains("new")) openURL(UPDATE_PAGE); else checkUpdate(true); };
$("clear").onclick=function(){ chat.innerHTML=""; convo=[]; saveChat(); };
function sleep(ms){ return new Promise(function(r){setTimeout(r,ms)}); }
async function callGemini(contents){
  var last=0;
  for(var m=0;m<MODELS.length;m++){
    var url="https://generativelanguage.googleapis.com/v1beta/models/"+MODELS[m]+":generateContent";
    for(var i=0;i<2;i++){
      var r;
      try{
        r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":getKey()},
          body:JSON.stringify({systemInstruction:{parts:[{text:SYS}]},contents:contents,generationConfig:{temperature:0.2,maxOutputTokens:2048}})});
      }catch(e){ throw new Error("Cannot reach Google. Check your internet connection (or VPN/firewall) and try again."); }
      if((r.status===503||r.status===429)&&i<1){ await sleep(800); continue; }
      if(r.status===404||r.status===503||r.status===429){ last=r.status; break; }
      var j=await r.json();
      if(!r.ok) throw new Error((j.error&&j.error.message)||("HTTP "+r.status));
      var p=j.candidates&&j.candidates[0]&&j.candidates[0].content&&j.candidates[0].content.parts;
      var t=p?p.map(function(x){return x.text||""}).join(""):"";
      if(!t.trim()){
        if(j.promptFeedback&&j.promptFeedback.blockReason) throw new Error("Gemini blocked this request. Rephrase it and try again.");
        throw new Error("Gemini sent an empty reply. Try again.");
      }
      return t;
    }
  }
  if(last===429) throw new Error("Your free Gemini quota is used up for now. Wait a minute and try again, or try tomorrow, or create another free key.");
  if(last===404) throw new Error("The Gemini model is not available right now. Update Expression Pro from the website.");
  throw new Error("Gemini is busy right now. Try again in a minute.");
}

/* first code block of the reply; closed=false means the reply was cut off */
function firstBlock(text){
  var m=/```([A-Za-z]*)[ \t]*\r?\n?([\s\S]*?)(```|$)/.exec(text);
  if(!m) return null;
  return {raw:m[0],lang:m[1].toLowerCase(),code:m[2].trim(),closed:m[3]==="```"};
}
function parseKF(code){
  try{
    var o=JSON.parse(code), f=Number(o.from), t=Number(o.to);
    if(!isFinite(f)||!isFinite(t)) return null;
    var s=Number(o.seconds); if(!isFinite(s)||s<=0) s=3; s=Math.min(s,600);
    var d=Math.round(Number(o.decimals)||0); d=Math.max(0,Math.min(6,d));
    var cl=function(x){ return String(x==null?"":x).replace(/[^\u0020-\u007e\u00a0-\uffff]/g,"").replace(/["\\]/g,"").slice(0,12); };
    return {from:f,to:t,seconds:s,decimals:d,prefix:cl(o.prefix),suffix:cl(o.suffix),sep:!!o.sep};
  }catch(e){ return null; }
}
function failBox(msg){ var b=add(msg,"err"); return b; }
function render(text){
  var b=firstBlock(text);
  if(b&&b.lang==="kf"){
    var kf=b.closed?parseKF(b.code):null;
    if(!kf){ failBox("Could not read the keyframe settings from the reply. Send your request again."); return null; }
    var kb=document.createElement("div"); kb.className="msg"; kb.setAttribute("dir","auto");
    var h=document.createElement("pre"); h.setAttribute("dir","ltr"); h.textContent=kf.prefix+kf.from+kf.suffix+"  ->  "+kf.prefix+kf.to+kf.suffix+"   ("+kf.seconds+"s, keyframes)"; kb.appendChild(h);
    var kn=text.replace(b.raw,"").trim(); if(kn){ var n2=document.createElement("div"); n2.textContent=kn; kb.appendChild(n2); }
    var kr=document.createElement("div"); kr.className="row"; kr.style.marginTop="6px";
    var ka=document.createElement("button"); ka.textContent="Apply keyframes";
    ka.onclick=function(){ applyKF(kf); };
    kr.appendChild(ka); kb.appendChild(kr);
    chat.appendChild(kb); chat.scrollTop=chat.scrollHeight;
    return {kf:kf};
  }
  if(b&&!b.closed){ failBox("The reply was cut off before the code ended, so it was not applied. Send your request again, or ask for a shorter version."); return null; }
  var expr=(b&&(b.lang===""||b.lang==="js"||b.lang==="javascript"||b.lang==="jsx"))?b.code:"";
  var box=document.createElement("div"); box.className="msg"; box.setAttribute("dir","auto");
  if(expr){
    var pre=document.createElement("pre"); pre.setAttribute("dir","ltr"); pre.textContent=expr; box.appendChild(pre);
    var note=text.replace(b.raw,"").trim(); if(note){ var n=document.createElement("div"); n.textContent=note; box.appendChild(n); }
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
  ae("epApply("+lit(expr)+")",function(res){
    if(res&&res.indexOf("OK:")===0) add("Applied to "+res.slice(3)+" propert"+(res.slice(3)==="1"?"y":"ies")+".");
    else if(res&&res.indexOf("EXPRERR:")===0){
      var err=res.slice(8);
      var d=add("After Effects rejected the expression and it was not kept:\n"+err,"err");
      var fx=document.createElement("button"); fx.textContent="Fix with AI"; fx.style.marginTop="6px"; fx.style.display="block";
      fx.onclick=function(){ fx.remove(); inp.value="The expression gave this After Effects error: "+err+" . Fix it."; send(); };
      d.appendChild(fx); chat.scrollTop=chat.scrollHeight;
    }
    else add((res||"ERR:No response").replace("ERR:",""),"err");
  });
}
function setBusy(v){ busy=v; $("send").disabled=v; $("send").style.opacity=v?"0.5":"1"; }
async function send(){
  var q=inp.value.trim(); if(!q||busy) return;
  if(!getKey()){ showKey(true); add("Add your free API key first.","err"); return; }
  setBusy(true);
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
    setBusy(false);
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
    checkUpdate(false);
  });
});
