function epTypeName(p) {
  try {
    var t = p.propertyValueType;
    if (p.matchName === "ADBE Text Document") return "text, needs a string";
    if (t === PropertyValueType.OneD) return "single number";
    if (t === PropertyValueType.TwoD || t === PropertyValueType.TwoD_SPATIAL) return "array of 2 numbers";
    if (t === PropertyValueType.ThreeD || t === PropertyValueType.ThreeD_SPATIAL) return "array of 3 numbers";
    if (t === PropertyValueType.COLOR) return "color, array of 4 numbers 0-1";
    return "other";
  } catch (e) { return "other"; }
}
function epEngine() {
  try {
    var e = app.project.expressionEngine;
    if (e === "extendscript") return "legacy (ES3 only: var, no let/const/arrow functions/template strings)";
    return "javascript (modern)";
  } catch (e2) { return "unknown"; }
}
function epSelInfo() {
  try {
    var c = app.project.activeItem;
    if (!c || !(c instanceof CompItem)) return "No active comp";
    var s = c.selectedProperties, out = [], i;
    for (i = 0; i < s.length; i++) {
      if (s[i].propertyType === PropertyType.PROPERTY) {
        out.push(s[i].name + " (" + epTypeName(s[i]) + ")");
      }
    }
    return (out.length ? out.join(", ") : "No property selected") + "; Engine: " + epEngine();
  } catch (e) { return "unknown"; }
}
function epApply(expr) {
  var open = false;
  try {
    var c = app.project.activeItem;
    if (!c || !(c instanceof CompItem)) return "ERR:Open a comp first";
    var s = c.selectedProperties, n = 0, i, err = "";
    app.beginUndoGroup("Expression Pro");
    open = true;
    for (i = 0; i < s.length; i++) {
      if (s[i].propertyType === PropertyType.PROPERTY && s[i].canSetExpression) {
        var old = s[i].expression;
        s[i].expression = expr;
        var pe = "";
        try { pe = s[i].expressionError; } catch (e1) { pe = ""; }
        if (pe) {
          err = pe;
          s[i].expression = old;
        } else { n++; }
      }
    }
    app.endUndoGroup();
    open = false;
    if (err) return "EXPRERR:" + err;
    return n ? "OK:" + n : "ERR:Select a property first (click its name in the timeline)";
  } catch (e) {
    if (open) { try { app.endUndoGroup(); } catch (e2) {} }
    return "ERR:" + e.toString();
  }
}

// ---------- keyframes: animate a number from A to B (user can move/stretch the keyframes afterwards) ----------
function epApplyKF(from, to, seconds, decimals, prefix, suffix, sep) {
  var open = false;
  try {
    var c = app.project.activeItem;
    if (!c || !(c instanceof CompItem)) return "ERR:Open a comp first";
    var t0 = c.time, t1 = t0 + seconds;
    var sp = c.selectedProperties, prop = null, i;
    for (i = 0; i < sp.length; i++) {
      if (sp[i].propertyType === PropertyType.PROPERTY) { prop = sp[i]; break; }
    }
    if (!prop) return "ERR:Select a property first (click its name in the timeline)";
    app.beginUndoGroup("Expression Pro keyframes");
    open = true;
    var msg;
    if (prop.matchName === "ADBE Text Document") {
      var layer = prop.propertyGroup(prop.propertyDepth);
      var fx = layer.property("ADBE Effect Parade");
      var name = "Counter", k = 1;
      while (fx.property(name) !== null) { k++; name = "Counter " + k; }
      var eff = fx.addProperty("ADBE Slider Control");
      eff.name = name;
      var sl = eff.property(1);
      sl.setValueAtTime(t0, from);
      sl.setValueAtTime(t1, to);
      var ex = 'var v = effect("' + name + '")(1);\n' +
               'var s = Math.abs(v).toFixed(' + decimals + ').split(".");\n' +
               (sep ? 's[0] = s[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");\n' : '') +
               '(v < 0 ? "-" : "") + "' + prefix + '" + s.join(".") + "' + suffix + '";';
      prop.expression = ex;
      msg = "OK:text";
    } else if (prop.propertyValueType === PropertyValueType.OneD && prop.canSetExpression) {
      if (prop.expression !== "") prop.expression = "";
      prop.setValueAtTime(t0, from);
      prop.setValueAtTime(t1, to);
      msg = "OK:prop";
    } else {
      app.endUndoGroup();
      open = false;
      return "ERR:Select Source Text, or a single-number property (Slider, Opacity, Rotation...)";
    }
    app.endUndoGroup();
    open = false;
    return msg;
  } catch (e) {
    if (open) { try { app.endUndoGroup(); } catch (e2) {} }
    return "ERR:" + e.toString();
  }
}

// ---------- persistent storage (survives restarts, updates and uninstall) ----------
function epDataFolder() {
  var f = new Folder(Folder.userData.fsName + "/ExpressionPro");
  if (!f.exists) f.create();
  return f;
}
function epSave(name, content) {
  try {
    var f = new File(epDataFolder().fsName + "/" + name);
    f.encoding = "UTF-8";
    if (!f.open("w")) return "ERR:open";
    f.write(content);
    f.close();
    return "OK";
  } catch (e) { return "ERR:" + e.toString(); }
}
function epLoad(name) {
  try {
    var f = new File(epDataFolder().fsName + "/" + name);
    if (!f.exists) return "";
    f.encoding = "UTF-8";
    if (!f.open("r")) return "";
    var s = f.read();
    f.close();
    return s;
  } catch (e) { return ""; }
}
