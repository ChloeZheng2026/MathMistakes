/* 版本检查：网页缓存了旧文件时自动换成新版 */
const APP_VER = '20261230f';
document.addEventListener('DOMContentLoaded', () => { const v = document.getElementById('appVer'); if (v) v.textContent = '当前版本 ' + APP_VER; });
setTimeout(() => { const v = document.getElementById('appVer'); if (v) v.textContent = '当前版本 ' + APP_VER; }, 0);
(async () => {
  try {
    const t = await (await fetch('index.html?_=' + Date.now(), { cache: 'no-store' })).text();
    const m = t.match(/app\.js\?v=([\w.-]+)/);
    if (m && m[1] !== APP_VER && !sessionStorage.getItem('cuoti-upd-' + m[1])) {
      sessionStorage.setItem('cuoti-upd-' + m[1], '1');
      location.replace(location.pathname + '?v=' + m[1] + location.hash);
    }
  } catch {}
})();
(() => {
const $ = s => document.querySelector(s);
const ERR_TYPES = ['概念不清','审题偏差','计算失误','方法不当','知识遗漏','步骤不严谨'];
const DEFAULTS = {
  url: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
  model: 'doubao-seed-2-1-turbo-260628',
  key: '',
  think: 'disabled'
};

const SAMPLE = {
  title:'由“和”求“平方和”', grade:'初二', topic:'整式乘法与因式分解', knowledgePoints:['完全平方公式','整体代入'],
  question:'已知 $x+\\dfrac{1}{x}=3$，求 $x^2+\\dfrac{1}{x^2}$ 的值。',
  studentAnswer:'$x^2+\\dfrac{1}{x^2}=3^2=9$',
  errorType:'概念不清',
  errorAnalysis:'把 $(a+b)^2$ 当成了 $a^2+b^2$，漏掉了中间项 $2ab$。这里 $a=x,\\ b=\\dfrac1x$，$2ab=2$，所以多算了 2。',
  motherProblem:{ name:'完全平方公式的变形求值', statement:'已知 $a+b$ 与 $ab$（或 $a-b$）的值，求 $a^2+b^2$ 的值。',
    method:'$a^2+b^2=(a+b)^2-2ab=(a-b)^2+2ab$；当 $b=\\dfrac1a$ 时 $ab=1$，于是 $x^2+\\dfrac1{x^2}=\\left(x+\\dfrac1x\\right)^2-2$。',
    keyIdea:'看到“和”与“平方和”，立刻想到完全平方公式，并补上 $2ab$。' },
  solution:[
    {step:'找关系', detail:'$\\left(x+\\dfrac1x\\right)^2=x^2+2\\cdot x\\cdot\\dfrac1x+\\dfrac1{x^2}=x^2+2+\\dfrac1{x^2}$'},
    {step:'移项变形', detail:'$x^2+\\dfrac1{x^2}=\\left(x+\\dfrac1x\\right)^2-2$'},
    {step:'整体代入', detail:'$=3^2-2=7$'}],
  answer:'$7$',
  pitfalls:['$(a+b)^2\\neq a^2+b^2$，中间项 $2ab$ 不能丢','$x\\cdot\\dfrac1x=1$，所以中间项是常数 $2$'],
  summary:'已知“和”求“平方和”：先平方，再减去 2 倍积。',
  practice:[
    {question:'已知 $x-\\dfrac1x=2$，求 $x^2+\\dfrac1{x^2}$ 的值。', answer:'$6$', solution:'$x^2+\\dfrac1{x^2}=\\left(x-\\dfrac1x\\right)^2+2=4+2=6$'},
    {question:'已知 $x+\\dfrac1x=3$，求 $x^4+\\dfrac1{x^4}$ 的值。', answer:'$47$', solution:'先求 $x^2+\\dfrac1{x^2}=3^2-2=7$，再平方一次：$x^4+\\dfrac1{x^4}=7^2-2=47$'}]
};

const state = { items:[], view:'exam', current:null, currentImg:null, saved:false, img:null, loading:false,
  filter:{topic:'全部', type:'全部', status:'全部'}, open:new Set(), confirmDel:null, busy:new Set(), printSel:null };
let ctrl = null;

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* 题目排版：小问 (1)(2)、①②、【含图】说明各起一行（只动 $…$ 公式以外的文字） */
const qlay = s => s.split(/(\$\$?[^$]*\$\$?)/).map((seg, i) => i % 2 ? seg : seg
  .replace(/([^\n\s(（])\s*([(（][1-9]\d?[)）])(?=\s*[\u4e00-\u9fff])/g, (m, a, b) => /[A-Za-z0-9_^]/.test(a) ? m : a + '\n' + b)
  .replace(/①[^①②③④⑤⑥⑦⑧⑨\n]*(?:[②③④⑤⑥⑦⑧⑨][^①②③④⑤⑥⑦⑧⑨\n]*)+/g, run => { const parts = run.split(/(?=[②③④⑤⑥⑦⑧⑨])/); return parts.some(x => x.trim().length > 12) ? parts.map(x => x.trim()).join('\n') : run; })   // 长的才分行，短选项留在一行
  .replace(/([^\n])\s*(【含图】)/g, '$1\n$2')).join('');
const tx = s => esc(qlay(String(s ?? '').replace(/\\n(?![a-z])/g, '\n'))).replace(/\n/g,'<br>');
const fmtDate = t => { const d=new Date(t); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
function typeset(el){
  const MJ = window.MathJax;
  if (MJ && MJ.typesetPromise) {
    return (MJ.startup && MJ.startup.promise ? MJ.startup.promise : Promise.resolve())
      .then(() => { MJ.typesetClear && MJ.typesetClear([el]); return MJ.typesetPromise([el]); }).catch(()=>{});
  }
  return Promise.resolve();
}
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k,v) => { try { localStorage.setItem(k,v); return true; } catch { return false; } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

/* ---------- settings ---------- */
function getSettings(){ let s = {}; try { s = JSON.parse(lsGet('cuoti-settings') || '{}'); } catch {} return { ...DEFAULTS, ...s }; }
function saveSettings(s){ lsSet('cuoti-settings', JSON.stringify(s)); refreshKeyBar(); }
function refreshKeyBar(){ $('#needKey').hidden = !!getSettings().key; }
const dlg = $('#setDlg');
function openSettings(){
  const s = getSettings(); $('#sUrl').value = s.url; $('#sKey').value = s.key; $('#sModel').value = s.model; $('#sThink').value = s.think;
  $('#sStatus').textContent = ''; $('#bStatus').textContent = '';
  renderUsage();
  const g = ghCfg(); $('#ghRepo').value = g.repo; $('#ghToken').value = g.token; $('#ghAuto').checked = g.auto !== false; renderGhStatus();
  dlg.showModal ? dlg.showModal() : dlg.setAttribute('open','');
}
const formSettings = () => ({ url: $('#sUrl').value.trim() || DEFAULTS.url, key: $('#sKey').value.trim(), model: $('#sModel').value.trim() || DEFAULTS.model, think: $('#sThink').value });
$('#openSet').addEventListener('click', openSettings);
$('#needKeyBtn').addEventListener('click', openSettings);
$('#setForm').addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'save') { saveSettings(formSettings()); ghSave(ghForm()); } });
$('#sTest').addEventListener('click', async () => {
  const st = $('#sStatus'); st.classList.remove('err'); st.textContent = '正在连接…';
  try {
    const t = await callLLM('请只回复两个字：正常', null, { settings: formSettings(), stream: false });
    st.textContent = '连接成功，模型回复：' + t.trim().slice(0, 30);
  } catch (err) { st.textContent = errText(err); st.classList.add('err'); }
});

/* ---------- storage (IndexedDB) ---------- */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('cuotiben', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath:'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => {
    const t = db.transaction('items', mode); const req = fn(t.objectStore('items'));
    t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return { all: () => run('readonly', s => s.getAll()), put: o => run('readwrite', s => s.put(o)), del: id => run('readwrite', s => s.delete(id)) };
})();
let idbOK = true;
/* 多个孩子：每道错题带 profileId，界面只显示当前孩子的 */
function loadProfiles(){
  try { const p = JSON.parse(lsGet('cuoti-profiles') || 'null'); if (Array.isArray(p) && p.length) return p; } catch {}
  return [{ id: 'p' + uid(), name: '孩子 1', grade: lsGet('cuoti-grade') || '初二' }];
}
let profiles = loadProfiles();
let curPid = profiles.some(p => p.id === lsGet('cuoti-active')) ? lsGet('cuoti-active') : profiles[0].id;
/* 科目：每道错题属于一个科目，界面只显示当前科目的 */
const SUBJECTS = ['数学','语文','英语','科学','其他'];
let curSubj = SUBJECTS.includes(lsGet('cuoti-subject')) ? lsGet('cuoti-subject') : '数学';
const subjOf = it => it.subject || '数学';
const rk = (pid = curPid, sj = curSubj) => pid + (sj === '数学' ? '' : '@' + sj);
const SUBJ_NOTE = {
  语文: `【语文题特别要求】题目、拼音、古诗文、生字词照原文誊写，不要改写；阅读题的材料很长时，question 里只保留和这道题有关的段落；不要用 LaTeX，不要用 $ 符号；figure 写 null，题目带插图时写 {"photo":true}；errorType 改为从 字词/拼音/古诗文/阅读理解/句子运用/写作/审题偏差/粗心 中选一个；motherProblem 表示这类题的考点、通用答题方法或答题模板；巩固题出同一考点的语文题。`,
  英语: `【英语题特别要求】题目、选项、学生作答和答案都保持英文原文，不要翻译；错因、讲解、解析用中文，需要时附上英文例句；不要用 LaTeX，不要用 $ 符号；figure 写 null，题目带图片时写 {"photo":true}；errorType 改为从 词汇/语法/拼写/句型/阅读理解/听力/审题偏差/粗心 中选一个；motherProblem 表示这类题的考点和通用做法（如“一般现在时第三人称单数”）；巩固题出同一考点的英文题。`,
  科学: `【科学题特别要求】公式、单位、化学式可以用 $ 包裹的 LaTeX；坐标图、统计图、简单的线条示意图可以按【图形格式】画；实验装置、动植物、天体、实物等插图写 {"photo":true}；errorType 改为从 概念不清/审题偏差/计算失误/实验理解/知识遗漏/粗心 中选一个；motherProblem 表示这类题的核心原理和通用分析方法；巩固题出同一知识点的科学题。`,
  其他: `【学科说明】这道题不是数学题，请按它所属学科的特点来分析（先判断是哪门课）；题目照原文誊写；不需要公式时不要用 LaTeX；figure 写 null，题目带插图时写 {"photo":true}；errorType 可从 概念不清/审题偏差/记忆错误/方法不当/知识遗漏/粗心 中选；motherProblem 表示这类题的考点和通用方法。`
};
function subjPrompt(p){
  if (curSubj === '数学' || typeof p !== 'string' || p.includes('】这道题不是数学题') || Object.values(SUBJ_NOTE).some(n => p.endsWith(n))) return p;
  const w = curSubj === '其他' ? '' : curSubj;
  p = p.replace(/数学式/g, '\u0001').replace(/数学坐标/g, '\u0002').replace(/数学/g, w).replace(/\u0001/g, '公式').replace(/\u0002/g, '数学坐标');
  return p + '\n\n' + SUBJ_NOTE[curSubj];
}
const saveProfiles = () => { lsSet('cuoti-profiles', JSON.stringify(profiles)); lsSet('cuoti-active', curPid); if (typeof scheduleGhBackup === 'function') try { scheduleGhBackup(); } catch {} };
/* 年级每年 9 月 1 日自动升一级：记下设置年级时所在的学年，之后按学年差往上加 */
const GRADES = ['小学一年级','小学二年级','小学三年级','小学四年级','小学五年级','小学六年级','初一','初二','初三','高一','高二','高三'];
const schoolYear = (d = new Date()) => d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
const setProfGrade = (p, g) => { p.grade = g; p.gradeYear = schoolYear(); };
const promoted = [];
for (const p of profiles) {
  if (!p.gradeYear) { p.gradeYear = schoolYear(); continue; }
  const k = GRADES.indexOf(p.grade), up = schoolYear() - p.gradeYear;
  if (k >= 0 && up > 0) { const g = GRADES[Math.min(GRADES.length - 1, k + up)]; if (g !== p.grade) promoted.push(`${p.name} 升到${g}`); p.grade = g; p.gradeYear = schoolYear(); }
}
saveProfiles();
const curProfile = () => profiles.find(p => p.id === curPid) || profiles[0];
state.all = [];
const sortItems = () => { state.items = state.all.filter(i => i.profileId === curPid && subjOf(i) === curSubj).sort((a,b) => b.createdAt - a.createdAt); };
const store = {
  async load(){
    try { state.all = await idb.all() || []; } catch { idbOK = false; state.all = []; }
    for (const it of state.all) if (!it.profileId || !profiles.some(p => p.id === it.profileId)) { it.profileId = profiles[0].id; if (idbOK) await idb.put(it).catch(() => {}); }
    sortItems();
  },
  async add(obj){ obj.id = obj.id || uid(); obj.updatedAt = obj.updatedAt || obj.createdAt || Date.now(); obj.profileId = obj.profileId || curPid; if (idbOK) await idb.put(obj); state.all.push(obj); sortItems(); afterChange(); },
  async update(id, patch){ const it = state.all.find(i => i.id === id); if (!it) return; Object.assign(it, patch, { updatedAt: Date.now() }); if (idbOK) await idb.put(it); afterChange(); },
  async remove(id){ addTomb('items', [id]); if (idbOK) await idb.del(id); state.all = state.all.filter(i => i.id !== id); sortItems(); afterChange(); }
};
function afterChange(){ scheduleGhBackup(); renderBook(); if (state.view === 'print') renderPrint(); if (state.view === 'weak') renderWeak(); }

/* backup */
$('#exp').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app:'cuotiben', version:3, exportedAt: Date.now(), profiles, items: state.all, settings: settingsForBackup(), github: (({ repo, token, auto }) => ({ repo, token, auto }))(ghCfg()) })], { type:'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `错题本备份_${fmtDate(Date.now())}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('#bStatus').textContent = `已导出 ${profiles.length} 个孩子的 ${state.all.length} 道错题，以及 API Key、模型和 GitHub Token。这个文件里有密钥，不要发给别人。`;
});
$('#imp').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; const bs = $('#bStatus'); bs.classList.remove('err');
  try {
    const data = JSON.parse(await f.text()); const items = Array.isArray(data) ? data : data.items;
    if (!Array.isArray(items)) throw new Error('文件格式不对');
    for (const p of (data.profiles || [])) if (p && p.id && !profiles.some(x => x.id === p.id)) profiles.push({ id: p.id, name: p.name || '孩子', grade: p.grade || '初二' });
    saveProfiles(); renderProfileBtn();
    const gotS = applySettingsIfEmpty(data.settings); let gotG = false;
    if (data.github?.token && !ghCfg().token) { ghSave({ repo: data.github.repo || '', token: data.github.token, auto: data.github.auto !== false }); gotG = true; }
    if (gotS || gotG) { const s = getSettings(), g = ghCfg(); $('#sKey').value = s.key; $('#sModel').value = s.model; $('#sUrl').value = s.url; $('#ghRepo').value = g.repo; $('#ghToken').value = g.token; refreshKeyBar(); }
    let n = 0; for (const it of items) { if (!it || !it.question) continue; it.id = it.id || uid();
      if (!it.profileId || !profiles.some(p => p.id === it.profileId)) it.profileId = curPid;
      if (!state.all.some(x => x.id === it.id)) { if (idbOK) await idb.put(it); state.all.push(it); n++; } }
    sortItems(); afterChange(); bs.textContent = `导入了 ${n} 道新错题（重复的已跳过）${gotS ? '，恢复了 API Key 和模型' : ''}${gotG ? '，恢复了 GitHub 同步设置' : ''}。`;
  } catch (err) { bs.textContent = '导入失败：' + (err.message || err); bs.classList.add('err'); }
  e.target.value = '';
});

/* ---------- views ---------- */
const VIEWS = ['exam','book','weak','print'];
function setView(v){
  state.view = v;
  for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  for (const x of VIEWS) $('#v-' + x).hidden = x !== v; $('#v-analyze').hidden = true;
  if (v === 'print') { state.sheetStart = Date.now(); renderPrint(); }
  if (v === 'book') renderBook();
  if (v === 'exam') { renderExam(); renderExamPages(); }
  if (v === 'weak') renderWeak();
  try { history.replaceState(null,'','#'+v); } catch {}
}
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));

/* ---------- analysis card ---------- */
const tabSel = {};
const TABS = [['diag','错因'],['mother','母题'],['sol','解法'],['prac','巩固']];
function sheetHTML(a, o = {}){
  const key = o.key || 'cur', cur = tabSel[key] || 'diag';
  const kp = (a.knowledgePoints || []).map(k => `<span class="chip">${esc(k)}</span>`).join('');
  const steps = (a.solution || []).map(s => `<li><div><b>${tx(s.step)}</b>${tx(s.detail)}${figSVG(s.figure)}</div></li>`).join('');
  const pits = (a.pitfalls || []).map(p => `<li>${tx(p)}</li>`).join('');
  let prac;
  if (a.practice == null) prac = `<div class="pwait"><span class="pen sm"></span>正在出 2 道同类题，可以先看错因和解法…</div>`;
  else if (!a.practice.length) prac = `<p class="status err">${esc(a.practiceErr || '还没有巩固题')}</p>${key === 'cur' ? '<button class="btn sm" data-act="retryprac">重新出题</button>' : ''}`;
  else prac = `<div class="prac">${a.practice.map((p,i) => `
    <div class="pq"><div class="t">巩固 ${i+1}${p.level ? ' · ' + esc(p.level) : i ? ' · 提高' : ' · 同难度'}${p.lastOk === false ? ' · 上次做错' : ''}</div><div>${tx(p.question)}</div>${figSVG(p.figure)}
      <details><summary>看答案与解析</summary><div class="sol"><p>答案：<span class="ans">${tx(p.answer)}</span></p><p>${tx(p.solution)}</p></div></details></div>`).join('')}</div>`;
  const m = a.motherProblem || {};
  const status = o.item ? statusChip(o.item) : '';
  const panels = {
    diag: `<span class="stamp">${esc(a.errorType || '待定')}</span>
      ${a.studentAnswer ? `<p>原作答：<span class="wrong">${tx(a.studentAnswer)}</span></p>` : ''}
      <p>${tx(a.errorAnalysis)}</p>
      ${pits ? `<p class="plabel">易错点</p><ul class="pit">${pits}</ul>` : ''}`,
    mother: `<div class="mbox"><div class="name">${esc(m.name || '')}</div>
      <dl><dt>母题</dt><dd>${tx(m.statement)}</dd><dt>通法</dt><dd>${tx(m.method)}</dd><dt>突破口</dt><dd>${tx(m.keyIdea)}</dd></dl></div>`,
    sol: `<ol class="steps">${steps}</ol><p class="mt">答案：<span class="ans">${tx(a.answer)}</span></p>`,
    prac
  };
  return `<article class="sheet" data-key="${esc(key)}">
    ${o.banner ? `<div class="banner">${o.banner}</div>` : ''}
    <div class="sheet-head"><h3>${esc(a.title || '错题分析')}</h3>
      <div class="meta">${status}<span>${esc(a.grade || '')}</span><span>·</span><span>${esc(a.topic || '')}</span>${kp}</div></div>
    <div class="qline"><span class="qlabel">原题</span><div class="body"><p>${tx(qText(a))}</p>${usePhoto(a) ? '' : figSVG(a.figure)}
      ${o.image ? (usePhoto({ ...a, image: o.image }) ? `<img class="qimg" src="${a.imageClean || o.image}" alt="题目配图">` : `<details class="pic"><summary>看原图</summary><img class="qimg" src="${o.image}" alt="错题原图"></details>`) : ''}</div></div>
    <div class="sumline"><span class="qlabel">归纳</span><div class="body">${tx(a.summary)}</div></div>
    <div class="stabs" role="tablist">${TABS.map(([k,l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === cur}">${l}${k === 'prac' && a.practice == null ? '<span class="dot"></span>' : ''}</button>`).join('')}</div>
    ${TABS.map(([k]) => `<div class="tpanel body" data-panel="${k}" ${k === cur ? '' : 'hidden'}>${panels[k]}</div>`).join('')}
    ${o.foot ? `<div class="sheet-foot">${o.foot}</div>` : ''}
  </article>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('.stabs [data-tab]'); if (!t) return;
  const sh = t.closest('.sheet'); tabSel[sh.dataset.key] = t.dataset.tab;
  sh.querySelectorAll('.stabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b === t)));
  sh.querySelectorAll('.tpanel').forEach(p => p.hidden = p.dataset.panel !== t.dataset.tab);
});

function renderResult(){
  const el = $('#result');
  if (state.loading) {
    el.innerHTML = `<div class="sheet"><div class="loading"><div class="pen"></div><b>正在批改…</b><div id="prog">识别题目、诊断错因、查找母题、生成巩固题</div></div></div>`;
    return;
  }
  if (!state.current) {
    el.innerHTML = sheetHTML(SAMPLE, { key:'sample', banner:'示例：上传你的错题后，这里会显示同样结构的分析结果。' });
  } else {
    const foot = state.saved
      ? `<span class="chip ok">已加入错题集</span><button class="btn sm" data-act="gobook">去错题集</button>`
      : `<span class="hint" style="margin:0">确认无误后保存，之后可在“打印”里整理成卷</span><button class="btn primary" data-act="save">加入错题集</button>`;
    el.innerHTML = sheetHTML(state.current, { image: state.currentImg, foot });
  }
  typeset(el);
}
$('#result').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'gobook') setView('book');
  if (b.dataset.act === 'retryprac' && state.current) { state.current.practice = null; renderResult(); fillPractice(state.current); }
  if (b.dataset.act === 'save') {
    b.disabled = true; b.textContent = '保存中…';
    try {
      const obj = { ...state.current, image: state.currentImg || null, createdAt: Date.now(), mastered: false, subject: curSubj };
      delete obj.practiceErr; if (!obj.practice) obj.practice = [];
      await store.add(obj); state.savedId = obj.id;
      state.saved = true; renderResult();
    } catch (err) { b.disabled = false; b.textContent = '加入错题集'; setStatus('保存失败：' + (err?.message || err), true); }
  }
});

/* ---------- input ---------- */
function setStatus(msg, err){ const s=$('#status'); s.textContent = msg || ''; s.classList.toggle('err', !!err); }
async function takeFile(file){
  if (!file || !file.type.startsWith('image/')) { setStatus('请选择图片文件（JPG / PNG）', true); return; }
  try {
    const img = await loadImg(file);
    state.img = img;
    $('#dropInner').innerHTML = `<img src="${scale(img, 900).toDataURL('image/jpeg', .8)}" alt="已选错题"><div class="hint">点击更换图片</div>`;
    setStatus('');
  } catch { setStatus('这张图片打不开，换一张 JPG 或 PNG 试试', true); }
}
function loadImg(file){ return new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
function scale(img, max){
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth*k); c.height = Math.round(img.naturalHeight*k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); return c;
}
$('#file').addEventListener('change', e => takeFile(e.target.files[0]));
const drop = $('#drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); takeFile(e.dataTransfer.files[0]); });
document.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/') || f.type === 'application/pdf'); if (f) { setView('exam'); addExamFiles([f]); } });
$('#clear').addEventListener('click', () => {
  state.img = null; $('#file').value = ''; $('#note').value = ''; $('#qtext').value = '';
  $('#dropInner').innerHTML = '<b>拍照或选择图片</b>支持拖入、粘贴截图<br>一次一道题效果最好'; setStatus(''); renderQPrev();
});
$('#egrade').innerHTML = $('#grade').innerHTML;
function syncGrade(){ $('#grade').value = curProfile().grade; $('#egrade').value = curProfile().grade; }
function setGrade(v){ setProfGrade(curProfile(), v); saveProfiles(); syncGrade(); renderProfileBtn(); }
$('#grade').addEventListener('change', e => setGrade(e.target.value));
$('#egrade').addEventListener('change', e => setGrade(e.target.value));

/* ---------- 豆包 API ---------- */
async function callLLM(prompt, imageDataUrl, opt = {}){
  const s = opt.settings || getSettings();
  if (!s.key) throw { code:'nokey' };
  prompt = subjPrompt(prompt);
  const content = imageDataUrl
    ? [{ type:'image_url', image_url:{ url: imageDataUrl } }, { type:'text', text: prompt }]
    : prompt;
  const stream = opt.stream !== false;
  const body = { model: s.model, stream, temperature: 0.2,
    messages: [{ role:'system', content:`你是严谨、耐心的中国中小学${curSubj === '其他' ? '' : curSubj}老师。严格按用户要求的格式输出。` }, { role:'user', content }] };
  const th = opt.think || s.think;
  if (th && th !== 'none' && !opt.noThink) body.thinking = { type: th };
  if (stream && !opt.noUsageOpt) body.stream_options = { include_usage: true };
  let r;
  try {
    r = await fetch(s.url, { method:'POST', signal: opt.signal,
      headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + s.key }, body: JSON.stringify(body) });
  } catch (err) {
    if (err.name === 'AbortError') throw { code:'aborted' };
    throw { code:'network', message: err.message };
  }
  if (!r.ok) {
    const t = await r.text().catch(() => ''); let m = '';
    try { const j = JSON.parse(t); m = [j.error?.code || j.code || '', j.error?.message || j.message || ''].filter(Boolean).join(': '); } catch {}
    if (r.status === 400 && body.thinking && /thinking/i.test(m + t)) return callLLM(prompt, imageDataUrl, { ...opt, noThink: true });
    if (r.status === 400 && body.stream_options && /stream_options|include_usage/i.test(m + t)) return callLLM(prompt, imageDataUrl, { ...opt, noUsageOpt: true });
    throw { code:'http', status: r.status, message: m || t.slice(0, 200) };
  }
  if (!stream) { const j = await r.json(); recordUsage(j.usage, s.model); return j.choices?.[0]?.message?.content || ''; }
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', text = '', think = 0, usage = null;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream:true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim(); if (!d || d === '[DONE]') continue;
        try {
          const j = JSON.parse(d); if (j.usage) usage = j.usage; const dl = j.choices?.[0]?.delta || {};
          if (dl.content) text += dl.content;
          if (dl.reasoning_content) think += dl.reasoning_content.length;
          opt.onText && opt.onText(text, think);
        } catch {}
      }
    }
  } catch (err) { recordUsage(usage, s.model, text, think); if (err.name === 'AbortError') throw { code:'aborted' }; throw err; }
  recordUsage(usage, s.model, text, think);
  return text;
}
/* ---------- 用量：记下每次调用的 token，按设置里的单价估算花费 ---------- */
const USAGE_DEF_PRICE = { in: 3, out: 15 };
function getUsage(){ try { return { days: {}, price: { ...USAGE_DEF_PRICE }, ...JSON.parse(lsGet('cuoti-usage') || '{}') }; } catch { return { days: {}, price: { ...USAGE_DEF_PRICE } }; } }
function recordUsage(u, model, text, think){
  const g = getUsage(), d = fmtDate(Date.now()), day = g.days[d] || { in: 0, out: 0, calls: 0, est: 0 };
  let i = u?.prompt_tokens, o = u?.completion_tokens;
  if (i == null || o == null) { i = 0; o = Math.round(((text || '').length + (think || 0)) * 0.8); day.est = 1; }  // 接口没返回用量时，按输出字数粗略估算
  day.in += i; day.out += o; day.calls++; g.days[d] = day;
  const keys = Object.keys(g.days).sort(); while (keys.length > 400) delete g.days[keys.shift()];
  lsSet('cuoti-usage', JSON.stringify(g)); if ($('#setDlg').open) renderUsage();
}
const yuan = (g, x) => (x.in * g.price.in + x.out * g.price.out) / 1e6;
const fmtTok = n => n >= 1e6 ? (n / 1e6).toFixed(2) + ' 百万' : n >= 1e4 ? (n / 1e4).toFixed(1) + ' 万' : String(n);
function renderUsage(){
  const el = $('#usageBox'); if (!el) return;
  const g = getUsage(), today = fmtDate(Date.now()), mon = today.slice(0, 7);
  const sum = f => Object.entries(g.days).filter(([k]) => f(k)).reduce((a, [, v]) => ({ in: a.in + v.in, out: a.out + v.out, calls: a.calls + v.calls, est: a.est || v.est }), { in: 0, out: 0, calls: 0, est: 0 });
  const row = (label, x) => `<tr><th>${label}</th><td>${x.calls}</td><td>${fmtTok(x.in)}</td><td>${fmtTok(x.out)}</td><td>${(v => v < 1 ? (v * 100).toFixed(1) + ' 分' : '¥' + v.toFixed(2))(yuan(g, x))}</td></tr>`;
  const T = sum(k => k === today), M = sum(k => k.startsWith(mon)), A = sum(() => true);
  const last = Object.keys(g.days).sort().slice(-7).reverse();
  el.innerHTML = `<table class="utab"><thead><tr><th></th><th>次数</th><th>输入</th><th>输出</th><th>约</th></tr></thead><tbody>
    ${row('今天', T)}${row('本月', M)}${row('全部', A)}</tbody></table>
    ${last.length ? `<details class="howto2"><summary>最近 7 天</summary><table class="utab">${last.map(k => row(k.slice(5), g.days[k])).join('')}</table></details>` : ''}
    ${A.est ? '<p class="hint">部分调用接口没有返回用量，是按字数估的。</p>' : ''}`;
  $('#upIn').value = g.price.in; $('#upOut').value = g.price.out;
}
function saveUsagePrice(){ const g = getUsage(); g.price = { in: Math.max(0, +$('#upIn').value || 0), out: Math.max(0, +$('#upOut').value || 0) }; lsSet('cuoti-usage', JSON.stringify(g)); renderUsage(); }
/* LaTeX in JSON: fix single backslashes that the model forgot to double */
/* 模型常把 LaTeX 的 \frac 写成单反斜杠，JSON 会把它当成转义。这里把 LaTeX 命令补成双反斜杠，
   但 \n（换行）、\t 等真正的 JSON 转义保持不动，免得题目里出现“\nA.”这种字 */
const TEX_NTRBF = new Set(['n','neq','ne','not','neg','nabla','nu','ni','notin','nless','ngtr','nleq','ngeq','nmid','nparallel','newline',
  'times','text','textbf','textit','theta','tau','to','tan','tanh','triangle','top','therefore','tilde','tfrac','textrm','textstyle','tbinom',
  'rho','right','rightarrow','Rightarrow','rangle','rceil','rfloor','rm','rbrace','rvert',
  'beta','bar','begin','binom','bf','boxed','because','bot','bigcup','bigcap','bmod','bullet','bigodot','backslash','boldsymbol','big','Big','bigl','bigr',
  'frac','forall','flat','frown','fbox']);
function fixBackslashes(t){
  return t.replace(/(^|[^\\])((?:\\\\)*)\\([a-zA-Z]+|[()[\]{},;:!%| ])/g, (m, pre, ev, w, off, str) => {
    const c = w[0];
    if (/[a-zA-Z]/.test(c)) {
      if (c === 'u' && /^u[0-9a-fA-F]{4}/.test(str.substr(off + pre.length + ev.length + 1, 5))) return m;                 // \u4e2d 这类 JSON 转义
      if ('ntrbf'.includes(c) && !TEX_NTRBF.has(w)) return m;                  // \nA、\t 等当成换行/制表
    }
    return pre + ev + '\\\\' + w;
  });
}
function parseJSON(raw){
  let t = String(raw || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) t = fence[1].trim();
  const a = t.search(/[{[]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a > 0 || (b >= 0 && b < t.length - 1)) t = t.slice(Math.max(a, 0), b + 1);
  t = fixBackslashes(t);
  try { return JSON.parse(t); } catch { throw { code:'invalid_json' }; }
}
function errText(err){
  const c = err?.code;
  if (c === 'nokey') return '还没填写 API Key，请先打开“设置”。';
  if (c === 'aborted') return '已取消。';
  if (c === 'invalid_json') return '模型返回的内容格式不完整，请再点一次“开始分析”。';
  if (c === 'unreadable') return '没认出题目：' + err.message + '。可以拍得更清楚些，或直接输入题目文字。';
  if (c === 'network') return '连不上接口（' + (err.message || '网络错误') + '）。请检查网络和“设置”里的接口地址；如果地址正确，可能是该接口不允许网页直接调用。';
  if (c === 'http') {
    const m = String(err.message || '');
    if (/SetLimitExceeded|FreeTokens|free\s*(tier|token|quota)|安心体验|推理限额|免费额度|inference limit|Safe Experience|paused/i.test(m)) return '这个模型的免费额度用完了，已经自动停止（开着“安心体验模式”，不会扣钱）。想继续用：在火山方舟控制台「开通管理」里关掉这个模型的安心体验模式，按量付费；或者在“设置”里换一个还有免费额度的模型。';
    if (/Overdue|欠费|余额不足|insufficient.*(balance|fund)|AccountOverdue/i.test(m)) return '火山引擎账户欠费或余额不足，先到火山引擎控制台充值，再回来重试。';
    if (/quota|QuotaExceeded|额度/i.test(m)) return '额度不足：' + m + '。到火山方舟控制台看一下这个模型的额度和账户余额。';
    if (err.status === 401) return 'API Key 无效或已过期（401），请在“设置”里重新填写。';
    if (err.status === 404) return '找不到这个模型（404），请检查“设置”里的模型名称，并确认已在方舟控制台开通。';
    if (err.status === 429) return '请求太频繁或额度不足（429）。' + (m ? '接口原话：' + m.slice(0, 160) : '请稍后再试。');
    return `接口报错 ${err.status}：${err.message}`;
  }
  return '出错了：' + (err?.message || c || err);
}

/* ---------- 图形：模型给出坐标，页面自己画成线条图 ---------- */
const FIG_SPEC = `【图形格式】figure 是一个 JSON 对象，用数学坐标（y 轴向上）描述图形，页面会据此画成线条图。可用字段（不需要的省略）：
- axes：有坐标系时才写，如 {"x":[-1,5],"y":[-1,4],"ticks":1,"grid":false}，ticks 是刻度间隔
- points：点，如 [{"id":"A","x":0,"y":0},{"id":"P","x":2,"y":1,"hidden":true}]；默认在点旁写 id，可用 "label" 改写；hidden 为 true 表示只用来定位，不画点不写字；题目原图里没有字母的点（比如线段上的等分点、刻度点），label 写空字符串 ""，不要自己编 P1、P2 这种名字
- segments：线段，如 [["A","B"],{"from":"B","to":"C","dash":true}]
- polygons：多边形（浅色填充），如 [["A","B","C"]]
- circles：圆，如 [{"center":"O","r":2}] 或 [{"center":"O","through":"A"}]
- curves：函数图像，用足够密的点（至少 15 个），如 [{"pts":[[-1,1],[0,0],[1,1],[2,4]],"label":"y=x²"}]
- angles：角标记，如 [{"at":"B","from":"A","to":"C","label":"60°"}]，直角用 {"at":"C","from":"B","to":"A","right":true}
- labels：额外文字，如 [{"x":2,"y":-0.6,"text":"4 cm"}]
- 箭头：线段加 "arrow":true 会在 to 那一端画箭头，可表示方向、行驶方向、移动等
- 数轴：axes 写 {"x":[-3,4],"ticks":1,"numberline":true}，点放在 y=0；空心点加 "open":true，表示范围的线段加 "hl":true
- 强调：任何线段、圆、曲线、角、点、多边形、文字都可以加 "hl":true，会画成红色，用来标出这一步新加的辅助线、要用的角或关键量
- 插图：人物、动物、车辆、风景、实物这类插图和情境图画不好，不要画，figure 只写 {"photo":true}
画图规则：只照印刷的原题图画，学生画上去的线段、连线、圈、勾叉、写的字和涂改都不要画（那是学生的作答，不是题目）；坐标必须满足题目条件（直角、相等、平行、中点、在圆上、函数解析式等），先算好再写；只画题目本身给出的图，不画解题用的辅助线；图里的文字只用普通字符（如 60°、3 cm、y=x²），不要用 LaTeX；JSON 里不要写注释。`;

const usePhoto = a => !!a.image && (!!(a.figure && (a.figure.photo || weakFig(a.figure) || cnFig(a.figure))) || (!a.figure && !a.figNone && FIG_HINT.test(a.question || '')));
/* 点的名字是中文（太阳、小汽车、学校…）说明是情境示意图，有照片就用照片 */
const cnFig = f => !!f && Array.isArray(f.points) && f.points.some(p => /[\u4e00-\u9fff]{2,}/.test(String(p && (p.label ?? p.id) || '')));
/* 只有点和文字、没有任何线条的“示意图”看不懂，当作插图处理，直接用照片 */
const weakFig = f => !!f && typeof f === 'object' && !f.photo && !['segments','polygons','circles','curves','axes','angles'].some(k => f[k] && (Array.isArray(f[k]) ? f[k].length : true));
function figSVG(f){
  if (!f || typeof f !== 'object' || f.photo || weakFig(f)) return '';
  try {
    const P = {};
    for (const p of (f.points || [])) if (p && isFinite(p.x) && isFinite(p.y)) P[p.id ?? p.label] = { ...p, x: +p.x, y: +p.y };
    const get = k => typeof k === 'string' ? P[k] : Array.isArray(k) && k.length === 2 ? { x: +k[0], y: +k[1] } : k && isFinite(k.x) ? { x: +k.x, y: +k.y } : null;
    const xs = [], ys = [], add = (x, y) => { if (isFinite(x) && isFinite(y)) { xs.push(+x); ys.push(+y); } };
    Object.values(P).forEach(p => add(p.x, p.y));
    (f.curves || []).forEach(c => (c.pts || []).forEach(q => add(q[0], q[1])));
    const circ = (f.circles || []).map(c => { const o = get(c.center); if (!o) return null; const t = get(c.through); const r = c.r ? +c.r : t ? Math.hypot(t.x - o.x, t.y - o.y) : 0; if (!(r > 0)) return null; add(o.x - r, o.y - r); add(o.x + r, o.y + r); return { o, r, hl: c.hl, dash: c.dash }; }).filter(Boolean);
    const ax = f.axes;
    const NL = ax && ax.numberline;
    if (ax) { if (ax.x) { add(+ax.x[0], 0); add(+ax.x[1], 0); } if (ax.y && !NL) { add(0, +ax.y[0]); add(0, +ax.y[1]); } if (NL) { add(+ax.x?.[0] || 0, -0.6); add(+ax.x?.[0] || 0, 0.6); } }
    const H = o => o && !Array.isArray(o) && o.hl ? ' fg-hl' : '';
    (f.labels || []).forEach(l => add(l.x, l.y));
    if (xs.length < 2) return '';
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const sx = (maxX - minX) || 1, sy = (maxY - minY) || 1;
    const k = Math.min(260 / sx, 200 / sy, 50), pad = 24;
    const w = Math.round(sx * k + pad * 2), h = Math.round(sy * k + pad * 2);
    const X = x => +(pad + (x - minX) * k).toFixed(1), Y = y => +(pad + (maxY - y) * k).toFixed(1);
    const T = (x, y, s, cls = '', anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" class="${cls}">${esc(s)}</text>`;
    let g = '';
    if (ax) {
      const step = +ax.ticks > 0 ? +ax.ticks : (Math.max(sx, sy) > 12 ? 2 : 1);
      if (ax.grid) {
        for (let v = Math.ceil(minX / step) * step; v <= maxX + 1e-9; v += step) g += `<line x1="${X(v)}" y1="${Y(minY)}" x2="${X(v)}" y2="${Y(maxY)}" class="fg-grid"/>`;
        for (let v = Math.ceil(minY / step) * step; v <= maxY + 1e-9; v += step) g += `<line x1="${X(minX)}" y1="${Y(v)}" x2="${X(maxX)}" y2="${Y(v)}" class="fg-grid"/>`;
      }
      const showNum = sx / step <= 16 && (NL || sy / step <= 16);
      if (NL) {
        g += `<line x1="${X(minX) - 8}" y1="${Y(0)}" x2="${X(maxX) + 12}" y2="${Y(0)}" class="fg-ax" marker-end="url(#fgArrow)"/>`;
        for (let v = Math.ceil(minX / step) * step; v <= maxX + 1e-9; v += step) { g += `<line x1="${X(v)}" y1="${Y(0) - 4}" x2="${X(v)}" y2="${Y(0)}" class="fg-ax"/>`; if (showNum) g += T(X(v), Y(0) + 12, String(+v.toFixed(2)), 'fg-n'); }
      } else if (minY <= 0 && maxY >= 0) {
        g += `<line x1="${X(minX) - 8}" y1="${Y(0)}" x2="${X(maxX) + 12}" y2="${Y(0)}" class="fg-ax" marker-end="url(#fgArrow)"/>` + T(X(maxX) + 16, Y(0) + 10, 'x', 'fg-it');
        for (let v = Math.ceil(minX / step) * step; v <= maxX + 1e-9; v += step) if (Math.abs(v) > 1e-9) { g += `<line x1="${X(v)}" y1="${Y(0) - 3}" x2="${X(v)}" y2="${Y(0) + 3}" class="fg-ax"/>`; if (showNum) g += T(X(v), Y(0) + 11, String(+v.toFixed(2)), 'fg-n'); }
      }
      if (!NL && minX <= 0 && maxX >= 0) {
        g += `<line x1="${X(0)}" y1="${Y(minY) + 8}" x2="${X(0)}" y2="${Y(maxY) - 12}" class="fg-ax" marker-end="url(#fgArrow)"/>` + T(X(0) + 10, Y(maxY) - 14, 'y', 'fg-it');
        for (let v = Math.ceil(minY / step) * step; v <= maxY + 1e-9; v += step) if (Math.abs(v) > 1e-9) { g += `<line x1="${X(0) - 3}" y1="${Y(v)}" x2="${X(0) + 3}" y2="${Y(v)}" class="fg-ax"/>`; if (showNum) g += T(X(0) - 6, Y(v), String(+v.toFixed(2)), 'fg-n', 'end'); }
        if (minY <= 0 && maxY >= 0) g += T(X(0) - 8, Y(0) + 10, 'O', 'fg-it');
      }
    }
    for (const pg of (f.polygons || [])) { const pts = (Array.isArray(pg) ? pg : pg.pts || []).map(get).filter(Boolean); if (pts.length > 2) g += `<polygon points="${pts.map(p => X(p.x) + ',' + Y(p.y)).join(' ')}" class="fg-poly${H(pg) ? ' fg-hlfill' : ''}"/>`; }
    for (const c of circ) g += `<circle cx="${X(c.o.x)}" cy="${Y(c.o.y)}" r="${(c.r * k).toFixed(1)}" class="fg-ln${c.hl ? ' fg-hl' : ''}${c.dash ? ' fg-dash' : ''}"/>`;
    for (const c of (f.curves || [])) {
      const pts = (c.pts || []).filter(q => isFinite(q[0]) && isFinite(q[1]));
      if (pts.length < 2) continue;
      g += `<polyline points="${pts.map(q => X(+q[0]) + ',' + Y(+q[1])).join(' ')}" class="fg-ln${c.dash ? ' fg-dash' : ''}${H(c)}"/>`;
      if (c.label) { const q = pts[pts.length - 1]; g += T(X(+q[0]) + 4, Y(+q[1]) - 10, c.label, 'fg-t', 'end'); }
    }
    for (const s of (f.segments || [])) {
      const a = get(Array.isArray(s) ? s[0] : s.from), b = get(Array.isArray(s) ? s[1] : s.to);
      if (a && b) g += `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" class="fg-ln${!Array.isArray(s) && s.dash ? ' fg-dash' : ''}${H(s)}"${!Array.isArray(s) && s.arrow ? ` marker-end="url(#${s.hl ? 'fgArrowHl' : 'fgArrow'})"` : ''}/>`;
    }
    for (const an of (f.angles || [])) {
      const V = get(an.at), A = get(an.from), C = get(an.to); if (!V || !A || !C) continue;
      const vx = X(V.x), vy = Y(V.y);
      const u = p => { const dx = X(p.x) - vx, dy = Y(p.y) - vy, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
      const [ax1, ay1] = u(A), [cx1, cy1] = u(C);
      if (an.right) { const r = 9; g += `<polyline points="${vx + ax1 * r},${vy + ay1 * r} ${vx + (ax1 + cx1) * r},${vy + (ay1 + cy1) * r} ${vx + cx1 * r},${vy + cy1 * r}" class="fg-thin${H(an)}"/>`; continue; }
      const r = 15, a1 = Math.atan2(ay1, ax1), a2 = Math.atan2(cy1, cx1);
      let d = a2 - a1; while (d <= -Math.PI) d += 2 * Math.PI; while (d > Math.PI) d -= 2 * Math.PI;
      g += `<path d="M${(vx + r * Math.cos(a1)).toFixed(1)},${(vy + r * Math.sin(a1)).toFixed(1)} A${r},${r} 0 0 ${d > 0 ? 1 : 0} ${(vx + r * Math.cos(a2)).toFixed(1)},${(vy + r * Math.sin(a2)).toFixed(1)}" class="fg-thin${H(an)}"/>`;
      if (an.label) { const m = a1 + d / 2; g += T(vx + 27 * Math.cos(m), vy + 27 * Math.sin(m), an.label, 'fg-t' + H(an)); }
    }
    const vis = Object.values(P).filter(p => !p.hidden);
    const cx = vis.reduce((s, p) => s + p.x, 0) / (vis.length || 1), cy = vis.reduce((s, p) => s + p.y, 0) / (vis.length || 1);
    const POS = { n:[0,-1], s:[0,1], e:[1,0], w:[-1,0], ne:[.7,-.7], nw:[-.7,-.7], se:[.7,.7], sw:[-.7,.7] };
    for (const p of vis) {
      g += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.open ? 3.2 : 2.3}" class="${p.open ? 'fg-open' : 'fg-pt'}${H(p)}"/>`;
      let [dx, dy] = POS[p.pos] || (() => { const ex = p.x - cx, ey = -(p.y - cy), l = Math.hypot(ex, ey); return l < 1e-6 ? [.7, -.7] : [ex / l, ey / l]; })();
      const lab = p.label ?? (/^(P|p|pt|Pt|点|M|N|T)\d+$/.test(String(p.id)) ? '' : p.id); if (lab) g += T(X(p.x) + dx * 12, Y(p.y) + dy * 12, String(lab), (/^[A-Za-z][A-Za-z0-9′'_]{0,2}$/.test(String(lab)) ? 'fg-it' : 'fg-t') + H(p));
    }
    for (const l of (f.labels || [])) if (isFinite(l.x) && isFinite(l.y) && l.text) g += T(X(+l.x), Y(+l.y), l.text, 'fg-t' + H(l));
    return `<svg class="fig" viewBox="-10 -10 ${w + 20} ${h + 20}" width="${w + 20}" role="img" aria-label="题目图形"><defs><marker id="fgArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="currentColor"/></marker><marker id="fgArrowHl" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#C8372D"/></marker></defs>${g}</svg>`;
  } catch { return ''; }
}

/* 按年级限制难度：巩固题、解法、专项卷都只用这个年级学过的知识 */
const GRADE_SCOPE = {
  '小学一年级':'100 以内的加减法、认识数、比大小、认识简单图形、认钟表（整时半时）、人民币初步；不用乘除法',
  '小学二年级':'100 以内加减法（含两位数进退位）、表内乘除法、有余数的除法、万以内数的认识和加减、长度单位（厘米、米）、角的初步认识、时分秒；不用分数、小数、方程',
  '小学三年级':'万以内加减、多位数乘一位数、两位数乘两位数、除数是一位数的除法、分数的初步认识、长方形正方形周长和面积、时间和年月日；不用方程、负数',
  '小学四年级':'大数认识、三位数乘两位数、除数是两位数的除法、运算定律和简便运算、小数的意义和加减、角的度量、平行与垂直、三角形四边形；一般不用方程',
  '小学五年级':'小数乘除、简易方程、多边形面积、分数的意义和性质、分数加减、因数倍数、长方体正方体体积表面积',
  '小学六年级':'分数乘除、比和比例、百分数、圆的周长面积、圆柱圆锥、负数初步、简单统计',
};
function gradeRule(g){
  g = g || $('#grade').value;
  if (curSubj !== '数学') return `难度要求：题目、讲解和巩固题都要符合${g}学生的${curSubj === '其他' ? '' : curSubj}学习水平和课本进度，不要超纲，用词要让${g}学生看得懂。`;
  const sc = GRADE_SCOPE[g];
  return `难度要求：题目、解法和讲解都必须符合${g}学生的知识范围和课本进度，只能用${g}已经学过的知识和方法，数字大小、题目长度和用词都要适合${g}学生理解。${sc ? `${g}的主要内容：${sc}。` : '不要用高于这个年级的知识（例如初中不用高中的导数、向量）。'}`;
}
const FORMAT = `只输出一个 JSON 对象，不要其他文字，不要代码块。结构：
{
 "title": "不超过12字的题目名",
 "grade": "年级",
 "topic": "所属章节，如 一元二次方程",
 "knowledgePoints": ["考查的知识点，2-4个"],
 "question": "完整誊写原题（含小问），按原题的排版换行（题干、每个小问、每行选项各占一行，用 \\n 换行），数学式用 $...$ 包裹的 LaTeX",
 "figure": "原题的配图：几何图形、坐标系、函数图像、数轴、统计图、表格这类能用线条准确画出来的，按下面【图形格式】重画成对象，还原成干净的原题，学生画的线和写的字不要画；人物、动物、车辆、风景、实物这类插图和情境图不要画，写 {\"photo\":true}，页面会直接用题目照片；没有图写 null",
 "studentAnswer": "识别出的学生错误作答或错误结果，看不到则为空字符串",
 "errorType": "从 概念不清/审题偏差/计算失误/方法不当/知识遗漏/步骤不严谨 中选最主要的一个",
 "errorAnalysis": "具体指出错在哪一步、为什么会错（2-4句）",
 "motherProblem": {"name":"母题名称（经典题型名）","statement":"母题的标准题干，用字母表示一般情形（小学一到四年级不要用字母，用一道典型的具体数字例题代替）","method":"该类题的通用解法或模型","keyIdea":"一句话解题突破口"},
 "solution": [{"step":"步骤标题（4-6字）","detail":"这一步的推理与计算","figure":"这一步的图解，没有就写 null"}],
 "answer": "最终答案",
 "pitfalls": ["这类题的易错点，2-3条"],
 "summary": "一句话归纳：遇到什么特征，就用什么方法"
}
要求：
- 用简体中文，面向学生，语气清楚直接。
- 解题过程简洁规范，步骤 2-5 步，每步一两句话。
- 图解：几何题、函数与图像题、行程/工程等适合画图的应用题、不等式（数轴），在关键的 1-3 步给 figure，画出这一步要用的图：沿用原图的坐标，把这一步新加的辅助线、用到的角或线段、求出的量用 "hl":true 标红；纯代数计算的步骤 figure 写 null。
- 所有数学式都写成 LaTeX 并用 $ 包裹；JSON 字符串里的反斜杠必须写成两个（例如 "\\\\frac{1}{2}"）。
- 如果图片里有多道题，只分析被批改为错误的那一道（或第一道）。
- 如果无法识别出数学题，只输出 {"error":"原因"}。

${FIG_SPEC}`;

async function analyze(){
  const qtext = $('#qtext').value.trim();
  if (!state.img && !qtext) { setStatus('先上传错题照片，或输入题目文字', true); return; }
  if (!getSettings().key) { setStatus(errText({ code:'nokey' }), true); openSettings(); return; }
  const grade = $('#grade').value, note = $('#note').value.trim();
  let prompt = `你正在帮学生整理数学错题本。\n学生年级：${grade}。\n${gradeRule(grade)}解题过程要用这个年级学生能看懂的方法。\n`;
  if (state.img) prompt += `附图是学生拍下的一道数学错题，可能包含学生的错误作答和老师批改痕迹。\n`;
  if (qtext) prompt += `题目文字：${qtext}\n`;
  if (note) prompt += `学生补充说明：${note}\n`;
  prompt += `\n请：识别题目 → 诊断错因 → 归纳出这道题背后的母题与通法 → 给出规范完整的解题过程 → 一句话总结。\n\n` + FORMAT;
  const imgUrl = state.img ? scale(state.img, 1280).toDataURL('image/jpeg', .82) : null;
  ctrl = new AbortController();
  state.loading = true; state.saved = false; state.savedId = null; renderResult(); setStatus('');
  $('#go').disabled = true; $('#stop').hidden = false;
  try {
    const raw = await callLLM(prompt, imgUrl, { signal: ctrl.signal, onText: (t, think) => {
      const p = document.getElementById('prog'); if (!p) return;
      p.textContent = t ? `已写出 ${t.length} 字…` : think ? `正在思考（${think} 字）…` : '正在识别题目…';
    }});
    const a = parseJSON(raw);
    if (!a || a.error) throw { code:'unreadable', message: a?.error || '没有识别到数学题' };
    if (!Array.isArray(a.solution)) a.solution = [];
    a.practice = null;
    if (!Array.isArray(a.knowledgePoints)) a.knowledgePoints = [];
    a.grade = grade;
    state.current = a;
    state.currentImg = state.img ? scale(state.img, 1100).toDataURL('image/jpeg', .75) : null;
    tabSel.cur = 'diag';
    fillPractice(a);
  } catch (err) {
    setStatus(errText(err), true);
  } finally {
    state.loading = false; ctrl = null; $('#go').disabled = false; $('#stop').hidden = true; renderResult();
    if (state.current && matchMedia('(max-width:820px)').matches) $('#result').scrollIntoView({ behavior:'smooth', block:'start' });
  }
}
/* stage 2: practice questions, generated while the student reads the analysis */
async function fillPractice(a){
  a.practiceErr = null;
  try {
    const p = await regenPractice(a);
    if (state.current !== a) return;
    a.practice = p;
    if (state.savedId) await store.update(state.savedId, { practice: p });
  } catch (err) {
    if (state.current !== a) return;
    a.practice = []; a.practiceErr = errText(err);
  }
  renderResult();
}
$('#go').addEventListener('click', analyze);
$('#stop').addEventListener('click', () => ctrl && ctrl.abort());

async function regenPractice(item){
  const prompt = `根据下面这道错题和它的母题，重新出 2 道新的同类巩固题（与已有的题不同），第1道难度与原题相当，第2道略提高（但仍不能超出本年级的知识范围）。每道题自己验算，保证答案正确。
年级：${item.grade || $('#grade').value}
${gradeRule(item.grade || $('#grade').value)}
原题：${item.question}
母题：${item.motherProblem?.name}——${item.motherProblem?.statement}
通法：${item.motherProblem?.method}
${(item.practice||[]).length ? '已有巩固题（不要重复）：' + item.practice.map(p => p.question).join(' | ') : ''}
易错原因：${item.errorType}——${item.errorAnalysis}
只输出 JSON 数组，不要其他文字：[{"question":"","answer":"","solution":"","figure":null},{"question":"","answer":"","solution":"","figure":null}]。数学式用 $ 包裹的 LaTeX，JSON 中反斜杠写成两个。
需要看图才能做的题（几何、坐标系、函数图像、数轴、统计图）必须给 figure；巩固题不要出必须看插图（人物、车辆、风景等）才能做的题，改成用文字说清楚条件，图要和题目条件完全一致；不需要图的题 figure 写 null。
${FIG_SPEC}`;
  const arr = parseJSON(await callLLM(prompt, null));
  if (!Array.isArray(arr) || arr.length < 1) throw new Error('没有生成新题');
  return arr.slice(0,2);
}

/* 巩固题做错了：保留原题，再针对做错的题加 1 道新题 */
async function addPractice(item, wrongQs){
  const prompt = `学生做下面这道错题的巩固题时又做错了。请再出 1 道新的同类巩固题，考查同一个知识点，难度和做错的那道相当，换个数字或情境，帮学生再练一次。自己验算，保证答案正确。
年级：${item.grade || $('#grade').value}
${gradeRule(item.grade || $('#grade').value)}
原题：${item.question}
母题：${item.motherProblem?.name}——${item.motherProblem?.method}
又做错的巩固题：${wrongQs.map(p => p.question + '（答案：' + p.answer + '）').join(' | ')}
已有巩固题（不要重复）：${(item.practice || []).map(p => p.question).join(' | ')}
只输出 JSON 数组，不要其他文字：[{"question":"","answer":"","solution":"","figure":null}]。数学式用 $ 包裹的 LaTeX，JSON 中反斜杠写成两个。
需要看图才能做的题（几何、坐标系、函数图像、数轴、统计图）必须给 figure；不要出必须看插图才能做的题；不需要图的题 figure 写 null。
${FIG_SPEC}`;
  const arr = parseJSON(await callLLM(prompt, null));
  if (!Array.isArray(arr) || !arr[0] || !arr[0].question) throw new Error('没有生成新题');
  return { ...arr[0], level: '再练', addedAt: Date.now() };
}

/* ---------- 复习提醒：掌握后 1 周、1 个月各复习一次 ---------- */
const REVIEW_DAYS = [7, 30];
const masteredPatch = () => ({ mastered: true, masteredAt: Date.now(), reviewStage: 0 });
const reviewDue = it => { if (!it.mastered) return 0; const st = it.reviewStage || 0; if (st >= REVIEW_DAYS.length) return 0; const base = it.masteredAt || it.updatedAt || it.createdAt || 0; return base + REVIEW_DAYS[st] * 864e5; };
const isDue = it => { const d = reviewDue(it); return !!d && Date.now() >= d; };
const statusChip = it => !it.mastered ? '<span class="chip todo">未掌握</span>' : isDue(it) ? '<span class="chip due">该复习</span>'
  : (it.reviewStage || 0) >= REVIEW_DAYS.length ? '<span class="chip ok">已掌握 · 复习完</span>' : '<span class="chip ok">已掌握</span>';
const reviewNote = it => { if (!it.mastered) return ''; const st = it.reviewStage || 0; if (st >= REVIEW_DAYS.length) return '两次复习都做对了，不再提醒'; const d = reviewDue(it);
  return isDue(it) ? `该做第 ${st + 1} 次复习了（${st ? '1 个月' : '1 周'}）` : `${fmtDate(d)} 提醒第 ${st + 1} 次复习`; };

/* ---------- book ---------- */
function renderBook(){
  renderSubj();
  $('#count').textContent = state.items.length;
  const items = state.items;
  const todo = items.filter(i => !i.mastered).length;
  const typeCount = {}; items.forEach(i => { if (i.errorType) typeCount[i.errorType] = (typeCount[i.errorType]||0) + 1; });
  const top = Object.entries(typeCount).sort((a,b) => b[1]-a[1])[0];
  const topics = [...new Set(items.map(i => i.topic).filter(Boolean))];
  $('#stats').innerHTML = `
    <div class="stat"><div class="k">错题总数</div><div class="v">${items.length}</div></div>
    <div class="stat"><div class="k">待巩固</div><div class="v">${todo}<small> 道</small></div></div>
    <div class="stat"><div class="k">已掌握</div><div class="v">${items.length - todo}<small> 道</small></div></div>
    <div class="stat"><div class="k">最常见错因</div><div class="v" style="font-family:var(--f-display);font-size:18px;padding-top:4px">${top ? esc(top[0]) + `<small> ×${top[1]}</small>` : '—'}</div></div>`;
  const f = state.filter;
  const chips = (key, vals) => ['全部', ...vals].map(v => `<button class="fchip" data-f="${key}" data-v="${esc(v)}" aria-pressed="${f[key] === v}">${esc(v)}</button>`).join('');
  $('#filters').innerHTML = items.length ? `
    <div class="filters"><span class="k">状态</span>${chips('status', ['未掌握','该复习','已掌握'])}</div>
    <div class="filters"><span class="k">错因</span>${chips('type', [...ERR_TYPES.filter(t => typeCount[t]), ...Object.keys(typeCount).filter(t => t && t !== 'undefined' && !ERR_TYPES.includes(t))])}</div>
    ${topics.length > 1 ? `<div class="filters"><span class="k">章节</span>${chips('topic', topics)}</div>` : ''}` : '';
  const shown = items.filter(i => (f.status === '全部' || (f.status === '该复习' ? isDue(i) : (f.status === '已掌握') === !!i.mastered))
    && (f.type === '全部' || i.errorType === f.type) && (f.topic === '全部' || i.topic === f.topic));
  const list = $('#list');
  if (!items.length) {
    list.innerHTML = `<div class="empty"><b>错题集还是空的</b>在“拍照改错”拍一道题或整页试卷，勾选做错的题加入错题集，就会出现在这里。<div class="mt"><button class="btn primary" data-act="toanalyze">去拍第一道</button></div></div>`;
    return;
  }
  if (!shown.length) { list.innerHTML = `<div class="empty"><b>没有符合筛选的错题</b>换个筛选条件试试。</div>`; return; }
  const dayKey = t => fmtDate(t || 0), WEEK = '日一二三四五六';
  const relDay = t => { const d0 = new Date(); d0.setHours(0,0,0,0); const d = new Date(t); d.setHours(0,0,0,0); const n = Math.round((d0 - d) / 864e5);
    return n === 0 ? '今天' : n === 1 ? '昨天' : n === 2 ? '前天' : n < 7 ? n + ' 天前' : ''; };
  const dayLabel = t => { const d = new Date(t), r = relDay(t); return `${d.getMonth() + 1}月${d.getDate()}日 星期${WEEK[d.getDay()]}${r ? ' · ' + r : ''}`; };
  const lastUpd = Math.max(...items.map(i => Math.max(i.updatedAt || 0, i.createdAt || 0)));
  const weekNew = items.filter(i => Date.now() - (i.createdAt || 0) < 7 * 864e5).length;
  const cnt = {}; shown.forEach(i => { const k = dayKey(i.createdAt); cnt[k] = (cnt[k] || 0) + 1; });
  let prevDay = '';
  list.innerHTML = `<div class="upd">最近更新：<b>${fmtDate(lastUpd)}</b>${relDay(lastUpd) ? `（${relDay(lastUpd)}）` : ''}${weekNew ? `　·　最近 7 天新加 <b>${weekNew}</b> 道` : ''}</div>` + shown.map(i => {
    const dk = dayKey(i.createdAt), hdr = dk !== prevDay ? `<div class="dayh">${dayLabel(i.createdAt)}<span>${cnt[dk]} 道</span></div>` : ''; prevDay = dk;
    const open = state.open.has(i.id);
    const foot = `
      ${i.mastered ? `<span class="hint" style="margin-right:6px">${reviewNote(i)}</span>` : ''}
      ${(i.checks || []).length ? `<span class="hint" style="margin-right:6px">最近练习 ${fmtDate(i.checks.at(-1).at)}：对 ${i.checks.at(-1).right}/${i.checks.at(-1).total}</span>` : ''}
      <button class="btn sm ${i.mastered ? '' : 'blue'}" data-act="toggle" data-id="${i.id}">${i.mastered ? '改回未掌握' : '标记已掌握'}</button>
      <select class="msubj" data-id="${i.id}" title="录错科目了？移到其他科目" aria-label="移到其他科目"><option value="">移到…</option>${SUBJECTS.filter(x => x !== curSubj).map(x => `<option value="${x}">${x}</option>`).join('')}</select>
      <button class="btn sm" data-act="regen" data-id="${i.id}" ${state.busy.has(i.id) ? 'disabled' : ''}>${state.busy.has(i.id) ? '出题中…' : '换 2 道巩固题'}</button>
      ${state.confirmDel === i.id
        ? `<span class="confirm">确定删除这道错题？<button class="btn sm primary" data-act="del" data-id="${i.id}">删除</button><button class="btn sm" data-act="nodel">保留</button></span>`
        : `<button class="btn sm ghost" data-act="askdel" data-id="${i.id}">删除</button>`}`;
    return hdr + `<div class="item ${i.mastered ? 'mastered' : ''}">
      <button class="ihead" data-act="open" data-id="${i.id}" aria-expanded="${open}">
        ${i.image ? `<img src="${i.image}" alt="">` : `<span class="ph">题</span>`}
        <span style="min-width:0"><span class="tt" style="display:block">${esc(i.title)}</span>
          <span class="meta">${findDup(i.question, i.id) ? '<span class="chip dup">可能重复</span>' : ''}<span class="date">加入 ${fmtDate(i.createdAt)}${i.updatedAt && dayKey(i.updatedAt) !== dayKey(i.createdAt) ? ` · 更新 ${fmtDate(i.updatedAt)}` : ''}</span><span>${esc(i.topic || '')}</span><span class="chip err">${esc(i.errorType || '')}</span></span></span>
        ${statusChip(i)}
      </button>
      ${open ? sheetHTML(i, { key: i.id, image: i.image, item: i, foot }) : ''}
    </div>`;
  }).join('');
  typeset(list);
}
$('#filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; state.filter[b.dataset.f] = b.dataset.v; renderBook(); });
$('#list').addEventListener('change', async e => {
  const sel = e.target.closest('select.msubj'); if (!sel || !sel.value) return;
  const id = sel.dataset.id, to = sel.value, it = state.items.find(i => i.id === id);
  state.open.delete(id); await store.update(id, { subject: to });
  alertBar(`「${it ? it.title : '这道题'}」已移到${to}。巩固题是按原来的科目出的，可以到${to}里点「换 2 道巩固题」重新出。`);
});
$('#list').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, it = state.items.find(i => i.id === id), act = b.dataset.act;
  if (act === 'toanalyze') return setView('exam');
  if (act === 'open') { state.open.has(id) ? state.open.delete(id) : state.open.add(id); return renderBook(); }
  if (act === 'askdel') { state.confirmDel = id; return renderBook(); }
  if (act === 'nodel') { state.confirmDel = null; return renderBook(); }
  try {
    if (act === 'del') { state.confirmDel = null; state.open.delete(id); await store.remove(id); }
    if (act === 'toggle') await store.update(id, it.mastered ? { mastered: false, reviewStage: 0 } : masteredPatch());
    if (act === 'regen') {
      state.busy.add(id); renderBook();
      try { const p = await regenPractice(it); state.busy.delete(id); await store.update(id, { practice: p }); }
      finally { state.busy.delete(id); renderBook(); }
    }
  } catch (err) {
    const s = document.createElement('div'); s.className = 'status err'; s.style.padding = '0 14px 10px'; s.textContent = errText(err);
    document.querySelector(`[data-act="open"][data-id="${id}"]`)?.closest('.item')?.append(s);
  }
});

/* ---------- print ---------- */
function printItems(){ return state.items.filter(i => state.printSel.has(i.id)).slice().sort((a,b) => a.createdAt - b.createdAt); }
let paperTab = 'q', printSrc = 'items';
function drillGroups(d){ const groups = []; d.questions.forEach(q => { let g = groups.find(x => x.kp === q.kp); if (!g) groups.push(g = { kp: q.kp, qs: [] }); g.qs.push(q); }); return groups; }
const CN = '一二三四五六七八九十';
function drillQ(d, o){
  let h = `<h1>${esc(d.title || '专项巩固卷')}</h1><div class="pinfo">${fmtDate(d.createdAt)}　·　共 ${d.questions.length} 题　·　姓名 ________　用时 ______　得分 ______</div>`;
  let n = 0;
  drillGroups(d).forEach((g, gi) => {
    h += `<h3 class="part">${CN[gi] || gi+1}、${esc(g.kp)}</h3>`;
    g.qs.forEach(q => { n++; h += `<div class="pi q"><div class="qn">${n}.</div><div class="qb"><p>${tx(q.question)}${q.level ? `<span class="from">（${esc(q.level)}）</span>` : ''}</p>${figSVG(q.figure)}${o.space ? '<div class="lines"></div>' : ''}<details class="ansdet noprint"><summary>看答案</summary><p class="ansline">答案：<strong>${tx(q.answer)}</strong></p>${o.detail && q.solution ? `<p class="sol">${tx(q.solution)}</p>` : ''}</details></div></div>`; });
  });
  return h;
}
function drillA(d, o){
  let h = `<h1>参考答案</h1><div class="pinfo">${esc(d.title || '专项巩固卷')}　·　${fmtDate(d.createdAt)}　·　校对用</div>`;
  let n = 0;
  drillGroups(d).forEach((g, gi) => {
    h += `<h3 class="part">${CN[gi] || gi+1}、${esc(g.kp)}</h3>`;
    g.qs.forEach(q => { n++; h += `<div class="pi a"><div class="qn">${n}.</div><div class="qb"><p class="ansline">答案：<strong>${tx(q.answer)}</strong></p>${o.detail && q.solution ? `<details class="ansdet"><summary>看解析</summary><p class="sol">${tx(q.solution)}</p></details>` : ''}</div></div>`; });
  });
  return h;
}
/* 哪些部分还要练：做对了的原题、巩固题不再打印（复习时全部重新打印） */
if (!state.sheetStart) state.sheetStart = Date.now();
const okR = it => it.rOk ?? (it.mastered ? true : undefined);
const okP = (it, p) => p.lastOk ?? (it.mastered ? true : undefined);
const showR = it => isDue(it) || okR(it) !== true || (it.rOkAt || 0) > state.sheetStart || (it.rvAt || 0) > state.sheetStart;
const revFull = () => { const e = document.getElementById('optRevAll'); return !!(e && e.checked); };
/* 复习时：原题一定做；巩固题只做以前做错过的（可在打印选项里改成全部重做） */
const revP = (it, p) => revFull() || !!p.everWrong || p.lastOk === false;
const showP = (it, p) => (isDue(it) ? revP(it, p) : okP(it, p) !== true) || (p.okAt || 0) > state.sheetStart || (it.rvAt || 0) > state.sheetStart;
const leftN = it => (okR(it) !== true ? 1 : 0) + (it.practice || []).filter(p => okP(it, p) !== true).length;
function sheetParts(items){
  const orig = [], prac = [];
  items.forEach(a => { if (showR(a)) orig.push(a); });
  items.forEach(a => (a.practice || []).forEach((p, j) => { if (showP(a, p)) prac.push({ a, p, j, from: orig.indexOf(a) + 1 }); }));
  return { orig, prac };
}
function headHTML(title, parts, isAns){
  return `<h1>${title}</h1><div class="pinfo">${fmtDate(Date.now())}　·　错题 ${parts.orig.length} 道 + 巩固 ${parts.prac.length} 道${isAns ? '　·　校对用' : '　·　姓名 ________　用时 ______　得分 ______'}</div>`;
}
function tagsHTML(a){ return a.topic ? `<span class="tag">${esc(a.topic)}</span>` : ''; }
/* 题目下面的答案：网页上默认收起，打印和 PDF 里没有 */
function ansR(a, o){
  const m = a.motherProblem || {};
  return `<div class="ansrow noprint">${mkHTML(a, 'r')}<details class="ansdet"><summary>看答案</summary>
    <p class="ansline">答案：<strong>${tx(a.answer)}</strong>　${tagsHTML(a)}${a.errorType ? `<span class="tag e">${esc(a.errorType)}</span>` : ''}</p>
    ${o.detail ? `<div class="blk"><b>当时错因</b><div><p>${a.studentAnswer ? `原作答 <span class="wr">${tx(a.studentAnswer)}</span>；` : ''}${tx(a.errorAnalysis)}</p></div></div>
    <div class="blk"><b>母题</b><div><p><strong>${esc(m.name)}</strong>：${tx(m.method)}</p></div></div>
    <div class="blk"><b>解题过程</b><div><ol>${(a.solution||[]).map(s => `<li><strong>${tx(s.step)}</strong>　${tx(s.detail)}${figSVG(s.figure)}</li>`).join('')}</ol></div></div>
    <div class="blk"><b>归纳</b><div><p>${tx(a.summary)}</p></div></div>` : ''}</details></div>`;
}
const ansP = (x, o) => `<div class="ansrow noprint">${mkHTML(x.a, 'p' + x.j)}<details class="ansdet"><summary>看答案</summary><p class="ansline">答案：<strong>${tx(x.p.answer)}</strong></p>${o.detail && x.p.solution ? `<p class="sol">${tx(x.p.solution)}</p>` : ''}</details></div>`;
const MKBAR = `<div class="mkbar noprint"><button type="button" class="btn sm" data-detall style="float:right;margin-left:8px">全部展开答案</button>答案藏在每题下面，打印出来没有答案。孩子做完后点「看答案」对一下，再点「对」「错」，点了就自动保存。做对的题下次不再打印。
    <br>批完后点 <button type="button" class="btn sm blue" data-mksave>批改完成</button>，做错的巩固题会再加一道新题。<span class="mkmsg"></span></div>`;
/* 练习卷：只有题目，原题与巩固题分开，不含任何答案 */
function buildQuestions(items, o){
  if (!items.length) return `<h1>${curSubj}错题练习</h1><div class="pinfo">还没有选中错题。先在“错题集”里保存错题，再回到这里勾选。</div>`;
  const P = sheetParts(items);
  let h = headHTML(curSubj + '错题练习', P, false) + MKBAR;
  if (P.orig.length) {
    h += `<h3 class="part">一、错题重做</h3>`;
    P.orig.forEach((a, n) => {
      h += `<div class="pi q"><div class="qn">${n+1}.</div><div class="qb"><p>${tx(qText(a))}</p>${usePhoto(a) ? '' : figSVG(a.figure)}
        ${a.image && (o.photo || usePhoto(a)) ? `<img src="${o.clean && a.imageClean ? a.imageClean : a.image}" alt="">` : ''}${o.space ? '<div class="box"></div>' : ''}${ansR(a, o)}</div></div>`;
    });
  }
  if (P.prac.length) {
    h += `<h3 class="part">${P.orig.length ? '二' : '一'}、巩固练习</h3>`;
    P.prac.forEach((x, k) => {
      h += `<div class="pi q"><div class="qn">${k+1}.</div><div class="qb"><p>${tx(x.p.question)}${x.from ? `<span class="from">（错题 ${x.from} 同类）</span>` : `<span class="from">（${esc(x.a.title || '')} 同类）</span>`}</p>${figSVG(x.p.figure)}${o.space ? '<div class="lines"></div>' : ''}${ansP(x, o)}</div></div>`;
    });
  }
  return h;
}
/* 答案卷：做完后对照校对 */
function buildAnswers(items, o){
  if (!items.length) return `<h1>参考答案</h1><div class="pinfo">还没有选中错题。</div>`;
  const P = sheetParts(items);
  let h = headHTML('参考答案', P, true);
  h += `<div class="mkbar">${o.detail ? '<button type="button" class="btn sm" data-detall style="float:right;margin-left:8px">全部展开解析</button>' : ''}照着答案在每题后面点「对」或「错」，点了就自动保存。做对的题下次不再打印；错题和它的巩固题都做对了，就变成「已掌握」。
    <br>批完后点 <button type="button" class="btn sm blue" data-mksave>批改完成</button>，做错的巩固题会再加一道新题。<span class="mkmsg"></span></div>`;
  if (P.orig.length) {
    h += `<h3 class="part">一、错题重做</h3>`;
    P.orig.forEach((a, n) => {
      const m = a.motherProblem || {};
      h += `<div class="pi a"><div class="qn">${n+1}.</div><div class="qb">
        <p class="ansline">答案：<strong>${tx(a.answer)}</strong>　${tagsHTML(a)}${a.errorType ? `<span class="tag e">${esc(a.errorType)}</span>` : ''}${mkHTML(a, 'r')}</p>`;
      if (o.detail) {
        h += `<details class="ansdet"><summary>看解析</summary><div class="blk"><b>当时错因</b><div><p>${a.studentAnswer ? `原作答 <span class="wr">${tx(a.studentAnswer)}</span>；` : ''}${tx(a.errorAnalysis)}</p></div></div>
        <div class="blk"><b>母题</b><div><p><strong>${esc(m.name)}</strong>：${tx(m.method)}</p></div></div>
        <div class="blk"><b>解题过程</b><div><ol>${(a.solution||[]).map(s => `<li><strong>${tx(s.step)}</strong>　${tx(s.detail)}${figSVG(s.figure)}</li>`).join('')}</ol></div></div>
        <div class="blk"><b>归纳</b><div><p>${tx(a.summary)}</p></div></div></details>`;
      }
      h += `</div></div>`;
    });
  }
  if (P.prac.length) {
    h += `<h3 class="part">${P.orig.length ? '二' : '一'}、巩固练习</h3>`;
    P.prac.forEach((x, k) => {
      h += `<div class="pi a"><div class="qn">${k+1}.</div><div class="qb"><p class="ansline">答案：<strong>${tx(x.p.answer)}</strong>${mkHTML(x.a, 'p' + x.j)}</p>${o.detail && x.p.solution ? `<details class="ansdet"><summary>看解析</summary><p class="sol">${tx(x.p.solution)}</p></details>` : ''}</div></div>`;
    });
  }
  return h;
}
/* 有图时去掉【含图】那一句说明，小问保留 */
const qText = a => (a.figure || a.image) ? qlay(String(a.question || '').replace(/\\n(?![a-z])/g, '\n')).split('\n').filter(l => !/^\s*【含图】/.test(l)).reduce((acc, l) => { const opt = /^\s*[A-H][.．、]?\s*$/.test(l); if (opt && acc.lastOpt) acc.out[acc.out.length - 1] += '　' + l.trim(); else acc.out.push(opt ? l.trim() : l); acc.lastOpt = opt; return acc; }, { out: [], lastOpt: false }).out.join('\n').replace(/【含图】[^\n(（]*/g, '').trim() : (a.question || '');
/* ---------- 扫描效果：背景变白、去阴影、去掉红笔蓝笔 ---------- */
function loadURL(u){ return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
async function cleanScan(url){
  try {
    const img = await loadURL(url);
    const m = Math.min(1, 1400 / Math.max(img.width, img.height));
    const w = Math.round(img.width * m), h = Math.round(img.height * m);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const id = g.getImageData(0, 0, w, h), d = id.data, n = w * h;
    const L = new Float32Array(n); let colored = 0;
    for (let i = 0, k = 0; k < n; i += 4, k++) {
      const r = d[i], gg = d[i+1], b = d[i+2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      L[k] = .299 * r + .587 * gg + .114 * b;
      if (mx - mn > 70 && mx > 90) colored++;
    }
    // 背景亮度：分块取最亮值，再平滑
    const B = 16, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let v = 0; for (let y = by * B; y < Math.min(h, by * B + B); y++) for (let x = bx * B; x < Math.min(w, bx * B + B); x++) { const l = L[y * w + x]; if (l > v) v = l; }
      bg[by * bw + bx] = v;
    }
    const bg2 = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let s2 = 0, c2 = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = by + dy, xx = bx + dx; if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) { s2 += bg[yy * bw + xx]; c2++; } }
      bg2[by * bw + bx] = Math.max(60, s2 / c2);
    }
    const dropInk = colored / n < 0.12; // 黑白印刷的卷子才去彩色笔迹，彩色印刷的不动
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
      const i = k * 4, fx = Math.min(bw - 1, x / B), fy = Math.min(bh - 1, y / B);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      const bgv = (bg2[y0 * bw + x0] * (1 - ax) + bg2[y0 * bw + x1] * ax) * (1 - ay) + (bg2[y1 * bw + x0] * (1 - ax) + bg2[y1 * bw + x1] * ax) * ay;
      let v = L[k] / bgv * 255;
      const r = d[i], gg = d[i+1], b = d[i+2], sat = Math.max(r, gg, b) - Math.min(r, gg, b);
      if (dropInk && sat > 45) v = 255;
      v = v >= 215 ? 255 : v <= 70 ? 0 : (v - 70) / 145 * 255;
      d[i] = d[i+1] = d[i+2] = v;
    }
    g.putImageData(id, 0, 0);
    return c.toDataURL('image/jpeg', .85);
  } catch { return null; }
}
/* 给还没处理过的照片补做扫描效果（只存在本机） */
async function ensureClean(items){
  let did = false;
  for (const it of items) if (it.image && !it.imageClean) { const u = await cleanScan(it.image); if (u) { it.imageClean = u; did = true; if (idbOK) idb.put(it).catch(() => {}); } }
  return did;
}

const FIG_HINT = /含图|如图|下图|图中|看图|图上/;
const needFig = a => !a.figure && !a.figNone && FIG_HINT.test(a.question || '');
const REDRAW = `下面是一道数学题${'${img}'}。请把这道题的配图重新画出来。
只照印刷的原题图画，学生画上去的线段、连线、圈、勾叉、写的字和涂改都不要画。人物、动物、车辆、风景、实物这类插图不要画，输出 {"figure":{"photo":true}}。
只输出一个 JSON 对象，不要其他文字：{"figure": 图形对象}。如果这道题其实没有配图、也不需要图，输出 {"figure": null}。`;
async function redrawFig(it){
  const p = REDRAW.replace('${img}', it.image ? '（附图是题目照片）' : '') + '\n\n题目：' + (it.question || '') + '\n\n' + FIG_SPEC;
  const raw = await callLLM(p, it.image || null, { think: 'disabled' });
  const j = parseJSON(raw); const f = j && j.figure && typeof j.figure === 'object' ? j.figure : null;
  await store.update(it.id, f ? { figure: f, figTried: true } : { figNone: true, figTried: true });
  return !!f;
}
let figBusy = false;
function renderFigBox(items){
  const box = $('#pfigBox'); if (!box) return;
  const need = items.filter(needFig);
  if (printSrc !== 'items' || (!need.length && !figBusy)) { box.hidden = true; return; }
  box.hidden = false;
  if (!figBusy) box.innerHTML = `<button class="btn sm" id="pfigGo">补画配图（${need.length} 道）</button> <span class="hint">现在先用照片</span>`;
}
document.addEventListener('click', async e => {
  if (e.target.id !== 'pfigGo' || figBusy) return;
  const need = printItems().filter(needFig); if (!need.length) return;
  figBusy = true; const box = $('#pfigBox'); let ok = 0, n = 0, err = '';
  for (const it of need) {
    n++; box.innerHTML = `<p class="hint" style="margin:0">正在画第 ${n}/${need.length} 道题的图…</p>`;
    try { if (await redrawFig(it)) ok++; } catch (x) { err = errText(x); if (x && (x.code === 'nokey' || x.code === 'http')) break; }
  }
  figBusy = false; renderPrint();
  const b2 = $('#pfigBox'); b2.hidden = false; const rest = (printItems().some(needFig) ? b2.innerHTML : '');
  b2.innerHTML = rest; b2.insertAdjacentHTML('afterbegin', `<p class="status ${err ? 'err' : 'ok'}" style="margin:0 0 6px">${err ? '有的没画成：' + esc(err) : `画好了 ${ok} 道`}${need.length - ok > 0 && !err ? `，另外 ${need.length - ok} 道模型认为不需要图` : ''}。</p>`);
  if (!printItems().some(needFig)) setTimeout(() => { if (!figBusy) $('#pfigBox').hidden = true; }, 4000);
});
/* ---------- 答案卷上批改：点了就保存；全对自动标为已掌握 ---------- */
const getMark = (it, part) => {
  if (isDue(it)) return (it.rv || {})[part];
  if (part === 'r') return (it.rOkAt || 0) > state.sheetStart || it.rOk === false ? it.rOk : undefined;
  const p = (it.practice || [])[+part.slice(1)]; if (!p) return undefined;
  return (p.okAt || 0) > state.sheetStart || p.lastOk === false ? p.lastOk : undefined;
};
const mkHTML = (it, part) => { const v = getMark(it, part); return `<span class="mk" data-mk="${it.id}:${part}"><button type="button" data-v="1" class="${v === true ? 'on' : ''}">✓ 对</button><button type="button" data-v="0" class="x ${v === false ? 'on' : ''}">✗ 错</button></span>`; };
function evalMastery(it, wasDue){
  const prs = it.practice || [];
  if (wasDue) {
    const keys = ['r', ...prs.map((p, j) => revP(it, p) ? 'p' + j : null).filter(Boolean)], rv = it.rv || {};
    if (keys.some(k => rv[k] === false)) return { mastered: false, reviewStage: 0, rv: {}, rOk: rv.r === false ? false : it.rOk, practice: prs.map((p, j) => rv['p' + j] === false ? { ...p, lastOk: false, everWrong: true } : p) };
    if (keys.every(k => rv[k] === true)) return { masteredAt: Date.now(), reviewStage: (it.reviewStage || 0) + 1, rv: {} };
    return {};
  }
  const all = okR(it) === true && prs.every(p => okP(it, p) === true);
  if (all && !it.mastered) return masteredPatch();
  if (!all && it.mastered) return { mastered: false, reviewStage: 0 };
  return {};
}
const sessWrong = new Set();
async function saveMark(id, part, v){
  const it = state.all.find(i => i.id === id); if (!it) return;
  const wasDue = isDue(it), now = Date.now(), cur = getMark(it, part), nv = cur === v ? null : v;
  let patch;
  if (wasDue) { const rv = { ...(it.rv || {}) }; if (nv === null) delete rv[part]; else rv[part] = nv; patch = { rv, rvAt: now }; }
  else if (part === 'r') patch = { rOk: nv === null ? undefined : nv, rOkAt: now };
  else { const j = +part.slice(1); patch = { practice: (it.practice || []).map((p, k) => k === j ? { ...p, lastOk: nv === null ? undefined : nv, okAt: now, everWrong: p.everWrong || nv === false } : p) }; }
  Object.assign(patch, evalMastery({ ...it, ...patch }, wasDue));
  if (part !== 'r' && nv === false) sessWrong.add(id);
  Object.assign(it, patch, { updatedAt: now });
  if (idbOK) await idb.put(it).catch(() => {});
  scheduleGhBackup();
  document.querySelectorAll(`#preview .mk[data-mk="${id}:${part}"] button`).forEach(x => x.classList.toggle('on', nv !== null && (x.dataset.v === '1') === nv));
  renderPlist();
  const m = $('#preview .mkmsg'); if (m) m.textContent = it.mastered && patch.mastered ? ` 「${it.title}」全对了，已标为已掌握。` : patch.reviewStage ? ` 「${it.title}」复习全对。` : '';
}
$('#preview').addEventListener('click', async e => {
  const b = e.target.closest('.mk button');
  if (b) { const [id, part] = b.parentElement.dataset.mk.split(':'); return saveMark(id, part, b.dataset.v === '1'); }
  const ta = e.target.closest('[data-detall]');
  if (ta) { const ds = [...document.querySelectorAll('#preview details.ansdet')], open = !ds.every(d => d.open); ds.forEach(d => d.open = open); ta.textContent = open ? '全部收起答案' : '全部展开答案'; return; }
  if (!e.target.closest('[data-mksave]')) return;
  const say = t => { const m = $('#preview .mkmsg'); if (m) m.textContent = t; };
  const items = printItems(), done = items.filter(i => i.mastered).length, renew = [...sessWrong].filter(id => items.some(i => i.id === id));
  for (const it of items) if ((it.rOkAt || 0) > state.sheetStart || (it.practice || []).some(p => (p.okAt || 0) > state.sheetStart)) it.checks = [...(it.checks || []), { at: Date.now(), right: (okR(it) === true ? 1 : 0) + (it.practice || []).filter(p => okP(it, p) === true).length, total: 1 + (it.practice || []).length }].slice(-20);
  let msg = ` 已保存。${done ? `${done} 道已掌握。` : ''}`;
  if (!renew.length) { say(msg + '做对的题下次打印就不会再出现。'); state.sheetStart = Date.now(); afterChange(); return; }
  let n = 0, fail = 0;
  for (const id of renew) {
    n++; say(msg + ` 正在给做错的巩固题加新题（${n}/${renew.length}）…`);
    const it = state.items.find(i => i.id === id); if (!it) continue;
    try {
      const wrongQs = (it.practice || []).filter(p => p.lastOk === false);
      const np = await addPractice(it, wrongQs.length ? wrongQs : it.practice || []);
      let pr = [...(it.practice || []), np];
      while (pr.length > 6) { const k = pr.findIndex(p => p.lastOk === true); if (k < 0) break; pr.splice(k, 1); }
      await store.update(id, { practice: pr });
    } catch { fail++; }
  }
  sessWrong.clear(); state.sheetStart = Date.now(); await renderPrint();
  say(msg + (fail ? ` 有 ${fail} 道加题失败，可以到错题集里点「换 2 道巩固题」。` : ` 做错的巩固题保留，并各加了 1 道新题。做对的题下次不再打印。`));
});
function renderPlist(){
  const doneR = i => i.mastered && (i.reviewStage || 0) >= REVIEW_DAYS.length;
  const pool = state.items.filter(i => !doneR(i)), act = pool.filter(i => !i.mastered || isDue(i)), wait = pool.filter(i => i.mastered && !isDue(i)), nDone = state.items.length - pool.length;
  for (const id of [...state.printSel]) if (!pool.some(i => i.id === id)) state.printSel.delete(id);
  const row = i => `<label><input type="checkbox" data-id="${i.id}" ${state.printSel.has(i.id) ? 'checked' : ''}><span>${esc(i.title)} ${statusChip(i)}${!i.mastered && leftN(i) && leftN(i) < 1 + (i.practice || []).length ? `<small class="hint"> 还剩 ${leftN(i)} 题</small>` : ''}</span></label>`;
  $('#plist').innerHTML = (act.length ? act.map(row).join('') : pool.length ? '<p class="hint">现在没有要练的题，都掌握了。</p>' : '')
    + (wait.length ? `<details class="pwait"><summary>已掌握 ${wait.length} 道（没到复习时间）</summary>${wait.map(row).join('')}</details>` : '')
    + (nDone ? `<p class="hint" style="margin:6px 0 0">复习完的 ${nDone} 道已移走</p>` : '')
    + (!state.items.length ? '<p class="hint">错题集里还没有题目。</p>' : '');
  { const n = state.printSel ? state.printSel.size : 0, el = $('#pselSum'); if (el) el.innerHTML = `已选 <b>${n}</b> 道错题<small>点开修改</small>`; }
}
const popts = () => ({ clean: $('#optClean').checked, photo: $('#optPhoto').checked, space: $('#optSpace').checked, detail: $('#optDetail').checked });
function renderPrint(){
  const drill = getDrill();
  if (printSrc === 'drill' && !drill) printSrc = 'items';
  document.querySelectorAll('#psrc [data-src]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.src === printSrc)); if (b.dataset.src === 'drill') b.disabled = !drill; });
  $('#pSelBox').hidden = printSrc !== 'items'; $('#optPhotoRow').hidden = printSrc !== 'items';
  $('#pDrillInfo').hidden = printSrc !== 'drill';
  $('#doPrint').textContent = '打印';
  document.querySelectorAll('.ptabs [data-paper]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.paper === paperTab)));
  if (printSrc === 'drill') { $('#pfigBox') && ($('#pfigBox').hidden = true);
    $('#pDrillInfo').innerHTML = `<p style="margin:0"><b>${esc(drill.title)}</b></p><p class="hint" style="margin:2px 0 0">${fmtDate(drill.createdAt)} 生成 · ${drill.questions.length} 题 · ${esc((drill.kps || []).join('、'))}</p><p class="hint">要换一套题，去“薄弱点”重新生成。</p>`;
    $('#doPrint').disabled = false;
    const pv = $('#preview'); pv.innerHTML = drillQ(drill, popts());
    return typeset(pv);
  }
  if (!state.printSel) state.printSel = new Set(state.items.filter(i => !i.mastered || isDue(i)).map(i => i.id));
  { const nd = state.items.filter(isDue).length, b = $('#selDue'); b.hidden = !nd; b.textContent = `该复习的 ${nd} 道`; }
  renderPlist();
  $('#doPrint').disabled = !state.printSel.size;
  $('#doPrint').textContent = '打印';
  document.querySelectorAll('.ptabs [data-paper]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.paper === paperTab)));
  const items = printItems(), o = popts();
  renderFigBox(items);
  if (o.clean && items.some(i => i.image && !i.imageClean)) ensureClean(items).then(d => { if (d && state.view === 'print') renderPrint(); });
  const pv = $('#preview'); pv.innerHTML = buildQuestions(items, o);
  return typeset(pv);
}
document.querySelectorAll('#psrc [data-src]').forEach(b => b.addEventListener('click', () => { printSrc = b.dataset.src; renderPrint(); }));
document.querySelectorAll('.ptabs [data-paper]').forEach(b => b.addEventListener('click', () => { paperTab = b.dataset.paper; renderPrint(); }));
$('#plist').addEventListener('change', e => { const id = e.target.dataset.id; if (!id) return; e.target.checked ? state.printSel.add(id) : state.printSel.delete(id); renderPrint(); });
$('#optClean').checked = lsGet('cuoti-clean') !== '0';
$('#optSpace').checked = lsGet('cuoti-space') === '1';
$('#optRevAll').checked = lsGet('cuoti-revall') === '1';
$('#optRevAll').addEventListener('change', e => { lsSet('cuoti-revall', e.target.checked ? '1' : '0'); renderPrint(); });
$('#optSpace').addEventListener('change', e => lsSet('cuoti-space', e.target.checked ? '1' : '0'));
$('#optClean').addEventListener('change', e => { lsSet('cuoti-clean', e.target.checked ? '1' : '0'); renderPrint(); });
['#optPhoto','#optSpace','#optDetail'].forEach(s => $(s).addEventListener('change', renderPrint));
$('#selAll').addEventListener('click', () => { state.printSel = new Set(state.items.filter(i => !(i.mastered && (i.reviewStage || 0) >= REVIEW_DAYS.length)).map(i => i.id)); renderPrint(); });
$('#selNone').addEventListener('click', () => { state.printSel = new Set(); renderPrint(); });
$('#selTodo').addEventListener('click', () => { state.printSel = new Set(state.items.filter(i => !i.mastered || isDue(i)).map(i => i.id)); renderPrint(); });
$('#selDue').addEventListener('click', () => { state.printSel = new Set(state.items.filter(isDue).map(i => i.id)); renderPrint(); });
$('#doPrint').addEventListener('click', async () => {
  await renderPrint();
  $('#printRoot').innerHTML = $('#preview').innerHTML;
  $('#printRoot').querySelectorAll('.mk, .mkbar, .noprint').forEach(e => e.remove());
  $('#printRoot').querySelectorAll('details').forEach(d => d.open = true);
  window.print();
});

/* ---------- 导出 PDF ---------- */
function loadScript(src){ return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error('加载 PDF 工具失败，检查 pdf-tools.js 是否上传了')); document.head.append(sc); }); }
async function exportPDF(){
  const btn = $('#doPdf'), old = btn.textContent; btn.disabled = true; btn.textContent = '正在生成 PDF…';
  let host;
  try {
    await renderPrint();
    if (!window.jspdf || !window.html2canvas) await loadScript('pdf-tools.js?v=1');
    const { jsPDF } = window.jspdf;
    const PW = 700; host = document.createElement('div'); host.className = 'pdoc';
    host.style.cssText = `position:fixed;left:-${PW * 3}px;top:0;width:${PW}px;background:#fff;padding:0`;
    host.innerHTML = $('#preview').innerHTML; document.body.append(host);
    await new Promise(r => setTimeout(r, 50));
    // MathJax 给读屏软件准备的隐藏文字，截图时会叠在公式上变成重影，去掉
    host.querySelectorAll('mjx-assistive-mml, .MJX_Assistive_MathML, .mk, .mkbar, .noprint').forEach(e => e.remove());
    host.querySelectorAll('details').forEach(d => d.open = true); host.querySelectorAll('details.ansdet>summary').forEach(e => e.remove());
    // 图形的样式写进 SVG 本身，否则截图时线条会丢
    host.querySelectorAll('svg.fig, svg.fig *').forEach(e => {
      const cs = getComputedStyle(e);
      ['fill','fill-opacity','stroke','stroke-width','stroke-dasharray','opacity','font-size','font-family','font-style','font-weight','color'].forEach(k => { const v = cs.getPropertyValue(k); if (v) e.style.setProperty(k, v); });
    });
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const MX = 14, MT = 15, W = 210 - MX * 2, BOT = 297 - 15, k = W / PW;
    let y = MT, n = 0; const els = [...host.children];
    for (const el of els) {
      n++; btn.textContent = `正在生成 PDF…${Math.round(n / els.length * 100)}%`;
      const cs = getComputedStyle(el), mt = parseFloat(cs.marginTop) * k, mb = parseFloat(cs.marginBottom) * k;
      const c = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
      if (!c.width || !c.height) continue;
      { const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data; // 接近白色的底纹清成纯白
        for (let i = 0; i < d.length; i += 4) if (d[i] > 236 && d[i+1] > 236 && d[i+2] > 236) d[i] = d[i+1] = d[i+2] = 255; g.putImageData(im, 0, 0); }
      let w = W, h = c.height / c.width * W * (el.offsetWidth / PW);
      w = W * (el.offsetWidth / PW);
      if (h > BOT - MT) { const f = (BOT - MT) / h; h *= f; w *= f; }
      const nx = el.classList.contains('part') && el.nextElementSibling ? Math.min(BOT - MT, el.nextElementSibling.offsetHeight * k) : 0; // 大标题和下一题不分开
      if (y + mt + h + nx > BOT && y > MT) { doc.addPage(); y = MT; } else y += (y > MT ? mt : 0);
      doc.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', MX, y, w, h);
      y += h + mb;
    }
    const isQ = true;
    doc.save(`${curSubj}${isQ ? '练习' : '参考答案'}_${fmtDate(Date.now())}.pdf`);
  } catch (e) { alert('导出失败：' + (e.message || e)); }
  finally { host && host.remove(); btn.disabled = false; btn.textContent = old; }
}
$('#doPdf').addEventListener('click', exportPDF);

/* ---------- 试卷改错 ---------- */
const exam = { pages: [], found: [], detecting: false, running: false, ctrl: null, mode: ['pick','grade','mark'].includes(lsGet('cuoti-emode')) ? lsGet('cuoti-emode') : 'pick', rightOpen: false };
const pageLabel = n => exam.pages.length > 1 ? `第${n+1}页 ` : '';
function setEStatus(msg, err){ const s = $('#estatus'); s.textContent = msg || ''; s.classList.toggle('err', !!err); }
function clearExam(){ if (exam.detecting || exam.running) return; exam.pages = []; exam.found = []; exam.batchDone = false; setEStatus(''); renderExamPages(); renderExam(); }
/* PDF：每一页转成图片，当作一页试卷 */
async function addPdf(f){
  try {
    setEStatus('正在打开 PDF…');
    if (!window.pdfjsLib) await loadScript('pdfjs.js?v=3');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-worker.js?v=3';
    const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
    const n = Math.min(pdf.numPages, 30);
    for (let i = 1; i <= n; i++) {
      setEStatus(`正在读取 PDF 第 ${i}/${n} 页…`);
      const page = await pdf.getPage(i), v0 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(3, 1800 / Math.max(v0.width, v0.height)) });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      const img = await loadURL(c.toDataURL('image/jpeg', .9));
      exam.pages.push({ img, thumb: scale(img, 300).toDataURL('image/jpeg', .7) });
      renderExamPages();
    }
    setEStatus(pdf.numPages > n ? `PDF 有 ${pdf.numPages} 页，先导入了前 ${n} 页。` : `已导入 PDF 共 ${n} 页。`);
  } catch (e) { setEStatus('PDF 打不开：' + (e && e.message || e) + '。可以在微信里打开后截图再导入', true); }
}
async function addExamFiles(files){
  const fresh = [];
  if (exam.batchDone && !exam.detecting && !exam.running) clearExam();   // 上一批已经全部加入错题集，新拍的照片从头开始
  for (const f of files) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')) { await addPdf(f); continue; }
    if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|gif|bmp)$/i.test(f.name || '')) { setEStatus(`「${f.name}」不是图片或 PDF。Word 文件请先在微信里打开，截图或另存为 PDF 再导入`, true); continue; }
    try {
      const img = await loadImg(f);
      exam.pages.push({ img, thumb: scale(img, 300).toDataURL('image/jpeg', .7) }); fresh.push(exam.pages.length - 1);
    } catch { setEStatus('有一张图片打不开，换成 JPG 或 PNG 再试', true); }
  }
  renderExamPages();
  if ($('#ecropfirst').checked) { let off = 0; for (const [n, i] of fresh.entries()) off += (await cropPage(i + off, fresh.length > 1 ? `（${n + 1}/${fresh.length}）` : '')) || 0; }
  if ($('#eauto').checked && exam.pages.some(p => !p.scanned)) detect();
}
document.addEventListener('click', async e => { const b = e.target.closest('[data-pcrop]'); if (!b) return; await cropPage(+b.dataset.pcrop); if ($('#eauto').checked && exam.pages.some(p => !p.scanned)) detect(); });
function renderExamPages(){
  $('#epages').innerHTML = exam.pages.map((p, i) => `
    <figure class="epage"><img src="${p.thumb}" alt="试卷第${i+1}页"><figcaption>第 ${i+1} 页</figcaption>
    <button class="x" data-del="${i}" aria-label="删除第${i+1}页" ${exam.detecting || exam.running ? 'disabled' : ''}>×</button>
    ${!p.scanned && !exam.detecting && !exam.running ? `<button class="btn sm pcrop" data-pcrop="${i}" type="button">✂ 裁剪</button>` : ''}</figure>`).join('');
  $('#edetect').disabled = !exam.pages.length || exam.detecting || exam.running;
  $('#eclear').hidden = !(exam.pages.length || exam.found.length) || exam.detecting || exam.running;
}
$('#efile').addEventListener('change', e => { addExamFiles([...e.target.files]); e.target.value = ''; });
$('#edoc').addEventListener('change', e => { addExamFiles([...e.target.files]); e.target.value = ''; });
$('#ecam').addEventListener('change', e => { addExamFiles([...e.target.files]); e.target.value = ''; });
$('#eclear').addEventListener('click', clearExam);
{ const a = lsGet('cuoti-eauto'); if (a !== null) $('#eauto').checked = a === '1'; $('#eauto').addEventListener('change', e => lsSet('cuoti-eauto', e.target.checked ? '1' : '0')); }
const edrop = $('#edrop');
edrop.addEventListener('dragover', e => { e.preventDefault(); edrop.classList.add('over'); });
edrop.addEventListener('dragleave', () => edrop.classList.remove('over'));
edrop.addEventListener('drop', e => { e.preventDefault(); edrop.classList.remove('over'); addExamFiles([...e.dataTransfer.files]); });
$('#epages').addEventListener('click', e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  const i = +b.dataset.del; exam.pages.splice(i, 1);
  exam.found = exam.found.filter(f => f.page !== i).map(f => ({ ...f, page: f.page > i ? f.page - 1 : f.page }));
  renderExamPages(); renderExam();
});

function autoCrop(pi, b){
  try {
    if (b && typeof b === 'object' && !Array.isArray(b)) b = [b.x1 ?? b.left ?? b.x, b.y1 ?? b.top ?? b.y, b.x2 ?? b.right, b.y2 ?? b.bottom];
    if (typeof b === 'string') b = (b.match(/-?\d+(\.\d+)?/g) || []);
    if (!Array.isArray(b)) return null;
    b = b.flat(2).map(Number).filter(Number.isFinite);
    if (b.length < 4) return null;
    let [x1, y1, x2, y2] = b.slice(0, 4);
    const img = exam.pages[pi].img, W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    if (Math.max(x1, y1, x2, y2) <= 1.001) { x1 *= 1000; y1 *= 1000; x2 *= 1000; y2 *= 1000; }
    else if (Math.max(x1, y1, x2, y2) > 1010) { // 模型给的是像素坐标（发送的图最长边 2000）
      const k = Math.min(1, 2000 / Math.max(W, H)), w2 = W * k, h2 = H * k;
      x1 = x1 / w2 * 1000; x2 = x2 / w2 * 1000; y1 = y1 / h2 * 1000; y2 = y2 / h2 * 1000;
    }
    if (x2 < x1) [x1, x2] = [x2, x1]; if (y2 < y1) [y1, y2] = [y2, y1];
    x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(1000, x2); y2 = Math.min(1000, y2);
    if (x2 - x1 < 30 || y2 - y1 < 30) return null;
    const px = 25, py = 25; // 四周多留一点
    const sx = Math.max(0, (x1 - px) / 1000 * W), sy = Math.max(0, (y1 - py) / 1000 * H);
    const sw = Math.min(W, (x2 + px) / 1000 * W) - sx, sh = Math.min(H, (y2 + py) / 1000 * H) - sy;
    const m = Math.min(1, 1400 / Math.max(sw, sh));
    const c = document.createElement('canvas'); c.width = Math.round(sw * m); c.height = Math.round(sh * m);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } catch { return null; }
}
const LOCATE = `在这张数学试卷照片里，找到下面列出的每道题的配图（插图、几何图形、统计图、表格等）。
只输出一个 JSON 对象，不要其他文字：
{"boxes":[{"no":"题号","box":[左,上,右,下]}]}
box 要框住这道题的题干和整幅配图，坐标按整张照片的宽和高换算成 0~1000 的整数（左上角是 0,0，右下角是 1000,1000）。`;
const DETECT = `这是学生做过、已经批改或自己标记过的一页数学试卷/作业。
请找出这一页里所有【被标记为做错】的题（同一道大题的小问合成一题，不要拆开）：被笔圈出来的、打了叉（×）的、扣了分的、旁边写了订正的。没有任何标记的题不要列出，做对（打勾）的题也不要列出。
只输出一个 JSON 对象，不要其他文字：
{"wrong":[{"no":"大题题号，如 7","question":"完整誊写这道题：大题题干加上它的全部小问，按照片里的排版换行（题干、每个小问、每行选项各占一行，用 \\n 换行），数学式用 $ 包裹的 LaTeX","studentAnswer":"学生原来写的答案或错误结果，看不清就写空字符串","mark":"标记方式：圈/叉/扣分/订正/其他"}]}
要求：
- 题目里有图（包括选项是图的）：question 只誊写印刷的文字，不要用文字描述图；选项是图的写成“A.（见图）　B.（见图）　C.（见图）”放在同一行；question 末尾只加“【含图】”三个字。另加字段 "figDesc"，用一两句话写清图里解题需要的关键信息（每个图选项分别说明）。
- 有配图（插图、几何图形、统计图、表格等）的题，再加一个字段 "figBox":[左,上,右,下]，框住这道题的题干和配图（一定要把整幅配图框全），坐标按整张照片的宽和高换算成 0~1000 的整数；没有配图的题不要写 figBox。
- 按题号从小到大排列。
- JSON 字符串里的反斜杠必须写成两个（例如 "\\\\frac{1}{2}"）。
- 如果这一页没有任何做错的标记，输出 {"wrong":[]}。`;

const GRADE = `这是学生做完的一页数学试卷/作业，还没有批改。请你当老师逐题批改：
1. 认出这一页的每一道题和学生写的答案、过程（同一道大题的 (1)(2) 等小问合成一题，不要拆开）；
2. 自己把每道题认真完整地做一遍，得到正确答案；
3. 对比后给出判定：right（对）、wrong（错）、unsure（拿不准：字迹看不清、题目不完整、过程题无法判断等）。
只输出一个 JSON 对象，不要其他文字：
{"items":[{"no":"大题题号，如 7","question":"完整誊写这道题：大题题干加上它的全部小问，按照片里的排版换行（题干、每个小问、每行选项各占一行，用 \\n 换行），数学式用 $ 包裹的 LaTeX","studentAnswer":"学生写的答案（关键结果），没写就写“未作答”","correctAnswer":"正确答案","verdict":"right/wrong/unsure","reason":"一句话：错在哪里，或为什么拿不准，有小问的写清是哪个小问错了（如“(2) 乘法算错”）；全对写“正确”"}]}
要求：
- 选择题、填空题看最终结果；解答题还要看过程，结论对但关键步骤错误也判 wrong 并说明。
- 没有作答的题判 wrong，reason 写“未作答”。
- 不确定的宁可判 unsure，不要硬判。
- 题目里有图（包括选项是图的）：question 只誊写印刷的文字，不要用文字描述图；选项是图的写成“A.（见图）　B.（见图）　C.（见图）”放在同一行；question 末尾只加“【含图】”三个字。另加字段 "figDesc"，用一两句话写清图里解题需要的关键信息（每个图选项分别说明）。
- 有配图（插图、几何图形、统计图、表格等）的题，再加一个字段 "figBox":[左,上,右,下]，框住这道题的题干和配图（一定要把整幅配图框全），坐标按整张照片的宽和高换算成 0~1000 的整数；没有配图的题不要写 figBox。
- 按题号从小到大排列。
- JSON 字符串里的反斜杠必须写成两个（例如 "\\\\frac{1}{2}"）。`;

const LIST = `这是学生拍的一道或几道数学题（可能是整页试卷，也可能只是一道题），上面可能有学生的作答和批改痕迹。
请把图片里的每一道题都识别出来，不要判断对错。同一道大题下面的 (1)(2)(3) 等小问合成一题，不要拆开。
只输出一个 JSON 对象，不要其他文字：
{"items":[{"no":"题号，没有题号就按顺序写 1、2、3","question":"完整誊写这道题：大题题干加上它的全部小问，按照片里的排版换行（题干、每个小问、每行选项各占一行，用 \\n 换行），数学式用 $ 包裹的 LaTeX","studentAnswer":"学生写的答案（关键结果），有小问的分别写，如 (1)3个 (2)25块；没写或看不清就写空字符串","mark":"如果这题有批改标记（打叉、圈、扣分）就写“叉”“圈”“扣分”，没有就写空字符串"}]}
要求：
- 题目里有图（包括选项是图的）：question 只誊写印刷的文字，不要用文字描述图；选项是图的写成“A.（见图）　B.（见图）　C.（见图）”放在同一行；question 末尾只加“【含图】”三个字。另加字段 "figDesc"，用一两句话写清图里解题需要的关键信息（每个图选项分别说明）。
- 有配图（插图、几何图形、统计图、表格等）的题，再加一个字段 "figBox":[左,上,右,下]，框住这道题的题干和配图（一定要把整幅配图框全），坐标按整张照片的宽和高换算成 0~1000 的整数；没有配图的题不要写 figBox。
- 按题号从小到大排列。
- JSON 字符串里的反斜杠必须写成两个（例如 "\\\\frac{1}{2}"）。`;
const EMODE = {
  pick: { btn:'识别题目', tip:'尽量拍正、光线均匀', hint:'识别出照片里的每一道题，默认全部勾上，你把做对的取消勾选。拍一道题、一整页都行，最快。' },
  grade: { btn:'开始批改', tip:'孩子做完直接拍，不用先批改', hint:'拍孩子做完、还没批改的试卷。模型逐题解一遍再判对错，一页约 1～3 分钟。判错和拿不准的题会自动勾上，请核对后再加入错题集。' },
  mark: { btn:'找出错题', tip:'先把错题圈出来或打叉', hint:'老师已批改，或你已经把错题圈出来、打了叉的试卷。模型只找带标记的题。' } };
function setEMode(m){
  exam.mode = m; lsSet('cuoti-emode', m);
  document.querySelectorAll('#emode [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('#edetect').textContent = EMODE[m].btn; $('#edropTip').textContent = EMODE[m].tip; $('#emodeHint').textContent = EMODE[m].hint;
  if (!exam.found.length) renderExam();
}
document.querySelectorAll('#emode [data-mode]').forEach(b => b.addEventListener('click', () => { if (!exam.detecting && !exam.running) setEMode(b.dataset.mode); }));

async function detect(manual){
  if (!exam.pages.length || exam.detecting) return;
  // 手动点按钮且没有新照片：整批重新识别（已经加入错题集的保留）
  if (manual && exam.pages.every(p => p.scanned)) { exam.pages.forEach(p => p.scanned = false); exam.found = exam.found.filter(f => f.status === 'done'); }
  if (!getSettings().key) { setEStatus(errText({ code:'nokey' }), true); openSettings(); return; }
  const grading = exam.mode === 'grade', picking = exam.mode === 'pick';
  exam.detecting = true; exam.batchDone = false; exam.ctrl = new AbortController(); renderExamPages();
  $('#estop').hidden = false; setEStatus('');
  const found = exam.found, verb = grading ? '批改' : '识别';
  try {
    for (let i = 0; i < exam.pages.length; i++) {
      if (exam.pages[i].scanned) continue;
      const pg = exam.pages.length > 1 ? `第 ${i+1}/${exam.pages.length} 页` : '试卷';
      $('#eprog').textContent = `正在${verb}${pg}…`;
      renderExam();
      const url = scale(exam.pages[i].img, 2000).toDataURL('image/jpeg', .85);
      const cut = !!exam.pages[i].cropped, gradingP = grading && !cut, pickingP = picking || cut;   // 框选过的照片：框里的就是要加的错题
      const raw = await callLLM((gradingP ? GRADE : pickingP ? LIST : DETECT) + `\n学生年级：${$('#grade').value}。判断对错时按这个年级的要求和方法来演算。`, url, {
        signal: exam.ctrl.signal, think: gradingP ? 'enabled' : undefined,
        onText: (t, th) => { $('#eprog').textContent = `正在${verb}${pg}…（${t ? '已写出 ' + t.length + ' 字' : th ? '逐题演算中 ' + th + ' 字' : '读图中'}）`; } });
      const j = parseJSON(raw); exam.pages[i].scanned = true; const start = found.length;
      if (gradingP) {
        for (const w of (j.items || [])) {
          const v = ['right','wrong','unsure'].includes(w.verdict) ? w.verdict : 'unsure';
          found.push({ id: uid(), page: i, no: String(w.no ?? '').replace(/^\s*第\s*|题目|\s*题\s*$/g, '').trim(), question: w.question || '', figDesc: w.figDesc || '', studentAnswer: w.studentAnswer || '',
            correctAnswer: w.correctAnswer || '', reason: w.reason || '', verdict: v, mark: '', sel: v !== 'right', crop: autoCrop(i, w.figBox ?? w.figbox ?? w.box ?? w.bbox), status: '' });
        }
      } else if (pickingP) {
        for (const w of (j.items || [])) found.push({ id: uid(), page: i, no: String(w.no ?? '').replace(/^\s*第\s*|题目|\s*题\s*$/g, '').trim(), question: w.question || '', figDesc: w.figDesc || '', studentAnswer: w.studentAnswer || '', mark: w.mark || '', sel: true, crop: autoCrop(i, w.figBox ?? w.figbox ?? w.box ?? w.bbox), status: '', listed: true });
      } else {
        for (const w of (j.wrong || [])) found.push({ id: uid(), page: i, no: String(w.no ?? '').replace(/^\s*第\s*|题目|\s*题\s*$/g, '').trim(), question: w.question || '', figDesc: w.figDesc || '', studentAnswer: w.studentAnswer || '', mark: w.mark || '', sel: true, crop: autoCrop(i, w.figBox ?? w.figbox ?? w.box ?? w.bbox), status: '' });
      }
      const need = found.slice(start).filter(f => !f.crop && /【含图】|含图|如图|下图|图中/.test(f.question));
      if (need.length) {
        $('#eprog').textContent = `正在截取${pg}的配图…`;
        try {
          const r2 = await callLLM(LOCATE + '\n需要定位的题：\n' + need.map(f => `题号 ${f.no}：${f.question.slice(0, 80)}`).join('\n'), url, { signal: exam.ctrl.signal, think: 'disabled' });
          const bx = parseJSON(r2).boxes || [];
          need.forEach((f, k) => { const m = bx.find(x => String(x.no ?? '').replace(/^\s*第\s*|题目|\s*题\s*$/g, '').trim() === f.no) || (need.length === 1 ? bx[0] : bx[k]); if (m) f.crop = autoCrop(i, m.box ?? m.figBox ?? m.bbox); });
        } catch (e) { if (e && e.code === 'aborted') throw e; }
      }
    }
    exam.found = found.sort((a, b) => a.page - b.page);
    exam.dupN = markDups(exam.found.filter(f => !f.dupChecked && (f.dupChecked = true)));
    if (grading) {
      const c = k => found.filter(f => f.verdict === k).length;
      setEStatus(found.length ? `批改完成：共 ${found.length} 题，判对 ${c('right')}，判错 ${c('wrong')}，拿不准 ${c('unsure')}。请核对判错和拿不准的题。` : '没认出题目，换一张更清楚的照片试试。', !found.length);
    } else if (picking) {
      setEStatus(found.length ? `识别出 ${found.length} 道题，已经全部勾上，把做对的取消勾选，再点下面的按钮加入错题集。` : '没认出题目，换一张更清楚的照片试试，或者在右边手动添加。', !found.length);
    } else {
      setEStatus(found.length ? `找到 ${found.length} 道做错的题。核对一下题目文字，不需要的取消勾选。` : '没有找到做错的标记。可以手动添加，或者把错题圈得更明显些再拍。');
    }
    if (exam.dupN) $('#estatus').textContent += ` 其中 ${exam.dupN} 道错题集里已经有了（标着「已录过」），先没勾上；确实要再加就手动勾上。`;
  } catch (err) {
    setEStatus(errText(err), true);
  } finally {
    exam.detecting = false; exam.ctrl = null; $('#estop').hidden = true; $('#eprog').textContent = '';
    renderExamPages(); renderExam();
    if ($('#eauto').checked && exam.pages.some(p => !p.scanned) && !exam.stopScan) setTimeout(detect, 300);   // 识别中又拍了新照片
    exam.stopScan = false;
    if (exam.found.length && matchMedia('(max-width:820px)').matches) $('#elist').scrollIntoView({ behavior:'smooth', block:'start' });
  }
}
$('#edetect').addEventListener('click', () => detect(true));
$('#estop').addEventListener('click', () => { exam.stopScan = true; exam.ctrl && exam.ctrl.abort(); });

const STAT_TXT = { queue:'排队中', ana:'分析中…', prac:'出巩固题…', done:'已加入错题集', err:'失败' };
const VERDICT = { right:['ok','✓ 判对'], wrong:['err','✗ 判错'], unsure:['todo','? 拿不准'] };
/* ---------- 重复错题检查 ---------- */
const qnorm = q => String(q || '').replace(/\\n/g, '').replace(/【含图】[^\n]*/g, '').replace(/[\s$\\{}，。、；：？！,.;:?!（）()「」“”"'【】\[\]_—\-…·]/g, '').toLowerCase();
function qsim(a, b){
  a = qnorm(a); b = qnorm(b); if (!a || !b) return 0; if (a === b) return 1;
  if (Math.min(a.length, b.length) < 6) return 0;
  const bg = t => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let hit = 0; for (const [k, n] of A) hit += Math.min(n, B.get(k) || 0);
  return 2 * hit / (a.length - 1 + b.length - 1);
}
/* 在当前孩子、当前科目的错题集里找同一道题 */
const findDup = (q, exceptId) => state.items.find(i => i.id !== exceptId && qsim(i.question, q) >= 0.88);
function markDups(list){
  let n = 0;
  for (const f of list) { const d = findDup(f.question); if (d && !f.status) { f.dup = { id: d.id, title: d.title, at: d.createdAt }; f.sel = false; n++; } }
  return n;
}

const canMerge = f => { const i = exam.found.indexOf(f), p = exam.found[i - 1]; return !!p && p.page === f.page && !p.status && !f.status; };
function ecardHTML(f){
  const lock = exam.running || f.status === 'done';
  const v = f.verdict && VERDICT[f.verdict];
  return `<div class="ecard ${f.status} ${f.verdict ? 'v-' + f.verdict : ''}" data-id="${f.id}">
    <div class="ecard-h">
      <label class="echk"><input type="checkbox" data-f="sel" ${f.sel ? 'checked' : ''} ${lock ? 'disabled' : ''}> <b>${pageLabel(f.page)}第 ${esc(f.no || '?')} 题</b></label>
      ${v ? `<span class="chip ${v[0]}">${v[1]}</span>` : f.mark ? `<span class="chip err">${esc(f.mark)}</span>` : ''}
      ${f.status ? `<span class="chip ${f.status === 'done' ? 'ok' : f.status === 'err' ? 'err' : 'todo'}">${STAT_TXT[f.status]}</span>` : ''}
      ${f.dup && !f.status ? `<span class="chip dup" title="错题集里的「${esc(f.dup.title)}」">已录过 · ${fmtDate(f.dup.at).slice(5)}</span>` : ''}
      <span style="flex:1"></span>
      ${lock || !canMerge(f) ? '' : `<button class="btn sm ghost" data-act="merge" title="和上一题是同一道大题的话，合成一题">并入上一题</button>`}${lock ? '' : `<button class="btn sm ghost" data-act="rm">删除</button>`}
    </div>
    <div class="ecard-b">
      <div class="eprev">${tx(f.crop || exam.pages[f.page] ? qText({ question: f.question, image: 1 }) : f.question) || '<span class="hint">（还没有题目文字）</span>'}</div>
      ${f.listed && f.studentAnswer ? `<div class="egrade"><span>作答：${tx(f.studentAnswer)}</span></div>` : ''}
      ${f.verdict ? `<div class="egrade"><span>作答：${tx(f.studentAnswer) || '—'}</span>${f.correctAnswer ? `<span>正确答案：${tx(f.correctAnswer)}</span>` : ''}${f.reason && f.verdict !== 'right' ? `<span class="why">${tx(f.reason)}</span>` : ''}</div>` : ''}
      ${lock ? '' : `<details class="eedit"><summary>修改题目文字</summary>
        <textarea data-f="question" rows="3">${esc(f.question)}</textarea>
        <label class="lbl">学生作答（可选）</label><input type="text" data-f="studentAnswer" value="${esc(f.studentAnswer)}"></details>`}
      <div class="row" style="margin-top:6px">
        ${f.crop ? `<img class="ecrop" src="${f.crop}" alt="配图">` : ''}
        ${!f.crop && !lock && /含图|如图|下图|图中/.test(f.question) ? `<span class="status err" style="margin:0">这题有图但没截到，请点右边按钮框一下</span>` : ''}
        ${lock ? '' : `<button class="btn sm" data-act="crop">${f.crop ? '截得不对？重新框选' : '框选这道题的图'}</button>`}
        ${f.status === 'err' ? `<span class="status err" style="margin:0">${esc(f.err || '')}</span><button class="btn sm" data-act="retry">重试</button>` : ''}
        ${f.status === 'done' && f.savedId ? `<button class="btn sm blue" data-act="view">${f.showSheet ? '收起分析' : '查看分析'}</button>` : ''}
      </div>
    </div>${f.showSheet && f.savedId ? (it => it ? sheetHTML(it, { key: it.id, image: it.image, item: it }) : '')(state.all.find(i => i.id === f.savedId)) : ''}</div>`;
}
function renderExam(){
  const el = $('#elist');
  const grading = exam.mode === 'grade';
  if (exam.detecting && !exam.found.length) {
    el.innerHTML = `<div class="sheet"><div class="loading"><div class="pen"></div><b>${grading ? '正在逐题批改…' : '正在找错题…'}</b><div>${grading ? '模型要把每道题都做一遍，一页大约 1～3 分钟' : '一页大约需要 30 秒到 1 分钟'}</div></div></div>`; return;
  }
  const eadd = `<div class="eadd"><b>${exam.found.length ? '漏了题？手动添加' : '没有照片？直接输入题目'}</b>
      ${exam.pages.length > 1 ? `<div class="row"><span class="hint" style="margin:0">这道题在</span><select id="addPage">${exam.pages.map((_, i) => `<option value="${i}">第 ${i+1} 页</option>`).join('')}</select></div>` : ''}
      <textarea id="addQ" rows="5" placeholder="${exam.pages.length ? '输入或粘贴漏掉的题目，也可以只写题号（如 7），之后再框选这道题的图' : '输入或粘贴题目文字，可以连同选项、学生写的答案一起写上'}"></textarea>
      <div class="row"><button class="btn sm blue" data-act="add">添加这道题</button><span class="hint" style="margin:0">题号自动编</span></div></div>`;
  if (!exam.found.length) {
    el.innerHTML = (exam.detecting ? '' : eadd) + (exam.mode === 'pick' ? `<div class="howto">
      <h3>拍照改错</h3>
      <ol>
        <li><b>拍照</b>一道题、一整页试卷都可以，可以多张一起上传。</li>
        <li><b>识别题目</b>模型把照片里的每道题都认出来，默认全部勾上。</li>
        <li><b>去掉做对的</b>做对的题取消勾选，题目文字可以改，有图形的可以框选配图。</li>
        <li><b>加入错题集</b>勾选的题逐道分析错因、母题和解法，并各出 2 道巩固题。</li>
      </ol>
      <p class="hint">没批改过的试卷，可以在上面换成「帮我批改」，让模型先判对错。</p></div>` : grading ? `<div class="howto">
      <h3>拍照自动批改</h3>
      <ol>
        <li><b>拍整页</b>孩子做完的试卷或作业，不用先批改。一页拍一张，平铺、光线均匀。</li>
        <li><b>自动批改</b>模型逐题演算，标出 ✓ 对、✗ 错和 ? 拿不准，并写明错在哪里。</li>
        <li><b>核对</b>判错和拿不准的题默认勾上；判对的题收在下面，发现判错了也可以勾上。</li>
        <li><b>加入错题集</b>勾选的题逐道分析错因、母题和解法，并各出 2 道巩固题。</li>
      </ol>
      <p class="hint">字迹潦草、解答题过程复杂、带图形的题，判错的可能大一些，请重点核对。</p></div>`
    : `<div class="howto">
      <h3>整张试卷一次改完</h3>
      <ol>
        <li><b>先标记</b>用笔把做错的题圈出来或打叉。老师批改过的试卷可以直接拍。</li>
        <li><b>拍整页</b>一页拍一张，平铺、光线均匀，能看清字就行，可以多页一起上传。</li>
        <li><b>核对</b>识别出的错题会列在这里，题目文字可以修改，没认出的可以手动添加。</li>
        <li><b>加入错题集</b>勾选的题会逐道分析错因、母题和解法，并各出 2 道巩固题。</li>
      </ol></div>`);
    return;
  }
  const sel = exam.found.filter(f => f.sel && f.status !== 'done');
  const done = exam.found.filter(f => f.status === 'done').length;
  const hasV = exam.found.some(f => f.verdict);
  const main = hasV ? exam.found.filter(f => f.verdict !== 'right' || f.sel || f.status) : exam.found;
  const rights = hasV ? exam.found.filter(f => !main.includes(f)) : [];
  const c = k => exam.found.filter(f => f.verdict === k).length;
  const listed = exam.found.some(f => f.listed);
  const banner = exam.batchDone ? `<div class="edone"><span>✓ 这一批的 ${done} 道错题都加入错题集了。下面可以点「查看分析」。</span><span class="row"><button class="btn sm primary" data-act="next">清空，扫下一张</button><button class="btn sm" data-act="gobook">去错题集</button></span></div>` : '';
  el.innerHTML = banner + `<div class="ehead"><b>${hasV ? `共 ${exam.found.length} 题：<span class="tok">对 ${c('right')}</span> · <span class="terr">错 ${c('wrong')}</span> · <span class="tun">拿不准 ${c('unsure')}</span>` : listed ? `识别到 ${exam.found.length} 道题，默认全选，做对的取消勾选` : `识别到 ${exam.found.length} 道错题`}</b><span class="hint" style="margin:0">已加入 ${done} 道</span></div>` +
    main.map(ecardHTML).join('') +
    (rights.length ? `<details class="eright" ${exam.rightOpen ? 'open' : ''}><summary>判对的 ${rights.length} 道（点开核对，判错了就勾上）</summary>${rights.map(ecardHTML).join('')}</details>` : '') +
    eadd + `
    <div class="efoot">
      <button class="btn primary" data-act="run" ${!sel.length || exam.running ? 'disabled' : ''}>${exam.running ? '正在分析…' : `分析选中的 ${sel.length} 道并加入错题集`}</button>
      ${exam.running ? `<button class="btn" data-act="stoprun">停止</button>` : ''}
      ${done ? `<button class="btn" data-act="gobook">去错题集</button><button class="btn" data-act="goweak">看薄弱点</button>` : ''}
      <p class="hint">每道题约需半分钟，同时分析 2 道。配了框选图的题分析更准；没配图的会把整页照片一起发给模型。</p>
    </div>`;
  const det = el.querySelector('.eright'); if (det) det.addEventListener('toggle', () => { exam.rightOpen = det.open; });
  typeset(el);
}
const elist = $('#elist');
elist.addEventListener('input', e => {
  const k = e.target.dataset.f; if (!k || k === 'sel') return;
  const f = exam.found.find(x => x.id === e.target.closest('.ecard')?.dataset.id); if (f) f[k] = e.target.value;
});
elist.addEventListener('change', e => {
  const k = e.target.dataset.f; const f = exam.found.find(x => x.id === e.target.closest('.ecard')?.dataset.id);
  if (!f) return;
  if (k === 'sel') { f.sel = e.target.checked; renderExam(); }
  if (k === 'question') renderExam();
});
elist.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, f = exam.found.find(x => x.id === b.closest('.ecard')?.dataset.id);
  if (act === 'merge' && f) {
    const i = exam.found.indexOf(f), prev = exam.found[i - 1];
    if (!prev || prev.page !== f.page || prev.status) return;
    const stem = (a, b) => { let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++; const pre = a.slice(0, k), j = Math.max(pre.lastIndexOf('('), pre.lastIndexOf('（')); return j >= 2 ? j : k > 6 ? k : 0; };   // 去掉重复的大题题干
    const k = stem(prev.question, f.question);
    prev.question = prev.question.trim() + '\n' + f.question.slice(k).trim();
    if (f.studentAnswer) prev.studentAnswer = [prev.studentAnswer, f.studentAnswer].filter(Boolean).join('；');
    if (f.reason && f.reason !== '正确') prev.reason = [prev.reason !== '正确' ? prev.reason : '', f.reason].filter(Boolean).join('；');
    if (f.verdict && f.verdict !== 'right') prev.verdict = prev.verdict === 'wrong' || f.verdict === 'wrong' ? 'wrong' : 'unsure';
    prev.correctAnswer = [prev.correctAnswer, f.correctAnswer].filter(Boolean).join('；');
    prev.sel = prev.sel || f.sel; prev.crop = prev.crop || f.crop;
    exam.found.splice(i, 1); renderExam(); return;
  }
  if (act === 'rm' && f) { exam.found = exam.found.filter(x => x !== f); renderExam(); }
  if (act === 'crop' && f) openCrop(f);
  if (act === 'retry' && f) { f.status = ''; f.err = ''; f.sel = true; runExam(); }
  if (act === 'add') {
    let q = $('#addQ').value.trim(), no = '';
    if (!q) { setEStatus('先输入题目文字', true); return; }
    const pg = +($('#addPage')?.value || 0);
    if (exam.pages.length && /^[第]?\s*[\d一二三四五六七八九十]+[\d()（）.、\s]*题?$/.test(q)) { no = q.replace(/^第|题$/g, '').trim(); q = ''; }   // 只写了题号
    if (!no) { const nums = exam.found.filter(f => f.page === pg).map(f => parseFloat(f.no)).filter(n => isFinite(n)); no = String(nums.length ? Math.floor(Math.max(...nums)) + 1 : exam.found.filter(f => f.page === pg).length + 1); }
    exam.found.push({ id: uid(), page: pg, no, question: q, studentAnswer: '', mark: '手动添加', sel: true, crop: null, status: '', dupChecked: true });
    if (q && markDups([exam.found.at(-1)])) setEStatus('这道题错题集里已经有了，先没勾上。确实要再加一次就手动勾上。', true);
    exam.found.sort((a, b) => a.page - b.page || (parseFloat(a.no) || 0) - (parseFloat(b.no) || 0));
    renderExam();
  }
  if (act === 'run') runExam();
  if (act === 'stoprun') { exam.stop = true; exam.ctrl && exam.ctrl.abort(); }
  if (act === 'gobook') setView('book');
  if (act === 'goweak') setView('weak');
  if (act === 'view' && f) { f.showSheet = !f.showSheet; renderExam(); }
  if (act === 'next') { clearExam(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});

async function analyzeExamItem(f, signal){
  const grade = $('#grade').value;
  let prompt = `你正在帮学生整理数学错题本。\n学生年级：${grade}。\n${gradeRule(grade)}解题过程要用这个年级学生能看懂的方法。\n`;
  const page = exam.pages[f.page], solo = page && exam.found.filter(x => x.page === f.page).length === 1;
  if (f.crop) prompt += `附图是这道错题的局部截图。\n`;
  else if (page) prompt += solo ? `附图是这道错题的照片。\n` : `附图里有好几道题，只分析其中的第 ${f.no} 题，其他题不要管。\n`;
  if (f.question) prompt += `题目文字（已识别，若与图片不符以图片为准）：${f.question}\n`;
  if (f.figDesc) prompt += `图的说明（识别时记下的，仅供参考，以图片为准）：${f.figDesc}\n`;
  if (f.studentAnswer) prompt += `学生原作答：${f.studentAnswer}\n`;
  if (f.reason && f.verdict) prompt += `批改意见（仅供参考）：${f.reason}${f.correctAnswer ? `；参考正确答案：${f.correctAnswer}` : ''}\n`;
  prompt += `\n请：确认题目 → 诊断错因 → 归纳出这道题背后的母题与通法 → 给出规范完整的解题过程 → 一句话总结。\n\n` + FORMAT;
  const img = f.crop || (page ? scale(page.img, 2000).toDataURL('image/jpeg', .85) : null);
  const a = parseJSON(await callLLM(prompt, img, { signal }));
  if (!a || a.error) throw { code:'unreadable', message: a?.error || '没有识别到这道题' };
  if (!Array.isArray(a.solution)) a.solution = [];
  if (!Array.isArray(a.knowledgePoints)) a.knowledgePoints = [];
  a.grade = grade;
  return a;
}
async function runExam(){
  if (exam.running) return;
  if (!getSettings().key) { setEStatus(errText({ code:'nokey' }), true); openSettings(); return; }
  const queue = exam.found.filter(f => f.sel && f.status !== 'done');
  if (!queue.length) return;
  queue.forEach(f => { f.status = 'queue'; f.err = ''; });
  exam.running = true; exam.stop = false; exam.ctrl = new AbortController(); renderExam(); renderExamPages();
  const pid = curPid;
  const worker = async () => {
    while (!exam.stop) {
      const f = queue.find(x => x.status === 'queue'); if (!f) return;
      f.status = 'ana'; renderExam();
      try {
        const a = await analyzeExamItem(f, exam.ctrl.signal);
        f.status = 'prac'; renderExam();
        try { a.practice = await regenPractice(a); } catch { a.practice = []; }
        const pg = exam.pages[f.page], solo = pg && exam.found.filter(x => x.page === f.page).length === 1;
        const obj = { ...a, image: f.crop || (solo ? scale(pg.img, 1100).toDataURL('image/jpeg', .75) : null), source: 'exam', examNo: f.no, createdAt: Date.now(), mastered: false, profileId: pid, subject: curSubj };
        if (obj.image) obj.imageClean = await cleanScan(obj.image) || undefined;
        await store.add(obj); f.savedId = obj.id;
        f.status = 'done';
      } catch (err) {
        f.status = 'err'; f.err = errText(err);
      }
      renderExam();
    }
  };
  await Promise.all([worker(), worker()]);
  queue.forEach(f => { if (f.status === 'queue') f.status = ''; });
  exam.running = false; exam.ctrl = null; renderExam(); renderExamPages();
  const n = queue.filter(f => f.status === 'done').length;
  exam.batchDone = n > 0 && !queue.some(f => f.status !== 'done') && !exam.found.some(f => f.sel && f.status !== 'done');
  renderExam();
  setEStatus(`已把 ${n} 道题加入错题集${queue.some(f => f.status === 'err') ? '，有题目失败了，可以点“重试”' : ''}。`, queue.some(f => f.status === 'err'));
}

/* 框选配图 */
const cropDlg = $('#cropDlg'), ccv = $('#cropCanvas');
cropDlg.addEventListener('close', finishCrop);
$('#cropAll').addEventListener('click', () => cropDlg.close());
let cropTarget = null, cropRect = null, cropScale = 1, dragStart = null;
let cropDone = null;
/* 拍完先框出要识别的部分（不想识别整页时用） */
let cropBoxes = [], cropAdded = 0;
function cropPage(i, tag = ''){
  return new Promise(res => {
    cropDone = res; cropBoxes = []; cropAdded = 0;
    openCrop({ page: i, pageMode: true, no: '' });
    $('#cropTitle').textContent = '框出错题' + tag;
    $('#cropHint').textContent = '按住拖动框住做错的题，可以框好几道，每一框算一道。拖框的边或角能放大缩小，拖框中间能挪动。整张都要就点「用整张」。';
    cropBtns(); $('#cropAll').hidden = false;
  });
}
function cropBtns(){
  const pm = cropTarget && cropTarget.pageMode;
  $('#cropUndo').hidden = !(pm && cropBoxes.length);
  if (pm) { $('#cropOk').textContent = cropBoxes.length > 1 ? `用这 ${cropBoxes.length} 块` : '用这块'; $('#cropOk').disabled = !cropBoxes.length; }
  else $('#cropOk').textContent = '用这块';
}
function finishCrop(){ const d = cropDone; cropDone = null; $('#cropAll').hidden = true; $('#cropUndo').hidden = true; cropBoxes = []; $('#cropHint').textContent = '在图上按住拖动，框住这道题（含图形）。拖框的边或角能调整大小。'; d && d(cropAdded); }
function openCrop(f){
  cropTarget = f; cropRect = null;
  const img = exam.pages[f.page].img;
  const maxW = Math.min(window.innerWidth - 48, 900), maxH = window.innerHeight - 190;
  // 按屏幕的像素密度画，手机上才清楚
  const fit = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1), dpr = Math.min(3, window.devicePixelRatio || 1);
  cropScale = Math.min(fit * dpr, 1);
  ccv.width = Math.round(img.naturalWidth * cropScale); ccv.height = Math.round(img.naturalHeight * cropScale);
  ccv.style.width = Math.round(img.naturalWidth * fit) + 'px'; ccv.style.height = 'auto';
  $('#cropTitle').textContent = `框选${pageLabel(f.page)}第 ${f.no} 题`;
  drawCrop(); $('#cropOk').disabled = true; cropBtns();
  cropDlg.showModal ? cropDlg.showModal() : cropDlg.setAttribute('open', '');
}
function drawCrop(){
  const g = ccv.getContext('2d'), img = exam.pages[cropTarget.page].img, px = ccv.width / (ccv.getBoundingClientRect().width || ccv.width);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, ccv.width, ccv.height);
  const bs = [...(cropTarget.pageMode ? cropBoxes : []), cropRect].filter(Boolean);
  if (!bs.length) return;
  g.fillStyle = 'rgba(10,14,25,.45)'; g.beginPath(); g.rect(0, 0, ccv.width, ccv.height);
  bs.forEach(b => g.rect(b.x, b.y, b.w, b.h)); g.fill('evenodd');
  bs.forEach((b, k) => {
    g.strokeStyle = '#C8372D'; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h);
    const hs = 12 * px; g.fillStyle = '#fff';
    [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].forEach(([cx, cy]) => { g.fillRect(cx - hs / 2, cy - hs / 2, hs, hs); g.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs); });
    if (cropTarget.pageMode) { g.fillStyle = '#C8372D'; g.fillRect(b.x, b.y, 22 * px, 20 * px); g.fillStyle = '#fff'; g.font = `bold ${13 * px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), b.x + 11 * px, b.y + 10 * px); }
  });
}
const cpos = e => { const r = ccv.getBoundingClientRect(); return { x: (e.clientX - r.left) * ccv.width / r.width, y: (e.clientY - r.top) * ccv.height / r.height }; };
/* 拖动画新框；按住框的边或角可以拉大缩小，按住框中间可以挪动 */
let dragMode = null, dragBox = null, dragOrig = null;
const ctol = () => 22 * ccv.width / (ccv.getBoundingClientRect().width || ccv.width);
function hitBox(p){
  const list = cropTarget && cropTarget.pageMode ? cropBoxes : (cropRect ? [cropRect] : []), t = ctol();
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    if (p.x < b.x - t || p.x > b.x + b.w + t || p.y < b.y - t || p.y > b.y + b.h + t) continue;
    let e = '';
    if (Math.abs(p.y - b.y) < t) e += 'n'; else if (Math.abs(p.y - (b.y + b.h)) < t) e += 's';
    if (Math.abs(p.x - b.x) < t) e += 'w'; else if (Math.abs(p.x - (b.x + b.w)) < t) e += 'e';
    if (!e && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) e = 'move';
    if (e) return { b, e };
  }
  return null;
}
const CUR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize', move: 'move' };
ccv.addEventListener('pointerdown', e => {
  ccv.setPointerCapture(e.pointerId); const p = cpos(e); e.preventDefault();
  const h = hitBox(p);
  if (h) { dragMode = h.e; dragBox = h.b; dragOrig = { ...h.b }; dragStart = p; }
  else { dragMode = 'new'; dragStart = p; cropRect = null; }
});
ccv.addEventListener('pointermove', e => {
  const p = cpos(e);
  if (!dragStart) { const h = hitBox(p); ccv.style.cursor = h ? CUR[h.e] : 'crosshair'; return; }
  if (dragMode === 'new') {
    cropRect = { x: Math.max(0, Math.min(dragStart.x, p.x)), y: Math.max(0, Math.min(dragStart.y, p.y)), w: Math.abs(p.x - dragStart.x), h: Math.abs(p.y - dragStart.y) };
  } else {
    const dx = p.x - dragStart.x, dy = p.y - dragStart.y, W = ccv.width, H = ccv.height;
    let { x, y, w, h } = dragOrig;
    if (dragMode === 'move') { x = Math.min(Math.max(0, x + dx), W - w); y = Math.min(Math.max(0, y + dy), H - h); }
    else {
      if (dragMode.includes('w')) { const nx = Math.min(Math.max(0, x + dx), x + w - 16); w += x - nx; x = nx; }
      if (dragMode.includes('e')) w = Math.min(Math.max(16, w + dx), W - x);
      if (dragMode.includes('n')) { const ny = Math.min(Math.max(0, y + dy), y + h - 16); h += y - ny; y = ny; }
      if (dragMode.includes('s')) h = Math.min(Math.max(16, h + dy), H - y);
    }
    Object.assign(dragBox, { x, y, w, h });
  }
  drawCrop();
});
ccv.addEventListener('pointerup', () => {
  const wasNew = dragMode === 'new'; dragStart = null; dragMode = null;
  if (!wasNew) { if (!(cropTarget && cropTarget.pageMode)) $('#cropOk').disabled = !(cropRect && cropRect.w > 12 && cropRect.h > 12); drawCrop(); return; }
  const ok = cropRect && cropRect.w > 12 && cropRect.h > 12;
  if (cropTarget && cropTarget.pageMode) { if (ok) cropBoxes.push(cropRect); cropRect = null; drawCrop(); cropBtns(); return; }
  $('#cropOk').disabled = !ok;
});
$('#cropUndo').addEventListener('click', () => { cropBoxes.pop(); drawCrop(); cropBtns(); });
$('#cropOk').addEventListener('click', async () => {
  if (cropTarget && cropTarget.pageMode) {   // 每一框变成单独的一页
    if (!cropBoxes.length) return;
    const pi = cropTarget.page, img = exam.pages[pi].img, k = 1 / cropScale, pages = [];
    for (const b of cropBoxes) {
      const sx = b.x * k, sy = b.y * k, sw = b.w * k, sh = b.h * k, m2 = Math.min(1, 2400 / Math.max(sw, sh));
      const c2 = document.createElement('canvas'); c2.width = Math.round(sw * m2); c2.height = Math.round(sh * m2);
      const g2 = c2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, c2.width, c2.height); g2.drawImage(img, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
      const ni = await loadURL(c2.toDataURL('image/jpeg', .9));
      pages.push({ img: ni, thumb: scale(ni, 300).toDataURL('image/jpeg', .7), cropped: true });
    }
    exam.pages.splice(pi, 1, ...pages); cropAdded = pages.length - 1;
    renderExamPages(); cropDlg.close(); return;
  }
  if (!cropRect || !cropTarget) return;
  const img = exam.pages[cropTarget.page].img, k = 1 / cropScale;
  const sx = cropRect.x * k, sy = cropRect.y * k, sw = cropRect.w * k, sh = cropRect.h * k;
  const m = Math.min(1, 1400 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * m); c.height = Math.round(sh * m);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  cropTarget.crop = c.toDataURL('image/jpeg', .82);
  cropDlg.close(); renderExam();
});


/* ---------- 薄弱点 ---------- */
const weak = { busy: false, drillBusy: false };
function getReport(){ try { return JSON.parse(lsGet('cuoti-report-' + rk()) || 'null'); } catch { return null; } }
function getDrill(){ try { return JSON.parse(lsGet('cuoti-drill-' + rk()) || 'null'); } catch { return null; } }
function kpStats(){
  const m = new Map();
  for (const it of state.items) for (const k of (it.knowledgePoints?.length ? it.knowledgePoints : [it.topic || '未分类'])) {
    const s = m.get(k) || { name: k, n: 0, todo: 0, types: {} };
    s.n++; if (!it.mastered) s.todo++; s.types[it.errorType] = (s.types[it.errorType] || 0) + 1; m.set(k, s);
  }
  return [...m.values()].sort((a, b) => b.todo - a.todo || b.n - a.n);
}
function bars(rows, max){
  return rows.map(r => `<div class="bar"><span class="bl">${esc(r.name)}</span><span class="bt"><span class="bf" style="width:${Math.max(4, r.v / max * 100)}%"></span></span><span class="bv">${r.v}${r.sub ? `<small>${r.sub}</small>` : ''}</span></div>`).join('');
}
function renderWeak(){
  const el = $('#weakBody'), items = state.items;
  if (!items.length) {
    el.innerHTML = `<div class="empty"><b>还没有错题</b>先在“拍照改错”里加入错题，这里会按知识点统计哪里最薄弱。</div>`; return;
  }
  const kps = kpStats().slice(0, 10), maxK = Math.max(...kps.map(k => k.n));
  const tc = {}; items.forEach(i => tc[i.errorType || '未标注'] = (tc[i.errorType || '未标注'] || 0) + 1);
  const types = Object.entries(tc).sort((a, b) => b[1] - a[1]).map(([name, v]) => ({ name, v }));
  const rep = getReport(), drill = getDrill();
  const repStale = rep && rep.count !== items.length;
  const points = rep?.weakPoints?.length ? rep.weakPoints.map(w => w.name) : kps.slice(0, 5).map(k => k.name);
  el.innerHTML = `
  <div class="wgrid">
    <div class="panel"><h2>知识点错题分布</h2><p class="hint" style="margin:-6px 0 10px">数字是错题数，括号里是还没掌握的</p>
      ${bars(kps.map(k => ({ name: k.name, v: k.n, sub: `（${k.todo}）` })), maxK)}</div>
    <div class="panel"><h2>错因分布</h2>${bars(types, Math.max(...types.map(t => t.v)))}</div>
  </div>
  <div class="panel mt">
    <div class="row" style="justify-content:space-between"><h2 style="margin:0">诊断报告</h2>
      <button class="btn ${rep ? '' : 'primary'}" id="genRep" ${weak.busy ? 'disabled' : ''}>${weak.busy ? '正在分析…' : rep ? '重新诊断' : '生成诊断报告'}</button></div>
    <div id="repBody">${weak.busy ? '<div class="pwait"><span class="pen sm"></span>正在汇总全部错题，找出最薄弱的知识点…</div>' : rep ? repHTML(rep, repStale) : `<p class="hint">根据错题集里的 ${items.length} 道题，找出最薄弱的知识点、做题习惯上的问题，并给出接下来的练习建议。</p>`}</div>
    <div class="status" id="wstatus" role="status"></div>
  </div>
  <div class="panel mt">
    <h2>专项巩固卷</h2>
    <p class="hint" style="margin-top:-6px">针对薄弱知识点出一套新题，可以在“打印”里打成练习卷和答案卷。</p>
    <span class="lbl">选择知识点</span>
    <div class="kpick">${points.map((p, i) => `<label><input type="checkbox" class="kp" value="${esc(p)}" ${i < 3 ? 'checked' : ''}> ${esc(p)}</label>`).join('')}</div>
    <div class="row mt">
      <label class="hint" style="margin:0" for="perKp">每个知识点</label>
      <select id="perKp" style="width:auto"><option value="2">2 题</option><option value="3" selected>3 题</option><option value="4">4 题</option></select>
      <button class="btn blue" id="genDrill" ${weak.drillBusy ? 'disabled' : ''}>${weak.drillBusy ? '正在出题…' : '生成巩固卷'}</button>
      ${drill ? `<button class="btn" id="goDrillPrint">去打印</button>` : ''}
    </div>
    <div class="status" id="dstatus" role="status"></div>
    ${drill ? `<div class="drillprev"><b>${esc(drill.title)}</b><span class="hint">　${fmtDate(drill.createdAt)} · ${drill.questions.length} 题</span>
      <ol>${drill.questions.map(q => `<li><span class="chip">${esc(q.kp)}</span> ${q.level ? `<span class="chip ${q.level === '提高' ? 'todo' : 'ok'}">${esc(q.level)}</span>` : ''} ${tx(q.question)}${figSVG(q.figure)}</li>`).join('')}</ol></div>` : ''}
  </div>`;
  typeset(el);
}
function repHTML(r, stale){
  const lv = { '严重':'err', '中等':'todo', '轻微':'ok' };
  return `${stale ? `<p class="setbar" style="margin:0 0 10px">错题集有变化（报告基于 ${r.count} 道，现在 ${state.items.length} 道），可以点“重新诊断”更新。</p>` : ''}
    <p class="hint" style="margin-top:0">${fmtDate(r.createdAt)} · 基于 ${r.count} 道错题</p>
    <p class="summary" style="margin:6px 0 14px">${tx(r.overview)}</p>
    <div class="wpts">${(r.weakPoints || []).map(w => `<div class="wpt">
      <div class="row"><b>${esc(w.name)}</b><span class="chip ${lv[w.level] || 'todo'}">${esc(w.level || '')}</span></div>
      <p>${tx(w.why)}</p><p><span class="plabel" style="margin:0!important">怎么补</span>　${tx(w.advice)}</p>
      ${w.items?.length ? `<p class="hint" style="margin:0">相关错题：${w.items.map(n => esc(state.items.find(x => x.id === r.ids?.[n-1])?.title || ('#' + n))).join('、')}</p>` : ''}</div>`).join('')}</div>
    ${r.habits?.length ? `<p class="plabel">做题习惯</p><ul class="pit">${r.habits.map(h => `<li>${tx(h)}</li>`).join('')}</ul>` : ''}
    ${r.plan?.length ? `<p class="plabel">接下来一周</p><ol class="pit">${r.plan.map(h => `<li>${tx(h)}</li>`).join('')}</ol>` : ''}`;
}
async function genReport(){
  if (!getSettings().key) { openSettings(); return; }
  const items = state.items.slice(0, 80);
  const list = items.map((it, i) => `${i+1}. 【${it.mastered ? '已掌握' : '未掌握'}】${it.title}｜章节：${it.topic || ''}｜知识点：${(it.knowledgePoints || []).join('、')}｜错因：${it.errorType}｜${it.summary || ''}`).join('\n');
  const prompt = `下面是一名${$('#grade').value}学生数学错题本里的 ${items.length} 道错题（编号、是否已掌握、题目名、章节、知识点、错因类型、一句话归纳）：
${list}

请像经验丰富的数学老师一样做学情诊断：合并相近的知识点，找出最薄弱的 3-5 个（未掌握的、反复出错的优先），分析原因，并给出具体可执行的补救建议。
只输出 JSON，不要其他文字：
{"overview":"2-3句整体判断","weakPoints":[{"name":"知识点名称（简短）","level":"严重/中等/轻微","items":[相关错题编号],"why":"为什么会错，结合错因说明（1-2句）","advice":"怎么补，具体到练什么、怎么练（1-2句）"}],"habits":["做题习惯上的问题，没有就空数组"],"plan":["接下来一周每天能做的具体练习安排，3-5条"]}
数学式用 $ 包裹的 LaTeX，JSON 中反斜杠写成两个。`;
  weak.busy = true; renderWeak();
  try {
    const r = parseJSON(await callLLM(prompt, null));
    if (!r || !Array.isArray(r.weakPoints)) throw { code:'invalid_json' };
    r.order = items.map((_, i) => i + 1); r.ids = items.map(i => i.id);
    r.count = state.items.length; r.createdAt = Date.now();
    lsSet('cuoti-report-' + rk(), JSON.stringify(r));
  } catch (err) { weak.busy = false; renderWeak(); $('#wstatus').textContent = errText(err); $('#wstatus').classList.add('err'); return; }
  weak.busy = false; renderWeak();
}
async function genDrill(){
  const pts = [...document.querySelectorAll('.kp:checked')].map(c => c.value);
  if (!pts.length) { $('#dstatus').textContent = '先勾选至少一个知识点'; $('#dstatus').classList.add('err'); return; }
  if (!getSettings().key) { openSettings(); return; }
  const per = +$('#perKp').value;
  const ctx = pts.map(p => {
    const rel = state.items.filter(i => (i.knowledgePoints || []).includes(p) || i.topic === p).slice(0, 4);
    return `- ${p}${rel.length ? '（学生在这类题上的问题：' + rel.map(i => `${i.errorType}，${i.summary}`).join('；') + '）' : ''}`;
  }).join('\n');
  const prompt = `为一名${$('#grade').value}学生出一套数学专项巩固卷。针对以下薄弱知识点，每个知识点出 ${per} 道题，由易到难，前面是“基础”、后面是“提高”，题型贴近国内课本和考试，要能针对学生的错因。${gradeRule()}
薄弱知识点：
${ctx}

每道题都要自己完整验算，保证题目条件自洽、答案正确。
只输出 JSON，不要其他文字：
{"title":"巩固卷标题（不超过14字）","questions":[{"kp":"所属知识点（用上面的名称）","level":"基础/提高","question":"题目","answer":"答案","solution":"简要解析（2-4句）","figure":null}]}
数学式用 $ 包裹的 LaTeX，JSON 中反斜杠写成两个。
需要看图才能做的题（几何、坐标系、函数图像、数轴、统计图）必须给 figure；巩固题不要出必须看插图（人物、车辆、风景等）才能做的题，改成用文字说清楚条件，图要和题目条件完全一致；不需要图的题 figure 写 null。
${FIG_SPEC}`;
  weak.drillBusy = true; renderWeak(); $('#dstatus').textContent = '';
  try {
    const d = parseJSON(await callLLM(prompt, null));
    if (!d || !Array.isArray(d.questions) || !d.questions.length) throw { code:'invalid_json' };
    d.createdAt = Date.now(); d.kps = pts;
    lsSet('cuoti-drill-' + rk(), JSON.stringify(d));
    weak.drillBusy = false; renderWeak();
    $('#dstatus').textContent = `已生成 ${d.questions.length} 道题，可以点“去打印”。`;
  } catch (err) { weak.drillBusy = false; renderWeak(); $('#dstatus').textContent = errText(err); $('#dstatus').classList.add('err'); }
}
$('#weakBody').addEventListener('click', e => {
  if (e.target.closest('#genRep')) genReport();
  if (e.target.closest('#genDrill')) genDrill();
  if (e.target.closest('#goDrillPrint')) { printSrc = 'drill'; setView('print'); }
});

/* ---------- 孩子（多账号） ---------- */
function renderProfileBtn(){
  $('#kids').innerHTML = profiles.map(p => `<button class="kid" data-pid="${p.id}" aria-pressed="${p.id === curPid}" title="切换到${esc(p.name)}"><span class="pdot">${esc(p.name.slice(0,1))}</span>${esc(p.name)}<small>${esc(p.grade)}</small></button>`).join('')
    + `<button class="kid edit" id="profBtn" title="添加或编辑孩子" aria-label="添加或编辑孩子"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
}
$('#kids').addEventListener('click', e => {
  const k = e.target.closest('[data-pid]');
  if (k) { if (k.dataset.pid !== curPid) switchProfile(k.dataset.pid); return; }
  if (e.target.closest('#profBtn')) { profDel = null; $('#profStatus').textContent = ''; renderProfDlg(); profDlg.showModal ? profDlg.showModal() : profDlg.setAttribute('open',''); }
});
const profDlg = $('#profDlg'); let profDel = null;
function renderProfDlg(){
  const gradeOpts = $('#grade').innerHTML;
  $('#profList').innerHTML = profiles.map(p => {
    const n = state.all.filter(i => i.profileId === p.id).length, cur = p.id === curPid;
    return `<div class="prow ${cur ? 'cur' : ''}" data-id="${p.id}">
      <input type="text" data-k="name" value="${esc(p.name)}" aria-label="名字" maxlength="12">
      <select data-k="grade" aria-label="年级">${gradeOpts}</select>
      <span class="hint" style="margin:0;white-space:nowrap">${n} 道</span>
      ${cur ? '<span class="chip ok">当前</span>' : `<button class="btn sm blue" data-act="use">切换</button>`}
      ${profiles.length > 1 ? (profDel === p.id
        ? `<span class="confirm">删除 ${esc(p.name)} 和 ${n} 道错题？<button class="btn sm primary" data-act="del">删除</button><button class="btn sm" data-act="nodel">保留</button></span>`
        : `<button class="btn sm ghost" data-act="askdel">删除</button>`) : ''}
    </div>`;
  }).join('');
  profiles.forEach(p => { const sel = $('#profList').querySelector(`[data-id="${p.id}"] select`); if (sel) sel.value = p.grade; });
}
function switchProfile(id){
  if (exam.running || exam.detecting) { alertProf('正在分析试卷，等完成后再切换。'); setEStatus('正在分析试卷，等完成后再切换孩子。', true); return false; }
  curPid = id; saveProfiles(); sortItems();
  state.printSel = null; state.open.clear(); state.filter = { topic:'全部', type:'全部', status:'全部' };
  state.current = null; state.saved = false; exam.found = []; exam.pages = [];
  syncGrade(); renderProfileBtn(); renderResult(); renderExamPages(); renderBook(); setView(state.view);
  return true;
}
function renderSubj(){
  $('#subjs').innerHTML = SUBJECTS.map(sj => { const n = state.all.filter(i => i.profileId === curPid && subjOf(i) === sj).length;
    return `<button class="subj" data-subj="${sj}" aria-pressed="${sj === curSubj}">${sj}${n ? `<small>${n}</small>` : ''}</button>`; }).join('');
  document.title = '错题本' + (curSubj === '其他' ? '' : ' · ' + curSubj);
}
function switchSubject(sj){
  if (sj === curSubj) return;
  if (exam.running || exam.detecting) { setEStatus('正在识别或分析，等完成后再切换科目。', true); return; }
  curSubj = sj; lsSet('cuoti-subject', sj); sortItems();
  state.printSel = null; state.open.clear(); state.filter = { topic:'全部', type:'全部', status:'全部' };
  state.current = null; state.saved = false; exam.found = []; exam.pages = [];
  renderSubj(); renderResult(); renderExamPages(); renderBook(); setView(state.view);
}
$('#subjs').addEventListener('click', e => { const b = e.target.closest('[data-subj]'); if (b) switchSubject(b.dataset.subj); });
function alertProf(m){ $('#profStatus').textContent = m; }

document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
$('#profAdd').addEventListener('click', () => {
  profiles.push({ id: 'p' + uid(), name: `孩子 ${profiles.length + 1}`, grade: curProfile().grade, gradeYear: schoolYear() });
  saveProfiles(); renderProfDlg(); renderProfileBtn();
  const last = $('#profList').lastElementChild?.querySelector('input'); if (last) { last.focus(); last.select(); }
});
$('#profList').addEventListener('change', e => {
  const row = e.target.closest('.prow'), p = profiles.find(x => x.id === row?.dataset.id); if (!p) return;
  if (e.target.dataset.k === 'name') p.name = e.target.value.trim() || p.name;
  if (e.target.dataset.k === 'grade') setProfGrade(p, e.target.value);
  saveProfiles(); renderProfileBtn(); if (p.id === curPid) syncGrade();
});
$('#profList').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('.prow').dataset.id, act = b.dataset.act;
  if (act === 'use') { if (switchProfile(id)) profDlg.close(); }
  if (act === 'askdel') { profDel = id; renderProfDlg(); }
  if (act === 'nodel') { profDel = null; renderProfDlg(); }
  if (act === 'del') {
    addTomb('items', state.all.filter(i => i.profileId === id).map(i => i.id)); addTomb('profiles', [id]);
    for (const it of state.all.filter(i => i.profileId === id)) { if (idbOK) await idb.del(it.id).catch(() => {}); }
    state.all = state.all.filter(i => i.profileId !== id);
    profiles = profiles.filter(p => p.id !== id);
    try { for (const sj of SUBJECTS) { localStorage.removeItem('cuoti-report-' + rk(id, sj)); localStorage.removeItem('cuoti-drill-' + rk(id, sj)); } } catch {}
    profDel = null;
    if (curPid === id) switchProfile(profiles[0].id); else saveProfiles();
    renderProfDlg(); renderProfileBtn(); afterChange();
  }
});

/* ---------- 手写题目转文字 ---------- */
const OCR = `把图片里的数学题目准确转写成文字。题目可能是手写的，也可能是印刷的。
要求：
- 只转写题目本身（含题号、小问、选项），不要转写学生的作答和批改痕迹。
- 数学式用 $...$ 包裹的 LaTeX，例如 $\\frac{1}{2}$、$x^2$、$\\sqrt{3}$。
- 保留原来的换行：每个小问、每个选项各占一行。
- 有图形的，用“【图：一句话描述图形的关键信息】”代替。
- 字迹看不清的地方写“[?]”，不要猜。
- 不要解题，不要任何解释，直接输出转写结果。`;
let prevTimer = null;
function renderQPrev(){ const v = $('#qtext').value.trim(); const el = $('#qprev'); el.hidden = !v; el.innerHTML = tx(v); typeset(el); }
$('#qtext').addEventListener('input', () => { clearTimeout(prevTimer); prevTimer = setTimeout(renderQPrev, 500); });
$('#ocr').addEventListener('click', async () => {
  if (!state.img) { setStatus('先在上面上传题目照片（手写的也可以），再点识别。', true); return; }
  if (!getSettings().key) { setStatus(errText({ code:'nokey' }), true); openSettings(); return; }
  const b = $('#ocr'); b.disabled = true; b.textContent = '识别中…'; setStatus('');
  try {
    let t = await callLLM(OCR, scale(state.img, 1600).toDataURL('image/jpeg', .85), { think: 'disabled' });
    t = t.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    $('#qtext').value = t; renderQPrev();
    setStatus('已转成文字，请对照照片核对，有错直接在框里改。' + (t.includes('[?]') ? '标了 [?] 的地方没看清。' : ''));
  } catch (err) { setStatus(errText(err), true); }
  finally { b.disabled = false; b.textContent = '把照片转成文字'; }
});

/* ---------- GitHub 私有仓库备份 ---------- */
const GH_DIR = 'cuotiben';
function ghCfg(){ try { return { repo: '', token: '', auto: true, last: 0, lastErr: '', ...JSON.parse(lsGet('cuoti-gh') || '{}') }; } catch { return { repo: '', token: '', auto: true, last: 0, lastErr: '' }; } }
function ghSave(patch){ const c = { ...ghCfg(), ...patch }; lsSet('cuoti-gh', JSON.stringify(c)); renderGhStatus(); return c; }
async function gh(path, opt = {}, cfg = ghCfg()){
  let r;
  try {
    r = await fetch('https://api.github.com' + path, { cache: 'no-store', method: opt.method || 'GET', body: opt.body ? JSON.stringify(opt.body) : undefined,
      headers: { 'Authorization': 'Bearer ' + cfg.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch (e) { throw { code: 'gh', message: '连不上 GitHub（' + e.message + '），请检查网络' }; }
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message || ''; } catch {}
    const tip = r.status === 401 ? 'Token 无效或已过期，请重新生成' : r.status === 404 ? '找不到仓库，或 Token 没有这个仓库的权限（仓库名要写成 用户名/仓库名）'
      : r.status === 403 ? 'Token 权限不够，需要 Contents 的 Read and write 权限' : r.status === 409 ? '仓库是空的，请在创建仓库时勾选 Add a README file，或先随便上传一个文件' : m;
    throw { code: 'gh', status: r.status, message: tip };
  }
  return r.status === 204 ? null : r.json();
}
const enc = new TextEncoder();
async function gitSha(str){
  const body = enc.encode(str), head = enc.encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length); all.set(head); all.set(body, head.length);
  const d = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function decodeB64(s){ const bin = atob(String(s).replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); }
async function pool(list, n, fn){ const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; }
/* 删除记录：删掉的错题和孩子记下来，同步时只删这些，别的设备上的数据不会被误删 */
function getTomb(){ try { return { items: {}, profiles: {}, ...JSON.parse(lsGet('cuoti-deleted') || '{}') }; } catch { return { items: {}, profiles: {} }; } }
function addTomb(kind, ids){ const t = getTomb(); for (const id of ids) t[kind][id] = Date.now(); lsSet('cuoti-deleted', JSON.stringify(t)); }
const settingsForBackup = () => { const s = getSettings(); return { url: s.url, key: s.key, model: s.model, think: s.think }; };
function applySettingsIfEmpty(s){ if (!s || !s.key) return false; const cur = getSettings(); if (cur.key) return false; saveSettings({ ...cur, ...s }); return true; }
function localMeta(){
  const reports = {}, drills = {};
  for (const p of profiles) {
    for (const sj of SUBJECTS) { const k = rk(p.id, sj);
      try { const r = lsGet('cuoti-report-' + k); if (r) reports[k] = JSON.parse(r); } catch {}
      try { const d = lsGet('cuoti-drill-' + k); if (d) drills[k] = JSON.parse(d); } catch {} }
  }
  return { app: 'cuotiben', version: 3, profiles, reports, drills, deleted: getTomb(), settings: settingsForBackup() };
}
async function ghOpen(cfg){
  if (!cfg.repo || !cfg.token) throw { code: 'gh', message: '先填写备份仓库和 Token' };
  const r = cfg.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  const repo = await gh(`/repos/${r}`, {}, cfg);
  if (!repo.private) throw { code: 'gh', message: `仓库 ${r} 是公开的。备份里有孩子的名字、错题、照片和 API Key，请把它改成 Private（仓库 Settings → 最下面 Change visibility）后再同步` };
  const br = repo.default_branch;
  const ref = await gh(`/repos/${r}/git/ref/heads/${br}`, {}, cfg);
  const commit = await gh(`/repos/${r}/git/commits/${ref.object.sha}`, {}, cfg);
  const tree = await gh(`/repos/${r}/git/trees/${commit.tree.sha}?recursive=1`, {}, cfg);
  const remote = {}; for (const t of tree.tree) if (t.type === 'blob' && t.path.startsWith(GH_DIR + '/')) remote[t.path] = t.sha;
  return { r, br, ref, commit, remote };
}
const itemPath = id => `${GH_DIR}/items/${id}.json`;
const stamp = it => it.updatedAt || it.createdAt || 0;
/* 双向同步：先把云端的合并进来（不会用空数据覆盖云端），再把本机的新内容传上去 */
async function ghSyncOnce(cfg){
  const { r, br, ref, commit, remote } = await ghOpen(cfg);
  const read = async p => JSON.parse(decodeB64((await gh(`/repos/${r}/git/blobs/${remote[p]}`, {}, cfg)).content));
  const metaPath = `${GH_DIR}/meta.json`;
  const meta = remote[metaPath] ? await read(metaPath) : null;
  let pulled = 0, dropped = 0, gotSettings = false;
  if (meta) {
    // 删除记录合并，并在本机执行
    const t = getTomb(), md = meta.deleted || {};
    for (const k of ['items', 'profiles']) for (const [id, ts] of Object.entries(md[k] || {})) if (!t[k][id]) t[k][id] = ts;
    lsSet('cuoti-deleted', JSON.stringify(t));
    for (const id of Object.keys(t.items)) if (state.all.some(i => i.id === id)) { if (idbOK) await idb.del(id).catch(() => {}); state.all = state.all.filter(i => i.id !== id); dropped++; }
    // 新设备上自动建的空“孩子 1”，换成云端的孩子
    if (meta.profiles?.length && profiles.length === 1 && /^孩子 \d+$/.test(profiles[0].name) && !state.all.some(i => i.profileId === profiles[0].id) && !meta.profiles.some(p => p.id === profiles[0].id)) { profiles = []; curPid = meta.profiles[0].id; }
    for (const p of (meta.profiles || [])) if (p?.id && !t.profiles[p.id] && !profiles.some(x => x.id === p.id)) { profiles.push({ id: p.id, name: p.name || '孩子', grade: p.grade || '初二', gradeYear: p.gradeYear || schoolYear() }); pulled++; }
    if (profiles.length > 1) profiles = profiles.filter(p => !t.profiles[p.id]);
    if (!profiles.length) profiles = [{ id: 'p' + uid(), name: '孩子 1', grade: '初二' }];
    if (!profiles.some(p => p.id === curPid)) curPid = profiles[0].id;
    for (const [kind, key] of [['reports', 'cuoti-report-'], ['drills', 'cuoti-drill-']]) for (const [pid, v] of Object.entries(meta[kind] || {})) {
      let loc = null; try { loc = JSON.parse(lsGet(key + pid) || 'null'); } catch {}
      if (!loc || (v?.createdAt || 0) > (loc.createdAt || 0)) lsSet(key + pid, JSON.stringify(v));
    }
    gotSettings = applySettingsIfEmpty(meta.settings);
    saveProfiles();
  }
  // 错题：云端有、本机没有的拉下来；两边都有但不一样的，保留较新的那份
  const tomb = getTomb().items, push = new Set();
  const remoteIds = Object.keys(remote).filter(p => p.startsWith(`${GH_DIR}/items/`)).map(p => p.slice(GH_DIR.length + 7, -5));
  const need = [];
  for (const id of remoteIds) { if (tomb[id]) continue; const loc = state.all.find(i => i.id === id); if (!loc) need.push(id); else if (remote[itemPath(id)] !== await gitSha(JSON.stringify(loc))) need.push(id); }
  await pool(need, 4, async id => {
    const it = await read(itemPath(id)); if (!it?.id || !it.question) return;
    if (!profiles.some(p => p.id === it.profileId)) it.profileId = curPid;
    const k = state.all.findIndex(i => i.id === id);
    if (k < 0) { state.all.push(it); if (idbOK) await idb.put(it); pulled++; }
    else if (stamp(it) > stamp(state.all[k])) { state.all[k] = it; if (idbOK) await idb.put(it); pulled++; }
  });
  // 上传：本机比云端新的错题、合并后的 meta；只删除有删除记录的
  const files = { [metaPath]: JSON.stringify({ ...localMeta(), updatedAt: Date.now() }, null, 1) };
  for (const it of state.all) files[itemPath(it.id)] = JSON.stringify(it);
  const changed = [];
  for (const [path, content] of Object.entries(files)) {
    if (path === metaPath) { const m0 = JSON.stringify({ ...localMeta(), updatedAt: meta?.updatedAt }, null, 1); if (!meta || m0 !== JSON.stringify(meta, null, 1)) changed.push(path); continue; }
    if (remote[path] !== await gitSha(content)) changed.push(path);
  }
  const removed = remoteIds.filter(id => tomb[id]).map(itemPath);
  sortItems(); syncGrade(); renderProfileBtn(); renderBook(); if (state.view === 'print') renderPrint(); if (state.view === 'weak') renderWeak(); refreshKeyBar();
  const note = [pulled ? `从云端拉下 ${pulled} 项` : '', dropped ? `按其他设备的删除记录删掉 ${dropped} 道` : ''].filter(Boolean).join('，') + (gotSettings ? `${pulled ? '，' : ''}已恢复 API Key 和模型设置` : '');
  if (!changed.length && !removed.length) return note ? `同步完成：${note}` : '已是最新';
  const entries = await pool(changed, 4, async path => ({ path, mode: '100644', type: 'blob', sha: (await gh(`/repos/${r}/git/blobs`, { method: 'POST', body: { content: files[path], encoding: 'utf-8' } }, cfg)).sha }));
  for (const path of removed) entries.push({ path, mode: '100644', type: 'blob', sha: null });
  const tree = await gh(`/repos/${r}/git/trees`, { method: 'POST', body: { base_tree: commit.tree.sha, tree: entries } }, cfg);
  const c = await gh(`/repos/${r}/git/commits`, { method: 'POST', body: { message: `错题本同步 ${new Date().toLocaleString('zh-CN')}：${profiles.length} 个孩子，${state.all.length} 道错题`, tree: tree.sha, parents: [ref.object.sha] } }, cfg);
  await gh(`/repos/${r}/git/refs/heads/${br}`, { method: 'PATCH', body: { sha: c.sha } }, cfg);
  const up = changed.filter(p => p !== metaPath).length;
  return `同步完成：${[note, up ? `上传 ${up} 道错题` : '', removed.length ? `云端删除 ${removed.length} 道` : ''].filter(Boolean).join('，') || '设置已更新'}`;
}
let ghBusy = false, ghTimer = null;
async function ghBackup(manual){
  const cfg = ghCfg();
  if (ghBusy) return;
  if (!cfg.repo || !cfg.token) { if (manual) throw { code: 'gh', message: '先填写备份仓库和 Token' }; return; }
  ghBusy = true; renderGhStatus('正在同步…');
  try {
    // 仓库刚被别的设备或背单词网页更新过时会冲突（not a fast forward），稍等重读一次再提交
    for (let attempt = 0; ; attempt++) {
      try { const msg = await ghSyncOnce(cfg); ghSave({ last: Date.now(), lastErr: '' }); return msg; }
      catch (err) { if (attempt < 3 && err && (err.status === 422 || err.status === 409)) { renderGhStatus('仓库刚有更新，重新同步中…'); await new Promise(ok => setTimeout(ok, 1500 * (attempt + 1))); continue; } throw err; }
    }
  } catch (err) {
    ghSave({ lastErr: err.message || String(err) });
    if (manual) throw err;
  } finally { ghBusy = false; renderGhStatus(); }
}
function scheduleGhBackup(){
  const cfg = ghCfg(); if (!cfg.auto || !cfg.repo || !cfg.token) return;
  clearTimeout(ghTimer); ghTimer = setTimeout(() => ghBackup(false), 60000);
}
function renderGhStatus(msg){
  const el = $('#ghStatus'); if (!el) return;
  const c = ghCfg();
  el.classList.toggle('err', !msg && !!c.lastErr);
  el.textContent = msg || (c.lastErr ? '上次同步失败：' + c.lastErr : c.last ? `上次同步：${new Date(c.last).toLocaleString('zh-CN')}` : (c.repo ? '还没有同步过' : ''));
  $('#openSet').classList.toggle('warn', !!c.lastErr);
}
const ghForm = () => ({ repo: $('#ghRepo').value.trim(), token: $('#ghToken').value.trim(), auto: $('#ghAuto').checked });
['#ghRepo','#ghToken'].forEach(s => $(s).addEventListener('change', () => ghSave(ghForm())));
$('#ghAuto').addEventListener('change', () => ghSave(ghForm()));
$('#ghNow').addEventListener('click', async () => {
  ghSave(ghForm()); const b = $('#ghNow'); b.disabled = true;
  try { renderGhStatus(await ghBackup(true)); const s = getSettings(); $('#sKey').value = s.key; $('#sModel').value = s.model; $('#sUrl').value = s.url; $('#sThink').value = s.think; }
  catch (err) { $('#ghStatus').textContent = '同步失败：' + (err.message || err); $('#ghStatus').classList.add('err'); }
  b.disabled = false;
});

function alertBar(msg){ const d = document.createElement('div'); d.className = 'setbar'; d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:50;max-width:600px;margin:0 auto;box-shadow:0 4px 18px rgba(0,0,0,.15)';
  d.innerHTML = `<span>${esc(msg)}</span><button class="btn sm" type="button">知道了</button>`; d.querySelector('button').onclick = () => d.remove(); document.body.append(d); }
['#upIn','#upOut'].forEach(sel => $(sel).addEventListener('change', saveUsagePrice));
$('#upReset').addEventListener('click', () => { const b = $('#upReset'); if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = '确定清零？'; setTimeout(() => { b.dataset.armed = ''; b.textContent = '清零'; }, 3000); return; }
  const g = getUsage(); g.days = {}; lsSet('cuoti-usage', JSON.stringify(g)); b.dataset.armed = ''; b.textContent = '清零'; renderUsage(); });
/* ---------- boot ---------- */
(async () => {
  syncGrade(); renderProfileBtn(); setEMode(exam.mode);
  refreshKeyBar(); renderGhStatus();
  if (promoted.length) setTimeout(() => alertBar('新学年到了：' + promoted.join('，') + '。年级不对的话，点顶部的「+」修改。'), 300);
  renderResult();
  await store.load();
  renderBook();
  { const nd = state.items.filter(isDue).length, k = 'cuoti-duetip-' + curPid;
    if (nd && lsGet(k) !== new Date().toDateString()) { lsSet(k, new Date().toDateString()); setTimeout(() => alertBar(`${curProfile().name} 有 ${nd} 道已掌握的错题该复习了。去「打印」页点「该复习的 ${nd} 道」打出来做一遍。`), 900); } }
  { const g = ghCfg(); if (g.auto && g.repo && g.token && Date.now() - (g.last || 0) > 864e5) setTimeout(() => ghBackup(false), 5000); }
  const h = (location.hash || '').slice(1); setView(VIEWS.includes(h) ? h : 'exam');
})();
})();
