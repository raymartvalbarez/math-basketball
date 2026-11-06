/* Math Basketball — General Mathematics function items.
   Original generators (evaluate, piecewise, inverse, tables, composition).
   Every item is checked two ways before it is emitted.
   Wrong options are distractors only — nothing here is an answer key UI. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MBQuestions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LEVEL_KINDS = {
    1: ['eval-linear'],
    2: ['quad', 'f-shift'],
    3: ['piecewise'],
    4: ['solve', 'verbal-output'],
    5: ['table-rule', 'table-missing', 'describe-value', 'compose']
  };

  var stats = { tries: {}, fallbacks: {} };

  function ri(lo, hi) {
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }
  function nz(lo, hi) {
    var n = 0;
    var guard = 0;
    while (n === 0 && guard++ < 20) n = ri(lo, hi);
    return n || 1;
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  function bump(kind) {
    stats.tries[kind] = (stats.tries[kind] || 0) + 1;
  }

  function mulIter(k, m) {
    if (!Number.isInteger(k) || !Number.isInteger(m)) return null;
    if (Math.abs(k) > 80) return null;
    var s = 0;
    var n = Math.abs(k);
    for (var i = 0; i < n; i++) s += m;
    return k < 0 ? -s : s;
  }

  /** Closed form: ax + b */
  function linClosed(a, b, x) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(x)) return null;
    return a * x + b;
  }

  /** Second way: start at b and add the slope once per step of x. */
  function linIter(a, b, x) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(x)) return null;
    if (Math.abs(x) > 40) return null;
    var s = b;
    var dir = x < 0 ? -1 : 1;
    var step = a * dir;
    for (var i = 0; i < Math.abs(x); i++) s += step;
    return s;
  }

  function quadClosed(a, b, c, x) {
    if (![a, b, c, x].every(Number.isInteger)) return null;
    return a * x * x + b * x + c;
  }

  /** Second way: x² by repeated addition, then a·x², then the linear part iteratively. */
  function quadIter(a, b, c, x) {
    var xsq = mulIter(x, x);
    var ax2 = mulIter(a, xsq);
    var rest = linIter(b, c, x);
    if (xsq == null || ax2 == null || rest == null) return null;
    return ax2 + rest;
  }

  function fmtAbsX(coef) {
    if (Math.abs(coef) === 1) return 'x';
    return Math.abs(coef) + 'x';
  }

  function fmtLinear(a, b) {
    var s;
    if (a === 1) s = 'x';
    else if (a === -1) s = '-x';
    else s = String(a) + 'x';
    if (b > 0) s += ' + ' + b;
    else if (b < 0) s += ' - ' + Math.abs(b);
    return s;
  }

  function fmtQuad(a, b, c) {
    var s;
    if (a === 1) s = 'x^2';
    else if (a === -1) s = '-x^2';
    else s = String(a) + 'x^2';
    if (b !== 0) {
      var body = fmtAbsX(b);
      s += b < 0 ? ' - ' + body : ' + ' + body;
    }
    if (c > 0) s += ' + ' + c;
    else if (c < 0) s += ' - ' + Math.abs(c);
    return s;
  }

  function branchIndex(x, p, q) {
    if (x < p) return 0;
    if (x < q) return 1;
    return 2;
  }
  function branchIndexAlt(x, p, q) {
    if (x >= q) return 2;
    if (x >= p) return 1;
    return 0;
  }

  function bothLinear(a, b, x) {
    var w1 = linClosed(a, b, x);
    var w2 = linIter(a, b, x);
    if (w1 == null || w2 == null || w1 !== w2) return null;
    return w1;
  }

  function uniqueNums(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (!Number.isInteger(n)) continue;
      if (Math.abs(n) > 80) continue;
      if (out.indexOf(n) >= 0) continue;
      out.push(n);
    }
    return out;
  }

  /**
   * Build a 4-option item. answer is checked two ways via ways(spec).
   * distractors are candidate wrong answers (numbers or labels).
   */
  function pack(spec, prompt, distractorList) {
    var w = ways(spec);
    if (!w) return null;
    if (w.primary !== w.secondary) return null;
    if (typeof w.primary === 'number' && !Number.isInteger(w.primary)) return null;
    var answer = String(w.primary);
    if (!answer || answer === 'NaN' || answer.indexOf('undefined') >= 0) return null;
    if (prompt.indexOf('NaN') >= 0 || prompt.indexOf('undefined') >= 0) return null;

    var pool = [];
    shuffle(distractorList).forEach(function (d) {
      if (d == null) return;
      var s = String(d);
      if (!s || s === answer) return;
      if (s === 'NaN' || s.indexOf('undefined') >= 0) return;
      if (pool.indexOf(s) >= 0) return;
      if (s.length > 22) return;
      pool.push(s);
    });
    if (pool.length < 3) return null;

    var numeric = /^-?\d+$/.test(answer);
    if (numeric) {
      var ansN = Number(answer);
      pool.sort(function (a, b) {
        return Math.abs(Number(a) - ansN) - Math.abs(Number(b) - ansN);
      });
      var near = pool.slice(0, Math.min(6, pool.length));
      pool = shuffle(near);
    } else {
      pool = shuffle(pool);
    }

    var options = shuffle([answer, pool[0], pool[1], pool[2]]);
    if (options.length !== 4) return null;
    if (new Set(options).size !== 4) return null;
    if (options.filter(function (o) { return o === answer; }).length !== 1) return null;
    if (!distractorsFail(spec, options, answer)) return null;

    return {
      prompt: prompt,
      options: options,
      answer: answer,
      kind: spec.type,
      spec: spec
    };
  }

  function ways(spec) {
    switch (spec.type) {
      case 'eval-linear': {
        var y1 = linClosed(spec.a, spec.b, spec.x);
        var y2 = linIter(spec.a, spec.b, spec.x);
        if (y1 == null || y2 == null) return null;
        return { primary: y1, secondary: y2 };
      }
      case 'quad': {
        var q1 = quadClosed(spec.a, spec.b, spec.c, spec.x);
        var q2 = quadIter(spec.a, spec.b, spec.c, spec.x);
        if (q1 == null || q2 == null) return null;
        return { primary: q1, secondary: q2 };
      }
      case 'f-shift': {
        var n = spec.n;
        var direct = linClosed(spec.a, spec.b, n + 1);
        var via = linClosed(spec.a, spec.b, n);
        if (direct == null || via == null) return null;
        var shifted = via + spec.a;
        var iter = linIter(spec.a, spec.b, n + 1);
        if (iter == null || direct !== shifted || direct !== iter) return null;
        return { primary: direct, secondary: iter };
      }
      case 'piecewise': {
        var i1 = branchIndex(spec.x, spec.p, spec.q);
        var i2 = branchIndexAlt(spec.x, spec.p, spec.q);
        if (i1 !== i2) return null;
        var br = spec.branches[i1];
        var p1 = linClosed(br.a, br.b, spec.x);
        var p2 = linIter(br.a, br.b, spec.x);
        if (p1 == null || p2 == null) return null;
        return { primary: p1, secondary: p2 };
      }
      case 'solve': {
        var k = linClosed(spec.a, spec.b, spec.x);
        var k2 = linIter(spec.a, spec.b, spec.x);
        if (k == null || k2 == null || k !== k2) return null;
        if (spec.a === 0 || (k - spec.b) % spec.a !== 0) return null;
        var solved = (k - spec.b) / spec.a;
        if (solved !== spec.x) return null;
        if (linClosed(spec.a, spec.b, solved) !== k) return null;
        return { primary: spec.x, secondary: solved };
      }
      case 'verbal-output': {
        var v1 = verbalClosed(spec);
        var v2 = verbalIter(spec);
        if (v1 == null || v2 == null) return null;
        return { primary: v1, secondary: v2 };
      }
      case 'table-rule':
        return tableRuleWays(spec);
      case 'table-missing':
        return tableMissingWays(spec);
      case 'describe-value':
        return describeWays(spec);
      case 'compose':
        return composeWays(spec);
      default:
        return null;
    }
  }

  function verbalClosed(spec) {
    if (spec.mode === 'mul-then-add') return linClosed(spec.a, spec.b, spec.x);
    if (spec.mode === 'add-then-mul') {
      if (!Number.isInteger(spec.a) || !Number.isInteger(spec.b) || !Number.isInteger(spec.x)) return null;
      return spec.a * (spec.x + spec.b);
    }
    return null;
  }
  function verbalIter(spec) {
    if (spec.mode === 'mul-then-add') return linIter(spec.a, spec.b, spec.x);
    if (spec.mode === 'add-then-mul') {
      var inner = spec.x + spec.b;
      return mulIter(spec.a, inner);
    }
    return null;
  }

  function tableRuleWays(spec) {
    var rows = spec.rows;
    if (!rows || rows.length < 3) return null;
    var slope = (rows[1].y - rows[0].y) / (rows[1].x - rows[0].x);
    var intercept = rows[0].y - slope * rows[0].x;
    if (!Number.isInteger(slope) || !Number.isInteger(intercept)) return null;
    if (slope !== spec.a || intercept !== spec.b) return null;
    var okRows = rows.every(function (r) {
      return linClosed(spec.a, spec.b, r.x) === r.y && linIter(spec.a, spec.b, r.x) === r.y;
    });
    if (!okRows) return null;
    var match = null;
    for (var i = 0; i < spec.rules.length; i++) {
      var rule = spec.rules[i];
      var fits = rows.every(function (r) {
        return linClosed(rule.a, rule.b, r.x) === r.y;
      });
      if (fits) {
        if (match) return null;
        match = rule;
      }
    }
    if (!match) return null;
    if (match.a !== slope || match.b !== intercept) return null;
    if (match.label !== fmtLinear(match.a, match.b)) return null;
    return { primary: match.label, secondary: fmtLinear(slope, intercept) };
  }

  function tableMissingWays(spec) {
    var hidden = null;
    var known = [];
    for (var i = 0; i < spec.rows.length; i++) {
      var r = spec.rows[i];
      if (r.x === spec.hiddenX) hidden = r;
      else known.push(r);
    }
    if (!hidden || known.length < 2) return null;
    var s1 = (known[1].y - known[0].y) / (known[1].x - known[0].x);
    if (!Number.isInteger(s1)) return null;
    var pred = known[0].y + s1 * (hidden.x - known[0].x);
    if (!Number.isInteger(pred)) return null;
    var closed = linClosed(spec.a, spec.b, hidden.x);
    var iter = linIter(spec.a, spec.b, hidden.x);
    if (closed == null || iter == null || closed !== iter || closed !== pred) return null;
    if (hidden.y !== closed) return null;
    if (s1 !== spec.a) return null;
    for (var j = 0; j < known.length; j++) {
      if (linClosed(spec.a, spec.b, known[j].x) !== known[j].y) return null;
    }
    if (known.length >= 3) {
      var s2 = (known[2].y - known[1].y) / (known[2].x - known[1].x);
      var pred2 = known[1].y + s2 * (hidden.x - known[1].x);
      if (pred2 !== pred) return null;
    }
    return { primary: closed, secondary: pred };
  }

  function describeWays(spec) {
    var y1 = linClosed(spec.a, spec.b, spec.x);
    var y2 = linIter(spec.a, spec.b, spec.x);
    if (y1 == null || y2 == null || y1 !== y2) return null;
    var match = null;
    for (var i = 0; i < spec.rules.length; i++) {
      var rule = spec.rules[i];
      var v1 = linClosed(rule.a, rule.b, spec.x);
      var v2 = linIter(rule.a, rule.b, spec.x);
      if (v1 == null || v1 !== v2) return null;
      if (v1 === y1) {
        if (match) return null;
        match = rule;
      }
    }
    if (!match || match.a !== spec.a || match.b !== spec.b) return null;
    if (match.label !== fmtLinear(match.a, match.b)) return null;
    return { primary: match.label, secondary: fmtLinear(spec.a, spec.b) };
  }

  function composeWays(spec) {
    var innerC = linClosed(spec.c, spec.d, spec.n);
    var innerI = linIter(spec.c, spec.d, spec.n);
    if (innerC == null || innerI == null || innerC !== innerI) return null;
    var nestedC = linClosed(spec.a, spec.b, innerC);
    var nestedI = linIter(spec.a, spec.b, innerI);
    if (nestedC == null || nestedI == null || nestedC !== nestedI) return null;
    var ac = spec.a * spec.c;
    var adb = spec.a * spec.d + spec.b;
    if (!Number.isInteger(ac) || !Number.isInteger(adb)) return null;
    var expanded = linClosed(ac, adb, spec.n);
    var expandedI = linIter(ac, adb, spec.n);
    if (expanded == null || expandedI == null || expanded !== nestedC || expandedI !== nestedC) return null;
    return { primary: nestedC, secondary: expanded };
  }

  function distractorsFail(spec, options, answer) {
    if (spec.type === 'table-rule' || spec.type === 'describe-value') {
      var labels = spec.rules.map(function (r) { return r.label; });
      if (new Set(labels).size !== labels.length) return false;
      for (var i = 0; i < options.length; i++) {
        if (labels.indexOf(options[i]) < 0) return false;
      }
      if (labels.indexOf(answer) < 0) return false;
      return true;
    }
    for (var j = 0; j < options.length; j++) {
      if (options[j] !== answer && options[j] === answer) return false;
    }
    return options.indexOf(answer) >= 0;
  }

  function numDistractors(answer, extras) {
    var base = [
      answer + 1,
      answer - 1,
      answer + 2,
      answer - 2,
      -answer,
      answer + 3
    ];
    return uniqueNums(base.concat(extras)).filter(function (n) { return n !== answer; });
  }

  function tryEvalLinear() {
    bump('eval-linear');
    var a = nz(-6, 6);
    var b = ri(-8, 8);
    var x = ri(-6, 8);
    var y = bothLinear(a, b, x);
    if (y == null || Math.abs(y) > 48) return null;
    var prompt = 'f(x) = ' + fmtLinear(a, b) + '. Find f(' + x + ').';
    var extras = [
      a * x - b,
      -a * x + b,
      a * (x + 1) + b,
      a * (x - 1) + b,
      x,
      a + b + x,
      a * x,
      b,
      (a + b) * x,
      a * x + b + a,
      -y
    ];
    return pack({ type: 'eval-linear', a: a, b: b, x: x }, prompt, numDistractors(y, extras));
  }

  function tryQuad() {
    bump('quad');
    var a = nz(-2, 2);
    var b = ri(-4, 4);
    var c = ri(-6, 6);
    var x = ri(-4, 4);
    if (x === 0) x = ri(1, 4) * (Math.random() < 0.5 ? -1 : 1);
    var y1 = quadClosed(a, b, c, x);
    var y2 = quadIter(a, b, c, x);
    if (y1 == null || y1 !== y2 || Math.abs(y1) > 48) return null;
    var prompt = 'f(x) = ' + fmtQuad(a, b, c) + '. Find f(' + x + ').';
    var extras = [
      a * x + b * x + c,
      a * x * x + c,
      a * x * x - b * x + c,
      a * x * x + b * x,
      quadClosed(a, b, c, x + 1),
      quadClosed(a, b, c, x - 1),
      x * x,
      x,
      c,
      a * x * x + b + c,
      -a * x * x + b * x + c
    ];
    return pack({ type: 'quad', a: a, b: b, c: c, x: x }, prompt, numDistractors(y1, extras));
  }

  function tryFShift() {
    bump('f-shift');
    var a = nz(-6, 6);
    var b = ri(-8, 8);
    var n = ri(-5, 6);
    var y = linClosed(a, b, n + 1);
    var via = linClosed(a, b, n);
    if (y == null || via == null || via + a !== y) return null;
    if (linIter(a, b, n + 1) !== y) return null;
    if (Math.abs(y) > 48) return null;
    var prompt = 'f(x) = ' + fmtLinear(a, b) + '. Find f(' + n + ' + 1).';
    var extras = [
      via,
      via + 1,
      via - 1,
      n + 1,
      n,
      linClosed(a, b, n - 1),
      linClosed(a, b, n + 2),
      a * (n + 1) - b,
      -a * (n + 1) + b,
      y + a
    ];
    return pack({ type: 'f-shift', a: a, b: b, n: n }, prompt, numDistractors(y, extras));
  }

  function tryPiecewise() {
    bump('piecewise');
    var p = ri(-2, 1);
    var q = p + ri(2, 4);
    var branches = [];
    for (var i = 0; i < 3; i++) {
      branches.push({ a: nz(-4, 4), b: ri(-6, 6) });
    }
    var regionRoll = Math.random();
    var x;
    if (regionRoll < 0.34) x = ri(p - 4, p - 1);
    else if (regionRoll < 0.67) x = ri(p, q - 1);
    else x = ri(q, q + 4);
    if (Math.random() < 0.18) x = p;
    else if (Math.random() < 0.18) x = q;
    var i1 = branchIndex(x, p, q);
    var i2 = branchIndexAlt(x, p, q);
    if (i1 !== i2) return null;
    var y = bothLinear(branches[i1].a, branches[i1].b, x);
    if (y == null || Math.abs(y) > 48) return null;
    var vals = branches.map(function (br) { return linClosed(br.a, br.b, x); });
    if (vals.indexOf(null) >= 0) return null;
    var prompt = 'f(x) = ' + fmtLinear(branches[0].a, branches[0].b) + ' if x < ' + p +
      '; ' + fmtLinear(branches[1].a, branches[1].b) + ' if ' + p + ' <= x < ' + q +
      '; ' + fmtLinear(branches[2].a, branches[2].b) + ' if x >= ' + q +
      '. Find f(' + x + ').';
    var extras = vals.filter(function (v) { return v !== y; });
    extras.push(
      linClosed(-branches[i1].a, branches[i1].b, x),
      linClosed(branches[i1].a, -branches[i1].b, x),
      linClosed(branches[i1].a, branches[i1].b, x + 1),
      linClosed(branches[i1].a, branches[i1].b, x - 1),
      x,
      branches[i1].a * x,
      branches[i1].b
    );
    return pack({
      type: 'piecewise',
      branches: branches,
      p: p,
      q: q,
      x: x
    }, prompt, numDistractors(y, extras));
  }

  function trySolve() {
    bump('solve');
    var a = nz(-6, 6);
    var x = ri(-8, 8);
    var b = ri(-9, 9);
    var k = bothLinear(a, b, x);
    if (k == null || Math.abs(k) > 60) return null;
    if ((k - b) % a !== 0) return null;
    if ((k - b) / a !== x) return null;
    var prompt = 'f(x) = ' + fmtLinear(a, b) + '. Find x when f(x) = ' + k + '.';
    var extras = [
      k,
      k - b,
      b - k,
      x + 1,
      x - 1,
      -x,
      a * k + b,
      k + b,
      x + a,
      b
    ];
    if (a !== 0 && (k + b) % a === 0) extras.push((k + b) / a);
    if (a !== 0 && (b - k) % a === 0) extras.push((b - k) / a);
    if (a !== 0 && k % a === 0) extras.push(k / a);
    return pack({ type: 'solve', a: a, b: b, x: x }, prompt, numDistractors(x, extras));
  }

  function verbalPrompt(mode, a, b, x) {
    if (mode === 'mul-then-add') {
      if (b >= 0) {
        return 'Multiply the input by ' + a + ', then add ' + b +
          '. Which output matches input ' + x + '?';
      }
      return 'Multiply the input by ' + a + ', then subtract ' + Math.abs(b) +
        '. Which output matches input ' + x + '?';
    }
    return 'Add ' + b + ' to the input, then multiply by ' + a +
      '. Which output matches input ' + x + '?';
  }

  function tryVerbal() {
    bump('verbal-output');
    var mode = Math.random() < 0.55 ? 'mul-then-add' : 'add-then-mul';
    var a = nz(-5, 5);
    var b = mode === 'add-then-mul' ? ri(1, 6) : ri(-6, 6);
    var x = ri(-4, 7);
    var spec = { type: 'verbal-output', mode: mode, a: a, b: b, x: x };
    var y = verbalClosed(spec);
    var y2 = verbalIter(spec);
    if (y == null || y !== y2 || Math.abs(y) > 48) return null;
    var other = mode === 'mul-then-add' ? a * (x + b) : a * x + b;
    var extras = [
      other,
      a * x,
      a * x - b,
      a + x + b,
      x,
      b,
      a * (x - b),
      y + a,
      y - a,
      a * (x + b + 1),
      x + b
    ];
    return pack(spec, verbalPrompt(mode, a, b, x), numDistractors(y, extras));
  }

  function ruleCandidates(a, b) {
    var raw = [
      [a, b + 1], [a, b - 1], [a, b + 2], [a, -b],
      [a + 1, b], [a - 1, b], [a + 1, b - 1], [a - 1, b + 1],
      [-a, b], [a, 0], [1, b], [-1, b], [2, b], [-2, b],
      [a === 1 ? 3 : a * 2, b]
    ];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var aa = raw[i][0];
      var bb = raw[i][1];
      if (!Number.isInteger(aa) || !Number.isInteger(bb) || aa === 0) continue;
      if (aa === a && bb === b) continue;
      if (Math.abs(aa) > 8 || Math.abs(bb) > 12) continue;
      var label = fmtLinear(aa, bb);
      if (out.some(function (r) { return r.label === label || (r.a === aa && r.b === bb); })) continue;
      out.push({ a: aa, b: bb, label: label });
    }
    return out;
  }

  function tryTableRule() {
    bump('table-rule');
    var a = nz(-4, 4);
    var b = ri(-6, 6);
    var start = ri(-1, 3);
    var xs = [start, start + 1, start + 2];
    var rows = xs.map(function (x) {
      return { x: x, y: linClosed(a, b, x) };
    });
    if (rows.some(function (r) { return r.y == null || linIter(a, b, r.x) !== r.y; })) return null;
    var trueRule = { a: a, b: b, label: fmtLinear(a, b) };
    var wrong = shuffle(ruleCandidates(a, b)).filter(function (r) {
      return rows.some(function (row) { return linClosed(r.a, r.b, row.x) !== row.y; });
    });
    if (wrong.length < 3) return null;
    var rules = [trueRule, wrong[0], wrong[1], wrong[2]];
    var labels = rules.map(function (r) { return r.label; });
    if (new Set(labels).size !== 4) return null;
    var prompt = 'Which rule matches every pair?   x: ' +
      rows.map(function (r) { return r.x; }).join(', ') + '    f(x): ' +
      rows.map(function (r) { return r.y; }).join(', ') + '.';
    if (prompt.indexOf(trueRule.label) >= 0) return null;
    return pack({ type: 'table-rule', a: a, b: b, rows: rows, rules: rules }, prompt, labels.filter(function (l) {
      return l !== trueRule.label;
    }));
  }

  function tryTableMissing() {
    bump('table-missing');
    var a = nz(-4, 4);
    var b = ri(-5, 6);
    var xs = [0, 1, 2, 3];
    var rows = xs.map(function (x) {
      return { x: x, y: linClosed(a, b, x) };
    });
    if (rows.some(function (r) { return r.y == null || linIter(a, b, r.x) !== r.y; })) return null;
    var hiddenX = pickHidden();
    var answer = linClosed(a, b, hiddenX);
    var visible = rows.filter(function (r) { return r.x !== hiddenX; }).map(function (r) { return r.y; });
    if (visible.indexOf(answer) >= 0) return null;
    var ys = rows.map(function (r) { return r.x === hiddenX ? '?' : String(r.y); }).join(', ');
    var prompt = 'Linear function. x: 0, 1, 2, 3    f(x): ' + ys + '. What is the missing output?';
    var slope = a;
    var extras = [
      answer + slope,
      answer - slope,
      answer + 1,
      answer - 1,
      visible[0],
      visible[1],
      visible[2],
      answer + slope * 2,
      b,
      hiddenX
    ];
    return pack({
      type: 'table-missing',
      a: a,
      b: b,
      rows: rows,
      hiddenX: hiddenX
    }, prompt, numDistractors(answer, extras));
  }

  function pickHidden() {
    var r = Math.random();
    if (r < 0.45) return 3;
    if (r < 0.7) return 2;
    if (r < 0.85) return 1;
    return 0;
  }

  function tryDescribe() {
    bump('describe-value');
    var a = nz(-4, 4);
    var b = ri(-6, 6);
    var x = ri(-3, 6);
    if (x === 0) x = ri(1, 5);
    var y = bothLinear(a, b, x);
    if (y == null || Math.abs(y) > 40) return null;
    var trueRule = { a: a, b: b, label: fmtLinear(a, b) };
    var wrong = shuffle(ruleCandidates(a, b)).filter(function (r) {
      var v = linClosed(r.a, r.b, x);
      return v !== y && linIter(r.a, r.b, x) === v;
    });
    if (wrong.length < 3) return null;
    var rules = [trueRule, wrong[0], wrong[1], wrong[2]];
    if (new Set(rules.map(function (r) { return r.label; })).size !== 4) return null;
    var prompt = 'Which rule gives the output ' + y + ' when the input is ' + x + '?';
    if (prompt.indexOf(trueRule.label) >= 0) return null;
    return pack({
      type: 'describe-value',
      a: a,
      b: b,
      x: x,
      rules: rules
    }, prompt, rules.map(function (r) { return r.label; }).filter(function (l) { return l !== trueRule.label; }));
  }

  function tryCompose() {
    bump('compose');
    var a = nz(-3, 3);
    var c = nz(-3, 3);
    var b = ri(-5, 5);
    var d = ri(-5, 5);
    var n = ri(-3, 4);
    var spec = { type: 'compose', a: a, b: b, c: c, d: d, n: n };
    var w = composeWays(spec);
    if (!w || w.primary !== w.secondary || Math.abs(w.primary) > 60) return null;
    var y = w.primary;
    var inner = linClosed(c, d, n);
    var gThenF = y;
    var fOfN = linClosed(a, b, n);
    var gOfN = inner;
    var fFirst = linClosed(a, b, n);
    var swapped = fFirst == null ? null : linClosed(c, d, fFirst);
    var prompt = 'f(x) = ' + fmtLinear(a, b) + ', g(x) = ' + fmtLinear(c, d) + '. Find f(g(' + n + ')).';
    var extras = [
      swapped,
      fOfN,
      gOfN,
      fOfN == null || gOfN == null ? null : fOfN + gOfN,
      linClosed(a, b, inner + 1),
      linClosed(a, -b, inner),
      linClosed(-a, b, inner),
      n,
      inner + a,
      y + 1,
      y - 1
    ];
    if (gThenF === swapped) {
      extras = extras.filter(function (v) { return v !== swapped; });
    }
    return pack(spec, prompt, numDistractors(y, extras));
  }

  var TRY = {
    'eval-linear': tryEvalLinear,
    quad: tryQuad,
    'f-shift': tryFShift,
    piecewise: tryPiecewise,
    solve: trySolve,
    'verbal-output': tryVerbal,
    'table-rule': tryTableRule,
    'table-missing': tryTableMissing,
    'describe-value': tryDescribe,
    compose: tryCompose
  };

  function fallback(kind) {
    stats.fallbacks[kind] = (stats.fallbacks[kind] || 0) + 1;
    if (kind === 'eval-linear') {
      return pack(
        { type: 'eval-linear', a: 2, b: 1, x: 3 },
        'f(x) = 2x + 1. Find f(3).',
        [6, 5, 9, 3, 1, 8]
      );
    }
    if (kind === 'quad') {
      return pack(
        { type: 'quad', a: 1, b: -2, c: 1, x: 4 },
        'f(x) = x^2 - 2x + 1. Find f(4).',
        [9, 13, 1, 4, 16, 7]
      );
    }
    if (kind === 'f-shift') {
      return pack(
        { type: 'f-shift', a: 3, b: -1, n: 4 },
        'f(x) = 3x - 1. Find f(4 + 1).',
        [11, 12, 5, 4, 17, 13]
      );
    }
    if (kind === 'piecewise') {
      return pack({
        type: 'piecewise',
        branches: [{ a: 2, b: 1 }, { a: 1, b: 4 }, { a: -1, b: 10 }],
        p: 0,
        q: 3,
        x: 2
      }, 'f(x) = 2x + 1 if x < 0; x + 4 if 0 <= x < 3; -x + 10 if x >= 3. Find f(2).',
        [5, 8, 2, 7, 4, 1]);
    }
    if (kind === 'solve') {
      return pack(
        { type: 'solve', a: 2, b: 3, x: 4 },
        'f(x) = 2x + 3. Find x when f(x) = 11.',
        [11, 8, 5, 7, 14, -4]
      );
    }
    if (kind === 'verbal-output') {
      return pack(
        { type: 'verbal-output', mode: 'mul-then-add', a: 3, b: 2, x: 4 },
        verbalPrompt('mul-then-add', 3, 2, 4),
        [18, 12, 9, 4, 14, 11, 6]
      );
    }
    if (kind === 'table-rule') {
      var rows = [{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }];
      var rules = [
        { a: 2, b: 1, label: fmtLinear(2, 1) },
        { a: 2, b: 0, label: fmtLinear(2, 0) },
        { a: 1, b: 1, label: fmtLinear(1, 1) },
        { a: 3, b: -1, label: fmtLinear(3, -1) }
      ];
      return pack(
        { type: 'table-rule', a: 2, b: 1, rows: rows, rules: rules },
        'Which rule matches every pair?   x: 0, 1, 2    f(x): 1, 3, 5.',
        ['2x', 'x + 1', '3x - 1']
      );
    }
    if (kind === 'table-missing') {
      var rowsM = [{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 7 }];
      return pack(
        { type: 'table-missing', a: 2, b: 1, rows: rowsM, hiddenX: 3 },
        'Linear function. x: 0, 1, 2, 3    f(x): 1, 3, 5, ?. What is the missing output?',
        [6, 8, 9, 5, 4, 3]
      );
    }
    if (kind === 'describe-value') {
      var rulesD = [
        { a: 2, b: 1, label: fmtLinear(2, 1) },
        { a: 1, b: 1, label: fmtLinear(1, 1) },
        { a: 3, b: 0, label: fmtLinear(3, 0) },
        { a: 2, b: 0, label: fmtLinear(2, 0) }
      ];
      return pack(
        { type: 'describe-value', a: 2, b: 1, x: 4, rules: rulesD },
        'Which rule gives the output 9 when the input is 4?',
        ['x + 1', '3x', '2x']
      );
    }
    if (kind === 'compose') {
      return pack(
        { type: 'compose', a: 2, b: 1, c: 1, d: -3, n: 5 },
        'f(x) = 2x + 1, g(x) = x - 3. Find f(g(5)).',
        [8, 11, 2, 13, 7, 4, 6]
      );
    }
    return null;
  }

  function generateOne(kind) {
    if (!TRY[kind]) throw new Error('Unknown kind ' + kind);
    for (var i = 0; i < 80; i++) {
      var q = TRY[kind]();
      if (q && verify(q).ok) return q;
    }
    var fb = fallback(kind);
    if (!fb || !verify(fb).ok) throw new Error('Fallback failed for ' + kind);
    fb.usedFallback = true;
    return fb;
  }

  function generateLevel(level, count) {
    var lv = Number(level);
    var n = Number(count) || 10;
    var kinds = LEVEL_KINDS[lv];
    if (!kinds) throw new Error('Level must be 1 to 5');
    var out = [];
    var seen = {};
    var guard = 0;
    while (out.length < n && guard < n * 40) {
      guard++;
      var kind = kinds[out.length % kinds.length];
      var q = generateOne(kind);
      if (seen[q.prompt]) continue;
      seen[q.prompt] = true;
      out.push(q);
    }
    while (out.length < n) {
      out.push(generateOne(kinds[out.length % kinds.length]));
    }
    return shuffle(out);
  }

  function verify(q) {
    if (!q || typeof q.prompt !== 'string' || !q.spec) return { ok: false, reason: 'shape' };
    if (!Array.isArray(q.options) || q.options.length !== 4) return { ok: false, reason: 'count' };
    if (new Set(q.options).size !== 4) return { ok: false, reason: 'unique' };
    if (q.options.filter(function (o) { return o === q.answer; }).length !== 1) return { ok: false, reason: 'key' };
    if (q.prompt.indexOf('NaN') >= 0 || q.options.join(' ').indexOf('NaN') >= 0) return { ok: false, reason: 'nan' };
    var w = ways(q.spec);
    if (!w) return { ok: false, reason: 'ways' };
    if (String(w.primary) !== String(w.secondary)) return { ok: false, reason: 'mismatch' };
    if (String(w.primary) !== String(q.answer)) return { ok: false, reason: 'answer' };
    if (q.kind !== q.spec.type) return { ok: false, reason: 'kind' };
    if (!extraOk(q)) return { ok: false, reason: 'extra' };
    return { ok: true };
  }

  function extraOk(q) {
    var s = q.spec;
    if (s.type === 'table-missing') {
      var part = q.prompt.split('f(x):')[1] || '';
      var shown = part.split('What')[0];
      var nums = shown.match(/-?\d+/g) || [];
      if (nums.indexOf(String(q.answer)) >= 0) return false;
      if (shown.indexOf('?') < 0) return false;
    }
    if (s.type === 'table-rule' || s.type === 'describe-value') {
      if (q.prompt.indexOf(q.answer) >= 0) return false;
      var matched = s.rules.filter(function (r) {
        if (s.type === 'table-rule') {
          return s.rows.every(function (row) { return r.a * row.x + r.b === row.y; });
        }
        return r.a * s.x + r.b === s.a * s.x + s.b;
      });
      if (matched.length !== 1) return false;
      if (matched[0].label !== q.answer) return false;
    }
    if (s.type === 'solve') {
      if (q.prompt.indexOf('Find x') < 0) return false;
    }
    if (s.type === 'piecewise') {
      if (q.prompt.indexOf('Find f(' + s.x + ')') < 0) return false;
      if (branchIndex(s.x, s.p, s.q) !== branchIndexAlt(s.x, s.p, s.q)) return false;
    }
    if (s.type === 'compose') {
      if (q.prompt.indexOf('f(g(') < 0) return false;
    }
    if (s.type === 'f-shift') {
      if (q.prompt.indexOf(s.n + ' + 1') < 0) return false;
    }
    return true;
  }

  return {
    LEVEL_KINDS: LEVEL_KINDS,
    generateLevel: generateLevel,
    generateOne: generateOne,
    verify: verify,
    fmtLinear: fmtLinear,
    fmtQuad: fmtQuad,
    stats: stats,
    linClosed: linClosed,
    linIter: linIter
  };
});
