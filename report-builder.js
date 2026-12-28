'use strict';
const fs   = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

/* ── ENTRY POINT ─────────────────────────────────────────────────── */
// Called by report-reporter.js after every reporter has finished, so the json reporter's
// _temp-results.json is complete. (A globalTeardown runs before reporters write their files.)
async function generateReport() {
  const jsonPath = path.join(process.cwd(), '_temp-results.json');
  if (!fs.existsSync(jsonPath)) {
    console.log('\n[Report] No results file found (was the run started with --reporter? The report needs the json reporter from playwright.config.js).');
    return;
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  } catch (e) {
    console.error('\n[Report] Failed to parse results:', e.message);
    return;
  }

  const today    = new Date().toISOString().slice(0, 10);
  const random10 = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  const fileName = `Test_Result_${today}_${random10}.html`;
  const reportDir = path.join(__dirname, 'Reports');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });

  const outFile = path.join(reportDir, fileName);
  fs.writeFileSync(outFile, buildHTML(data), 'utf-8');
  try { fs.unlinkSync(jsonPath); } catch (_) {}

  console.log(`\n📄 Report saved → Reports/${fileName}`);
  openInBrowser(outFile);
}

/** Opens the report in Chrome (falls back to the default browser). Set PW_REPORT_OPEN=0 to skip, e.g. on CI. */
function openInBrowser(file) {
  if (process.env.CI || process.env.PW_REPORT_OPEN === '0') return;
  const candidates = process.platform === 'darwin'
    ? [['open', ['-a', 'Google Chrome', file]], ['open', [file]]]
    : process.platform === 'win32'
      ? [['cmd', ['/c', 'start', 'chrome', file]], ['cmd', ['/c', 'start', '', file]]]
      : [['google-chrome', [file]], ['google-chrome-stable', [file]], ['chromium', [file]], ['xdg-open', [file]]];
  for (const [cmd, args] of candidates) {
    try {
      if (process.platform !== 'win32' && cmd !== 'open') execSync(`command -v ${cmd}`, { stdio: 'ignore' });
      const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
      child.unref();
      return;
    } catch (_) { /* try the next one */ }
  }
}

module.exports = { generateReport };

/* ── UTILITIES ───────────────────────────────────────────────────── */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/* Strip ANSI escape codes from strings */
function stripAnsi(s) {
  return String(s == null ? '' : s)
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, '')
    .replace(/\x1B\][^\x07]*\x07/g, '');
}
function dur(ms) {
  if (ms == null || ms < 0) return '';
  if (ms < 1000) return ms + 'ms';
  return (ms / 1000).toFixed(1) + 's';
}

/* ── FILE READING ────────────────────────────────────────────────── */
const _fileCache = new Map();
function getFileLines(absPath) {
  if (!absPath) return null;
  if (_fileCache.has(absPath)) return _fileCache.get(absPath);
  try {
    if (!fs.existsSync(absPath)) return null;
    const lines = fs.readFileSync(absPath, 'utf-8').split('\n');
    _fileCache.set(absPath, lines);
    return lines;
  } catch { return null; }
}

/* spec.file is relative to testDir, e.g. "Zeon_P0/Delete-User.test.js" */
function resolveSpecFile(relFile) {
  if (!relFile) return null;
  if (path.isAbsolute(relFile)) return relFile;
  const withTests = path.join(process.cwd(), 'tests', relFile);
  if (fs.existsSync(withTests)) return withTests;
  const direct = path.join(process.cwd(), relFile);
  if (fs.existsSync(direct)) return direct;
  return withTests;
}

/* Find the 1-indexed line of a test.step() call by its title */
function findStepLine(absFile, title) {
  const lines = getFileLines(absFile);
  if (!lines || !title) return null;
  const e = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp("test\\.step\\(\\s*['\"`]" + e + "['\"`]");
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) return i + 1;
  }
  return null;
}

/* Extract a test.step block starting at lineNum (brace counting) */
function extractBlock(absFile, lineNum) {
  const lines = getFileLines(absFile);
  if (!lines || !lineNum) return null;
  const start = lineNum - 1;
  const out = [];
  let depth = 0, opened = false;
  for (let i = start; i < Math.min(lines.length, start + 60); i++) {
    out.push({ num: i + 1, text: lines[i], error: false });
    for (const ch of lines[i]) {
      if (ch === '{') { depth++; opened = true; }
      else if (ch === '}') depth--;
    }
    if (opened && depth <= 0) break;
  }
  return out.length ? out : null;
}

/* Extract ±before/after lines around a failing line */
function extractAround(absFile, lineNum, before, after) {
  const lines = getFileLines(absFile);
  if (!lines || !lineNum) return null;
  const s = Math.max(0, lineNum - 1 - before);
  const e = Math.min(lines.length - 1, lineNum - 1 + after);
  return Array.from({ length: e - s + 1 }, (_, i) => ({
    num:   s + i + 1,
    text:  lines[s + i],
    error: (s + i + 1 === lineNum)
  }));
}

/* Parse error stack → first test-file location {file, line} */
function parseErrorLoc(stack) {
  if (!stack) return null;
  const re = /\(([^)]*\.(?:js|ts)):(\d+):\d+\)/g;
  let m;
  while ((m = re.exec(stack)) !== null) {
    if (m[1].includes('node_modules')) continue;
    return { file: m[1], line: parseInt(m[2]) };
  }
  return null;
}

/* Encode image file → base64 data URI */
function imgDataUri(absPath) {
  try {
    if (!absPath || !fs.existsSync(absPath)) return null;
    const ext  = path.extname(absPath).toLowerCase().slice(1);
    const mime = (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : 'image/png';
    return 'data:' + mime + ';base64,' + fs.readFileSync(absPath).toString('base64');
  } catch { return null; }
}

/* Recursively collect all specs from the suite tree */
function collectSpecs(suite, out) {
  out = out || [];
  const file = suite.file || '';
  (suite.specs  || []).forEach(sp => out.push({ ...sp, _file: sp.file || file }));
  (suite.suites || []).forEach(sub => collectSpecs(sub, out));
  return out;
}

/* ── RENDER HELPERS ─────────────────────────────────────────────── */

/* Render a code table with line numbers and optional error arrow */
function renderCodeBlock(lines, headerLabel) {
  if (!lines || !lines.length) return '';
  const rows = lines.map(l => {
    const errCls = l.error ? ' class="err-ln"' : '';
    const arrow  = l.error
      ? '<span class="err-arr">›</span>'
      : '<span class="no-arr"> </span>';
    return `<tr${errCls}><td class="lnum">${l.num}</td><td class="larr">${arrow}</td><td class="lcode">${esc(l.text)}</td></tr>`;
  }).join('');
  return `<div class="code-block">
  <div class="code-hdr">
    <span class="code-hdr-file">${esc(headerLabel || '')}</span>
    <button class="copy-btn" onclick="cpCode(this,event)">Copy</button>
  </div>
  <table class="code-tbl"><tbody>${rows}</tbody></table>
</div>`;
}

/* ── STEP RENDERER ──────────────────────────────────────────────── */
let _sid = 0;

function renderSteps(steps, absSpecFile, fileShort, depth) {
  if (!steps || !steps.length) return '';
  depth = depth || 0;
  const pad = depth * 20;

  return steps.map(function(step) {
    _sid++;
    const sid  = 'S' + _sid;
    const cid  = 'C' + _sid;
    const failed = !!step.error;
    const icCls  = failed ? 'ic-fail' : 'ic-pass';
    const icon   = failed ? '✗' : '✓';
    const d      = dur(step.duration);
    const hasSub = step.steps && step.steps.length > 0;

    /* find source line for this step */
    const lineNum  = absSpecFile ? findStepLine(absSpecFile, step.title) : null;
    const locLabel = (lineNum && fileShort)
      ? ` — ${fileShort}:${lineNum}`
      : '';
    const locHtml = locLabel
      ? `<span class="step-loc">${esc(locLabel)}</span>`
      : '';

    /* code snippet */
    const snippet  = (absSpecFile && lineNum) ? extractBlock(absSpecFile, lineNum) : null;
    const codeHtml = snippet
      ? renderCodeBlock(snippet, fileShort + ':' + lineNum)
      : '';

    const childHtml = hasSub
      ? renderSteps(step.steps, absSpecFile, fileShort, depth + 1)
      : '';

    /* parent step (has children) */
    if (hasSub) {
      return `<div class="step-wrap">
  <div class="step-row" style="padding-left:${16 + pad}px" onclick="togStep('${sid}','${cid}',this,event)">
    <span class="chev" id="ch${sid}">›</span>
    <span class="${icCls}">${icon}</span>
    <span class="step-ttl">${esc(step.title)}</span>${locHtml}
    <span class="step-dur">${d}</span>
  </div>
  <div class="step-code" id="${cid}">${codeHtml}</div>
  <div class="step-kids" id="${sid}">${childHtml}</div>
</div>`;
    }

    /* leaf step */
    return `<div class="step-wrap">
  <div class="step-row" style="padding-left:${36 + pad}px" onclick="togCode('${cid}',this,event)">
    <span class="chev-leaf">›</span>
    <span class="${icCls}">${icon}</span>
    <span class="step-ttl">${esc(step.title)}</span>${locHtml}
    <span class="step-dur">${d}</span>
  </div>
  <div class="step-code" id="${cid}">${codeHtml}</div>
</div>`;
  }).join('');
}

/* ── MAIN HTML BUILDER ──────────────────────────────────────────── */
function buildHTML(data) {
  _sid = 0;
  _fileCache.clear();

  const stats    = data.stats || {};
  const passed   = stats.expected   || 0;
  const failed   = stats.unexpected || 0;
  const skipped  = stats.skipped    || 0;
  const flaky    = stats.flaky      || 0;
  const total    = passed + failed + skipped + flaky;
  const totalDur = dur(stats.duration || 0);
  const runTime  = stats.startTime
    ? new Date(stats.startTime).toLocaleString()
    : new Date().toLocaleString();

  const allSpecs = [];
  (data.suites || []).forEach(s => collectSpecs(s, allSpecs));

  const testCards = allSpecs.map(function(spec, idx) {
    const test   = spec.tests && spec.tests[0];
    const result = test && test.results && test.results[0];
    if (!result) return '';

    const status   = result.status || 'unknown';
    const project  = test.projectName || 'chromium';
    const d        = dur(result.duration);
    const isPassed = status === 'passed';
    const isFailed = status === 'failed';
    const statusCls = isPassed ? 'pass' : isFailed ? 'fail' : 'skip';
    const icon      = isPassed ? '✓' : isFailed ? '✗' : '–';
    const icCls     = isPassed ? 'ic-pass' : isFailed ? 'ic-fail' : 'ic-skip';

    const specFileRel = spec._file || '';
    const absSpecFile = resolveSpecFile(specFileRel);
    const fileShort   = specFileRel;
    const fileRef     = spec.line ? `${fileShort}:${spec.line}` : fileShort;
    const testTitle   = spec.title || 'Untitled test';
    const notes       = ((test && test.annotations) || []).filter(a => a && a.description);
    const notesHtml   = notes.length
      ? `<div class="tc-notes">${notes.map(a => `<span class="tc-note tc-note-${esc(a.type)}">${esc(a.type)}: ${esc(a.description)}</span>`).join('')}</div>`
      : '';

    /* ── ERRORS SECTION ── */
    const err = result.error || (result.errors && result.errors[0]);
    let errSection = '';
    if (err && isFailed) {
      const errLoc  = parseErrorLoc(err.stack || '');
      const errCode = errLoc
        ? renderCodeBlock(
            extractAround(errLoc.file, errLoc.line, 3, 3) || [],
            errLoc.file.replace(process.cwd() + path.sep, '') + ':' + errLoc.line
          )
        : '';
      const stackText = stripAnsi((err.stack || '')).split('\n').slice(1, 6).join('\n');
      const errMsg = esc(stripAnsi(err.message || '')).replace(/\n/g, '<br>');
      errSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('ERR${idx}',this)"><span class="sec-chev">⌄</span> Errors</div>
  <div class="pw-sec-body" id="ERR${idx}">
    <div class="err-msg-box">
      <pre class="err-msg-text">${errMsg}</pre>
      <button class="copy-prompt-btn" data-copy="${esc(stripAnsi(err.message || ''))}" onclick="cpBtn(this,event)">Copy prompt</button>
    </div>
    ${errCode}
    ${stackText ? `<pre class="err-stack">${esc(stackText)}</pre>` : ''}
  </div>
</div>`;
    }

    /* ── TEST STEPS SECTION ── */
    const steps     = result.steps || [];
    const stepsHtml = steps.length
      ? renderSteps(steps, absSpecFile, fileShort, 0)
      : '<div class="no-steps">No steps recorded.</div>';
    const stepsSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('STP${idx}',this)"><span class="sec-chev">⌄</span> Test Steps</div>
  <div class="pw-sec-body" id="STP${idx}">
    <div class="steps-list">${stepsHtml}</div>
  </div>
</div>`;

    /* ── SCREENSHOTS SECTION ── */
    const atts   = result.attachments || [];
    const shots  = atts.filter(a => a.contentType && a.contentType.startsWith('image/'));
    let shotSection = '';
    if (shots.length) {
      const imgs = shots.map(a => {
        const uri = imgDataUri(a.path);
        if (!uri) return '';
        return `<div class="media-item">
  <img src="${uri}" class="screenshot-img" loading="lazy"/>
  <div class="att-row"><span class="att-ico">📄</span><span class="att-lbl">screenshot</span></div>
</div>`;
      }).filter(Boolean).join('');
      if (imgs) shotSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('SCR${idx}',this)"><span class="sec-chev">⌄</span> Screenshots</div>
  <div class="pw-sec-body" id="SCR${idx}">${imgs}</div>
</div>`;
    }

    /* ── TRACES SECTION ── */
    const traces = atts.filter(a => a.name === 'trace' || (a.path && a.path.endsWith('.zip')));
    let traceSection = '';
    if (traces.length) {
      const thtml = traces.map(a => {
        const cmd = `npx playwright show-trace "${a.path || ''}"`;
        return `<div class="att-row">
  <span class="att-ico">📄</span>
  <span class="att-link" data-copy="${esc(cmd)}" onclick="cpBtn(this,event)" title="Click to copy command">${esc(a.name || 'trace')}</span>
</div>`;
      }).join('');
      traceSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('TRC${idx}',this)"><span class="sec-chev">⌄</span> Traces</div>
  <div class="pw-sec-body" id="TRC${idx}">${thtml}</div>
</div>`;
    }

    /* ── VIDEOS SECTION ── */
    const vids = atts.filter(a => a.contentType && a.contentType.startsWith('video/'));
    let vidSection = '';
    if (vids.length) {
      const vhtml = vids.map(a => {
        const src = 'file://' + (a.path || '');
        return `<div class="media-item">
  <video controls class="video-player"><source src="${esc(src)}"/></video>
  <div class="att-row"><span class="att-ico">📄</span><a href="${esc(src)}" class="att-link" target="_blank">video</a></div>
</div>`;
      }).join('');
      vidSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('VID${idx}',this)"><span class="sec-chev">⌄</span> Videos</div>
  <div class="pw-sec-body" id="VID${idx}">${vhtml}</div>
</div>`;
    }

    /* ── OTHER ATTACHMENTS ── */
    const others = atts.filter(a => !shots.includes(a) && !traces.includes(a) && !vids.includes(a));
    let attSection = '';
    if (others.length) {
      const ohtml = others.map(a => {
        const src = 'file://' + (a.path || '');
        return `<div class="att-row">
  <span class="att-ico">📄</span>
  <a href="${esc(src)}" class="att-link" target="_blank">${esc(a.name || 'attachment')}</a>
</div>`;
      }).join('');
      attSection = `
<div class="pw-section">
  <div class="pw-sec-hdr open" onclick="togSec('ATT${idx}',this)"><span class="sec-chev">⌄</span> Attachments</div>
  <div class="pw-sec-body" id="ATT${idx}">${ohtml}</div>
</div>`;
    }

    const runTabCls  = isPassed ? 'rt-pass' : isFailed ? 'rt-fail' : 'rt-skip';
    const runTabIcon = isPassed ? '✓' : '✗';

    return `
<div class="test-card" data-status="${statusCls}" id="TC${idx}">
  <div class="tc-hdr" onclick="togCard(${idx})">
    <span class="${icCls} tc-icon">${icon}</span>
    <div class="tc-meta">
      <span class="tc-name">${esc(testTitle)}</span>
      <span class="tc-file">${esc(fileRef)}</span>
    </div>
    <span class="tc-badge">${esc(project)}</span>
    <span class="tc-dur">${d}</span>
    <span class="tc-arr" id="TA${idx}">›</span>
  </div>
  <div class="tc-body" id="TB${idx}">
    <div class="det-hdr">
      <div>
        <h2 class="det-title">${esc(testTitle)}</h2>
        <span class="det-file">${esc(fileRef)}</span>
        ${notesHtml}
      </div>
      <div class="det-right">
        <span class="tc-badge">${esc(project)}</span>
        <span class="det-sep">|</span>
        <span class="det-dur">${d}</span>
      </div>
    </div>
    <div class="run-tabs-row">
      <div class="run-tab ${runTabCls}"><span>${runTabIcon}</span> Run</div>
    </div>
    ${errSection}
    ${stepsSection}
    ${shotSection}
    ${traceSection}
    ${vidSection}
    ${attSection}
    <div style="height:16px"></div>
  </div>
</div>`;
  }).join('');

  /* ── CSS ── */
  const css = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
  background:#12131a;color:#cdd6f4;font-size:14px;line-height:1.5}
a{color:#89b4fa;text-decoration:none}
a:hover{text-decoration:underline}

/* ── TOP BAR ── */
.topbar{position:sticky;top:0;z-index:200;background:#1e1e2e;
  border-bottom:1px solid #313244;padding:8px 20px;
  display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
.search-wrap{position:relative;flex:0 0 220px}
.search-wrap input{width:100%;background:#181825;border:1px solid #313244;
  border-radius:6px;padding:6px 12px 6px 30px;color:#cdd6f4;font-size:13px;outline:none}
.search-wrap input:focus{border-color:#89b4fa}
.search-wrap::before{content:'🔍';position:absolute;left:8px;top:50%;
  transform:translateY(-50%);font-size:11px;opacity:.5}
.tab{padding:5px 12px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:500;
  border:1px solid transparent;background:transparent;color:#6c7086;transition:all .12s;
  white-space:nowrap}
.tab:hover{background:#181825;color:#cdd6f4}
.tab.active{background:#181825;border-color:#313244;color:#cdd6f4}
.tab .cnt{display:inline-block;background:#313244;border-radius:10px;
  padding:1px 6px;font-size:11px;margin-left:4px;font-weight:700}
.tab.t-pass .cnt{background:#1e3a2f;color:#a6e3a1}
.tab.t-fail .cnt{background:#3a1e1e;color:#f38ba8}
.tab.t-flaky .cnt{background:#1e2a3a;color:#89b4fa}
.tab.t-skip .cnt{background:#3a3a1e;color:#f9e2af}
.topbar-right{font-size:11px;color:#45475a}

/* ── CONTENT ── */
.content{max-width:1100px;margin:0 auto;padding:16px 20px;
  display:flex;flex-direction:column;gap:6px}

/* ── TEST CARD ── */
.test-card{background:#1e1e2e;border-radius:8px;
  border:1px solid #313244;border-left:4px solid #45475a;overflow:hidden}
.test-card.pass{border-left-color:#a6e3a1}
.test-card.fail{border-left-color:#f38ba8}
.test-card.skip{border-left-color:#fab387}

/* Card header row */
.tc-hdr{display:flex;align-items:center;gap:10px;padding:12px 16px;
  cursor:pointer;user-select:none;transition:background .1s}
.tc-hdr:hover{background:#252535}
.tc-icon{font-size:15px;flex-shrink:0;width:18px;text-align:center}
.tc-meta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.tc-name{font-weight:600;font-size:14px;color:#cdd6f4}
.tc-notes{display:flex;flex-direction:column;gap:4px;margin-top:8px}
.tc-note{font-size:12px;color:#a6adc8;background:#1e1e2e;border-left:3px solid #6c7086;padding:4px 8px;border-radius:3px}
.tc-note-issue{border-left-color:#f9e2af;color:#f9e2af}
.tc-note-cleanup{border-left-color:#f38ba8;color:#f38ba8}
.tc-file{font-size:11px;color:#6c7086}
.tc-badge{background:#1a3a5c;color:#89b4fa;font-size:11px;font-weight:700;
  padding:2px 8px;border-radius:12px;flex-shrink:0}
.tc-dur{font-size:12px;color:#6c7086;flex-shrink:0;min-width:45px;text-align:right}
.tc-arr{font-size:16px;color:#45475a;flex-shrink:0;transition:transform .2s;padding:0 2px;line-height:1}
.tc-arr.open{transform:rotate(90deg)}

/* Card body */
.tc-body{display:none;border-top:1px solid #313244}

/* ── DETAIL HEADER ── */
.det-hdr{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;
  padding:16px 20px 10px;gap:8px;flex-wrap:wrap;text-align:left}
.det-title{font-size:20px;font-weight:700;color:#cdd6f4;margin-bottom:4px}
.det-file{font-size:12px;color:#89b4fa;cursor:pointer}
.det-right{display:flex;align-items:center;justify-content:flex-start;gap:8px;flex-shrink:0;flex-wrap:wrap}
.det-sep{color:#45475a}
.det-dur{font-size:13px;color:#6c7086}

/* ── RUN TABS ── */
.run-tabs-row{padding:0 20px 12px;display:flex;justify-content:flex-start;gap:8px}
.run-tab{display:inline-flex;align-items:center;gap:6px;padding:5px 14px;
  border-radius:4px;font-size:13px;font-weight:600;
  border:1px solid #313244;background:#181825;color:#6c7086}
.rt-pass{border-color:#a6e3a1;background:#1e3a2f;color:#a6e3a1}
.rt-fail{border-color:#f38ba8;background:#3a1e1e;color:#f38ba8}
.rt-skip{border-color:#fab387;background:#2d1e0e;color:#fab387}

/* ── SECTIONS ── */
.pw-section{margin:0 12px 6px;border:1px solid #313244;border-radius:6px;overflow:hidden}
.pw-sec-hdr{display:flex;align-items:center;gap:8px;padding:10px 16px;
  font-weight:600;font-size:13px;color:#a6adc8;cursor:pointer;user-select:none;
  background:#181825;border-bottom:1px solid #313244;transition:background .1s}
.pw-sec-hdr:hover{background:#1e1e2e}
.pw-sec-hdr .sec-chev{font-size:16px;line-height:1;color:#45475a;
  display:inline-block;transition:transform .2s}
.pw-sec-hdr.closed .sec-chev{transform:rotate(-90deg)}
.pw-sec-body{background:#181825}

/* ── ERRORS ── */
.err-msg-box{display:flex;align-items:flex-start;justify-content:space-between;
  padding:12px 16px;gap:12px;flex-wrap:wrap;background:#1e1e2e;
  border-bottom:1px solid #313244}
.err-msg-text{font-family:'JetBrains Mono','Cascadia Code','Fira Code',monospace;
  font-size:12px;color:#cdd6f4;flex:1;white-space:pre-wrap;word-break:break-word;
  line-height:1.6}
.copy-prompt-btn{flex-shrink:0;padding:4px 12px;font-size:12px;border-radius:4px;
  border:1px solid #45475a;background:#313244;color:#cdd6f4;cursor:pointer;
  align-self:flex-start}
.copy-prompt-btn:hover{background:#45475a}
.err-stack{padding:8px 16px;font-size:11px;color:#6c7086;
  font-family:'JetBrains Mono',monospace;background:#12131a;
  white-space:pre-wrap;word-break:break-all;border-top:1px solid #21262d}

/* ── CODE BLOCKS ── */
.code-block{border-top:1px solid #21262d;background:#0d1117;overflow:hidden}
.code-hdr{display:flex;align-items:center;justify-content:space-between;
  padding:5px 12px;background:#161b22;border-bottom:1px solid #21262d}
.code-hdr-file{font-size:11px;color:#6c7086;font-family:'JetBrains Mono',monospace}
.copy-btn{padding:2px 10px;font-size:11px;border-radius:3px;
  border:1px solid #30363d;background:#161b22;color:#8b949e;cursor:pointer}
.copy-btn:hover{background:#1c2128}
.code-tbl{width:100%;border-collapse:collapse;
  font-family:'JetBrains Mono','Cascadia Code','Fira Code',monospace;
  font-size:12px;line-height:1.7}
.code-tbl tr:hover td{background:rgba(255,255,255,.03)}
.code-tbl tr.err-ln td{background:rgba(243,139,168,.07)}
.lnum{padding:0 10px 0 12px;color:#3d444d;text-align:right;user-select:none;
  vertical-align:top;white-space:nowrap;min-width:38px;
  border-right:1px solid #21262d}
.larr{padding:0 4px;vertical-align:top;width:18px;text-align:center}
.err-arr{color:#f38ba8;font-size:14px;font-weight:900;line-height:1.7}
.no-arr{color:transparent}
.lcode{padding:0 16px 0 6px;color:#e6edf3;white-space:pre;
  overflow:hidden;text-overflow:ellipsis}
.code-tbl tr.err-ln .lnum{color:#f38ba8}
.code-tbl tr.err-ln .lcode{color:#ffc8d3}

/* ── STEPS ── */
.steps-list{padding:4px 0}
.step-wrap{border-bottom:1px solid #1a1a2e}
.step-wrap:last-child{border-bottom:none}
.step-row{display:flex;align-items:center;gap:7px;padding:7px 16px 7px 0;
  cursor:pointer;font-size:13px;min-height:36px;transition:background .08s}
.step-row:hover{background:#252535}
.chev{font-size:14px;color:#45475a;flex-shrink:0;transition:transform .15s;
  width:14px;text-align:center;line-height:1}
.chev.open{transform:rotate(90deg)}
.chev-leaf{font-size:14px;color:#313244;flex-shrink:0;width:14px;
  text-align:center;line-height:1;opacity:.5}
.ic-pass{color:#a6e3a1;font-size:13px;flex-shrink:0}
.ic-fail{color:#f38ba8;font-size:13px;flex-shrink:0}
.ic-skip{color:#fab387;font-size:13px;flex-shrink:0}
.step-ttl{flex:1;color:#cdd6f4;word-break:break-word}
.step-loc{color:#6c7086;font-size:11px;flex-shrink:0;margin-left:4px;white-space:nowrap}
.step-dur{font-size:11px;color:#45475a;flex-shrink:0;
  min-width:40px;text-align:right;padding-right:16px}
.step-code{display:none;margin-left:14px;border-top:1px solid #1a1a2e}
.step-kids{display:none}

/* ── MEDIA ── */
.media-item{padding:12px 16px}
.screenshot-img{max-width:100%;border-radius:4px;border:1px solid #313244;
  box-shadow:0 2px 12px rgba(0,0,0,.5);max-height:500px;object-fit:contain;display:block}
.video-player{max-width:100%;border-radius:4px;background:#000;
  max-height:400px;display:block}
.att-row{display:flex;align-items:center;gap:6px;padding:8px 16px;font-size:12px}
.att-ico{opacity:.6}
.att-link{color:#89b4fa;cursor:pointer}
.att-link:hover{text-decoration:underline}
.att-lbl{color:#6c7086}
.no-steps{padding:12px 16px;font-size:12px;color:#45475a}
footer{text-align:center;padding:24px;font-size:11px;color:#313244}
`;

  /* ── JS ── */
  const js = `
function togCard(i){
  var b=document.getElementById('TB'+i),a=document.getElementById('TA'+i);
  var open=b.style.display==='block';
  b.style.display=open?'none':'block';
  if(a) a.classList.toggle('open',!open);
}
function togStep(sid,cid,row,e){
  e.stopPropagation();
  var kids=document.getElementById(sid);
  var code=document.getElementById(cid);
  var ch=row.querySelector('.chev');
  var open=kids.style.display==='block';
  kids.style.display=open?'none':'block';
  code.style.display=open?'none':'block';
  if(ch) ch.classList.toggle('open',!open);
}
function togCode(cid,row,e){
  e.stopPropagation();
  var code=document.getElementById(cid);
  var ch=row.querySelector('.chev-leaf');
  var open=code.style.display==='block';
  code.style.display=open?'none':'block';
  if(ch) ch.style.opacity=open?'.5':'1';
}
function togSec(id,hdr){
  var b=document.getElementById(id);
  var open=b.style.display!=='none'&&b.style.display!=='';
  b.style.display=open?'none':'block';
  hdr.classList.toggle('closed',open);
}
function cpCode(btn,e){
  e.stopPropagation();
  var blk=btn.closest('.code-block');
  if(!blk) return;
  var text=Array.from(blk.querySelectorAll('.lcode'))
    .map(function(td){return td.innerText||td.textContent||'';}).join('\\n');
  navigator.clipboard.writeText(text).then(function(){
    btn.textContent='Copied!';
    setTimeout(function(){btn.textContent='Copy';},1500);
  });
}
function cpBtn(btn,e){
  e.stopPropagation();
  var text=btn.dataset.copy||'';
  navigator.clipboard.writeText(text).then(function(){
    var old=btn.textContent;
    btn.textContent='Copied!';
    setTimeout(function(){btn.textContent=old;},1500);
  });
}
function setTab(t,btn){
  document.querySelectorAll('.tab').forEach(function(b){b.classList.remove('active');});
  btn.classList.add('active');
  document.querySelectorAll('.test-card').forEach(function(c){
    c.style.display=(t==='all'||c.dataset.status===t)?'':'none';
  });
}
function doSearch(q){
  var lq=q.toLowerCase();
  document.querySelectorAll('.test-card').forEach(function(c){
    var f=c.querySelector('.tc-file'), n=c.querySelector('.tc-name');
    var txt=(n?n.textContent:'')+' '+(f?f.textContent:'');
    c.style.display=(!lq||txt.toLowerCase().includes(lq))?'':'none';
  });
}
window.addEventListener('DOMContentLoaded',function(){
  /* Auto-expand failed tests */
  document.querySelectorAll('.test-card.fail').forEach(function(c){
    var idx=c.id.replace('TC','');
    var b=document.getElementById('TB'+idx),a=document.getElementById('TA'+idx);
    if(b){b.style.display='block';if(a)a.classList.add('open');}
  });
});
`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>ZeonAI Test Report — ${esc(runTime)}</title>
<style>${css}</style>
</head>
<body>
<div class="topbar">
  <div class="search-wrap">
    <input id="srch" placeholder="Search tests" oninput="doSearch(this.value)"/>
  </div>
  <button class="tab active" onclick="setTab('all',this)">All <span class="cnt">${total}</span></button>
  <button class="tab t-pass" onclick="setTab('pass',this)">Passed <span class="cnt">${passed}</span></button>
  <button class="tab t-fail" onclick="setTab('fail',this)">× Failed <span class="cnt">${failed}</span></button>
  <button class="tab t-flaky" onclick="setTab('flaky',this)">Flaky <span class="cnt">${flaky}</span></button>
  <button class="tab t-skip" onclick="setTab('skip',this)">Skipped <span class="cnt">${skipped}</span></button>
  <span class="topbar-right">${esc(runTime)} · ${totalDur}</span>
</div>
<div class="content" id="content">${testCards}</div>
<footer>ZeonAI Playwright Report · ${esc(runTime)}</footer>
<script>${js}</script>
</body>
</html>`;
}
