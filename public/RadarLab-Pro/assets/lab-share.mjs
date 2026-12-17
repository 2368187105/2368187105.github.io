import {icpExample, icpStep} from './algorithms.mjs';

const $ = id => document.getElementById(id);
const KEY = 'radarlab-pro-teaching-records-v1';
const MAX_STEPS = 100;
const labs = {
  range:   ['rangeResult', 'rangeDistance', 'rangeBandwidth'],
  doppler: ['dopplerResult', 'dopplerVelocity'],
  aoa:     ['hubAoaOut', 'hubAngle', 'hubSpacing'],
  cfar:    ['hubCfarOut', 'hubPfa', 'hubAmp'],
  ego:     ['egoResult', 'egoVx', 'egoVy', 'egoNoise', 'egoDynamic', 'egoGeometry'],
  icp:     ['icpResult', 'icpScene', 'icpGate'],
};
const fields = lab => labs[lab].slice(1).map($);
// On the home screen showLab has not run yet. Use its default experiment.
const current = () => document.querySelector('.lab-nav [aria-current]')?.dataset.lab ?? 'range';
const route = ({lab, args, steps}) => '#teaching/' + lab + '?cfg=' + ['v1', ...args, ...steps].join(',');

function checked(field, raw) {
  if (field.tagName === 'SELECT') {
    if ([...field.options].some(o => o.value === raw)) return raw;
  } else if (/^-?\d{1,2}(\.\d{1,2})?$/.test(raw)) {
    const copy = field.cloneNode();
    copy.value = raw;
    if (copy.validity.valid && +copy.value === +raw) return String(+raw);
  }
  throw Error('请检查各项输入的范围和步长。');
}

function read(lab) {
  const args = fields(lab).map(f => checked(f, f.tagName === 'SELECT' ? f.value : String(f.valueAsNumber)));
  // The gate can change at every step. The current value alone cannot recreate the fit.
  const steps = lab === 'icp' ? [...$('icpHistory').rows].reverse().map(row => row.dataset.gate) : [];
  if (steps.length > MAX_STEPS) throw Error('仅支持保存或复制 100 轮以内的 ICP 实验。');
  return {lab, args, steps};
}

function parse(text) {
  if (typeof text !== 'string' || text.length > 2400) throw Error('请粘贴一条完整的实验记录。');
  const parts = text.match(/#teaching\/[a-z]+\?cfg=\S+/g);
  if (parts?.length !== 1 || parts[0].length > 800) throw Error('请粘贴一条实验记录、复现码或链接。');
  const match = /^#teaching\/([a-z]+)\?cfg=v1,([a-z0-9,.-]+)$/.exec(parts[0]);
  if (!match || !Object.hasOwn(labs, match[1])) throw Error('无法识别实验类型或版本。');
  const lab = match[1], values = match[2].split(','), inputs = fields(lab);
  if (values.length < inputs.length || values.length > inputs.length + (lab === 'icp' ? MAX_STEPS : 0)) {
    throw Error('参数数量不符或 ICP 轮数超限。');
  }
  const args = inputs.map((f, i) => checked(f, values[i]));
  const steps = values.slice(inputs.length).map(x => checked($('icpGate'), x));
  if (steps.length) {
    let {source, target} = icpExample(args[0] === 'corridor');
    try {
      for (const gate of steps) source = icpStep(source, target, +gate).points;
    } catch {
      throw Error('有一轮 ICP 匹配不足三对，无法复现。');
    }
  }
  return {lab, args, steps};
}

function describe({lab, args: [a, b, noise, dynamic, geometry], steps}) {
  switch (lab) {
    case 'range': return '距离 ' + a + ' m · 带宽 ' + b + ' GHz';
    case 'doppler': return '径向速度 ' + a + ' m/s';
    case 'aoa': return '角度 ' + a + '° · 阵元间距 ' + b + ' λ';
    case 'cfar': return 'log₁₀(Pfa) = ' + a + ' · 待测单元功率 ' + b;
    case 'ego': return '速度 (' + a + ', ' + b + ') m/s · 噪声 ' + noise + ' m/s · 动态点 ' + dynamic
      + ' · ' + ({wide:'宽视场', narrow:'窄视场', line:'全部 0°'})[geometry];
    case 'icp': return (a === 'room' ? '房间' : '重复走廊') + ' · 门限 ' + b + ' m · ' + steps.length + ' 轮';
  }
}

function run({lab, args, steps}) {
  const inputs = fields(lab);
  const set = (f, value) => {
    f.value = value;
    f.dispatchEvent(new Event(f.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
  };
  if (lab === 'icp') {
    set(inputs[0], args[0]); // scene change resets the transform and history
    for (const gate of steps) {
      set(inputs[1], gate);
      $('icpStep').click();
    }
    set(inputs[1], args[1]);
  } else {
    inputs.forEach((f, i) => { f.value = args[i]; });
    if (lab === 'ego') $('egoRun').click();
    else set(inputs[0], args[0]);
  }
}

export function setupLabShare() {
  const teaching = $('teaching');
  if (!teaching || $('labShare')) return;
  const box = document.createElement('div');
  box.id = 'labShare';
  box.innerHTML = [
    '<div class="ls-bar">',
    '<button id="labSave" type="button">保存对照</button>',
    '<button id="labCopy" type="button">复制实验</button>',
    '<button id="labToggle" type="button" aria-controls="labRecords" aria-expanded="false">恢复与对照</button>',
    '</div>',
    '<div id="labStatus" role="status"></div>',
    '<div id="labRecords" hidden>',
    '<div class="ls-import"><textarea id="labPaste" rows="2" maxlength="2401" placeholder="粘贴同学分享的实验文本或复现码" aria-label="实验分享文本或复现码"></textarea>',
    '<button id="labRestore" type="button">恢复实验</button></div>',
    '<div id="labComparison"></div>',
    '<div class="ls-note">每项实验仅在本浏览器保留最近 5 组。复制内容包括合成实验的参数、结果与复现码。</div>',
    '</div>',
  ].join('');
  teaching.querySelector('.lab-nav').after(box);
  const panel = $('labRecords'), status = $('labStatus'), paste = $('labPaste');
  let records = [], running = false, egoDirty = false;
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(data)) {
      for (const row of data.slice(0, 30)) {
        try {
          if (typeof row.out !== 'string' || row.out.length > 500 || !Number.isFinite(row.time)) continue;
          records.push({...parse(row.code), out:row.out, time:row.time});
        } catch { /* Ignore a malformed entry without losing the others. */ }
      }
    }
  } catch { /* A browser can block local storage on file URLs. */ }

  function write() {
    const data = records.map(row => ({code:route(row), time:row.time, out:row.out}));
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }
  function show(text = '', error = false) {
    status.textContent = text;
    status.classList.toggle('ls-warning', error);
  }
  function recordRow(title, settings, result, saved) {
    const el = document.createElement('div');
    el.className = 'ls-row';
    const caption = document.createElement('strong'), content = document.createElement('div');
    caption.textContent = title;
    const label = document.createElement('b');
    label.textContent = settings;
    content.append(label, document.createTextNode(result));
    el.append(caption, content);
    if (saved) {
      const actions = document.createElement('div');
      actions.className = 'ls-actions';
      const button = (name, fn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = name; b.onclick = fn;
        actions.append(b);
      };
      button('恢复', () => { clearRoute(); apply(saved); });
      button('删除', () => {
        records = records.filter(row => row !== saved);
        const ok = write();
        show(ok ? '已删除这条记录。' : '浏览器阻止了写入，仅本次打开期间删除。', !ok);
        render();
      });
      el.append(actions);
    }
    $('labComparison').append(el);
  }
  function render() {
    const lab = current(), saved = records.filter(row => row.lab === lab);
    $('labToggle').textContent = '恢复与对照' + (saved.length ? ' (' + saved.length + ')' : '');
    if (panel.hidden) return;
    $('labComparison').replaceChildren();
    try {
      const row = read(lab), dirty = lab === 'ego' && egoDirty;
      recordRow('当前', describe(row), dirty ? '请重新估计以更新结果。' : $(labs[lab][0]).textContent);
    } catch (e) { recordRow('当前', e.message, ''); }
    for (const row of saved) {
      const time = new Date(row.time).toLocaleString('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
      recordRow(time, describe(row), row.out, row);
    }
  }
  function openPanel(open) {
    panel.hidden = !open;
    $('labToggle').setAttribute('aria-expanded', String(open));
    render();
  }
  function snapshot() {
    const row = read(current());
    if (row.lab === 'ego') $('egoRun').click();
    row.out = $(labs[row.lab][0]).textContent;
    row.time = Date.now();
    return row;
  }
  $('labToggle').onclick = () => { show(); openPanel(panel.hidden); };
  $('labSave').onclick = () => {
    try {
      const row = snapshot();
      const remaining = records.filter(old => old.lab === row.lab && route(old) !== route(row));
      records = [row, ...remaining.slice(0, 4), ...records.filter(old => old.lab !== row.lab)];
      const ok = write();
      show(ok ? (panel.hidden ? '已保存。打开「恢复与对照」查看。' : '已保存到对照记录。') : '浏览器阻止了写入，记录仅保留到本页关闭。', !ok);
      render();
    } catch (e) { show(e.message, true); }
  };
  $('labCopy').onclick = async () => {
    let row;
    try { row = snapshot(); } catch (e) { show(e.message, true); return; }
    const title = teaching.querySelector('.lab-nav [aria-current]').textContent;
    const shareURL = /^https?:$/.test(location.protocol) && !['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    const prefix = shareURL ? location.origin + location.pathname : 'RadarLab';
    const text = [title + ' · 合成实验', describe(row), row.out, prefix + route(row)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      show('已复制。将文本粘贴到同版「恢复与对照」即可复现。');
    } catch {
      openPanel(true);
      paste.value = text;
      paste.select();
      show('浏览器限制剪贴板，请手动复制已选中的文本。');
    }
  };

  function apply(row) {
    running = true;
    try { run(row); }
    finally { running = false; }
    paste.value = '';
    show('已恢复参数并重新计算。');
    render();
  }
  $('labRestore').onclick = () => {
    try {
      const row = parse(paste.value);
      if (current() !== row.lab) location.hash = route(row);
      else { clearRoute(); apply(row); }
    } catch (e) { show(e.message, true); }
  };
  function clearRoute() {
    if (/^#teaching\/[a-z]+\?cfg=/.test(location.hash)) {
      history.replaceState(history.state, '', location.hash.split('?')[0]);
    }
  }
  function load() {
    show();
    if (location.hash.startsWith('#teaching/') && location.hash.includes('?cfg=')) {
      try { apply(parse(location.hash)); }
      catch (e) { show(e.message, true); }
    }
    render();
  }
  function changed(e) {
    const target = e.target;
    if (!target.closest('.lab-controls') && !['icpReset','icpStep'].includes(target.id)) return;
    if (target.id === 'egoRun') egoDirty = false;
    else if (target.id.startsWith('ego') && e.type !== 'click') egoDirty = true;
    if (running || (e.type === 'click' && target.tagName !== 'BUTTON')) return;
    clearRoute();
    show();
    render();
  }
  for (const type of ['input','change','click']) teaching.addEventListener(type, changed);
  window.addEventListener('hashchange', load);
  load();
}
