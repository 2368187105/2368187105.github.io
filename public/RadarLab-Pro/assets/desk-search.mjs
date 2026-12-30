// Search runs on the device. Rebuild the static entries with scripts/build-radarlab-pro-index.py.
import {labRows} from './virtual-labs.mjs?v=2';
import {latestFeed} from './feed.mjs';

function appendPreprints(index, papers) {
  const key = name => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const urlKey = url => url.replace(/\/$/, '').replace(/(arxiv\.org\/abs\/.+)v\d+$/i,'$1');
  const known = index.rows.filter(r => r.kind === 'paper');
  const names = new Set(known.map(r => key(r.title)));
  const urls = new Set(known.map(r => urlKey(r.href)));
  const extra = [];
  for (const p of papers) {
    if (!p.title || !p.url || names.has(key(p.title)) || urls.has(urlKey(p.url))) continue;
    const row = {kind:'paper', title:p.title, href:p.url, body:p.summary || '',
      source:'arXiv 预印本 · ' + (p.published || '').slice(0,10),
      tags:[p.research_category,p.category,...(p.authors || [])].filter(Boolean).join(' ')};
    if (!validTarget(row)) continue;
    names.add(key(row.title));
    urls.add(urlKey(row.href));
    extra.push(row);
  }
  index.rows.push(...indexRows(extra).rows);
}
const groups = ['全部', '工具', '计算', '实验', '代码', '公式', '课程', '术语', '论文'];
const labels = {calc:'计算', lab:'实验', code:'代码', section:'课程', lesson:'课程', basic:'课程', term:'术语', paper:'论文'};
const boosts = {calc:31, lab:17, code:10, section:8, lesson:9, basic:3, term:12, paper:0};
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s_·−‐‑–—-]+/g, '');
const el = (tag, cls, value) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (value) e.textContent = value;
  return e;
};
const button = (cls, text, action) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
};
function indexRows(data) {
  const aliases = new Map();
  function group(words) {
    const keys = [...new Set(words.filter(Boolean).map(normalize))];
    for (const key of keys) aliases.set(key, keys);
  }
  for (const r of data) {
    if (r.kind !== 'term') continue;
    const pair = r.title.split('·');
    if (pair.length === 2 && !/[/／]/.test(r.title)) group([...pair, r.source]);
  }
  group(['ICP','迭代最近点','迭代最近邻','Iterative closest point']);
  group(['CFAR','恒虚警','恒虚警检测','恒虚警率检测','Constant false alarm rate']);
  group(['CA-CFAR','单元平均恒虚警检测','单元平均恒虚警']);
  group(['AoA','到达角','DOA','测角','Angle of arrival']);
  group(['Doppler','多普勒','多普勒效应']);
  group(['Range FFT','距离 FFT','距离谱']);
  group(['Doppler FFT','速度 FFT','多普勒 FFT']);
  group(['距离分辨率','测距分辨率','Range resolution']);
  group(['速度分辨率','测速分辨率','Velocity resolution','Doppler resolution']);
  group(['SLAM','同步定位与建图','同时定位与建图','Simultaneous localization and mapping']);
  group(['FMCW','调频连续波','Frequency modulated continuous wave']);
  group(['FFT','快速傅里叶变换','Fast Fourier transform']);
  const rows = data.map(r => {
    const group = r.kind === 'tool' ? '工具' : r.kind === 'section' && /公式|推导/.test(r.tags + r.title) ? '公式' : labels[r.kind];
    return {...r, group, fields:[r.title, r.tags, r.source, r.body].map(normalize)};
  });
  return {rows, aliases};
}

// Match a whole question, not just a word like “雷达”. Reuse the indexed
// destinations so their labels, filters and visit history stay consistent.
function beginnerGuide(subject, aliases, intent) {
  const q = normalize(subject).replace(/^(?:请问|我想知道|想问一下)/,'').replace(/[呢吗呀啊]$/,'');
  const term = q.replace(/^(?:什么是|什么叫做?)/,'').replace(/(?:是什么(?:意思)?|是啥(?:意思)?|啥意思)$/,'');
  if (term !== q) {
    const names = term.replace(/^(?:毫米波)?雷达(?=点云)/,'').split(/[()]/).filter(Boolean);
    const forms = aliases.get(names[0]);
    if (forms && names.every(name => forms.includes(name))) return {topic:names[0], definition:true};
  }

  const start = q.replace(/^我?没有?(?:(?:毫米波)?雷达(?:开发板|硬件|设备|板子)?|开发板|硬件|设备|板子)/,'');
  const noBoard = start !== q && /^(?:也|还)?(?:能|可以|怎么|如何)(?:学习?|入门|做实验)(?:毫米波)?(?:雷达)?$/.test(start);
  if (noBoard || /^(?:零基础|新手)(?:怎么入门|怎么学|从哪[里儿]?开始学?)?$/.test(q) || /^(?:怎么|如何)学习?(?:毫米波)?雷达$/.test(q))
    return {topic:'学习路线', links:['#roadmap','./fmcw/','#teaching/range','./lessons/fmcw.html']};

  if (!intent || intent === '实验') {
    if (/^(?:一个人|一个目标)(?:为什么|怎么)(?:会)?有两(?:个|条)回波$/.test(q))
      return {topic:'多径',links:['./lab/#multipath','./lessons/multipath.html']};
    if (/^(?:毫米波)?雷达(?:怎么|如何)(?:测量|测|检测)呼吸(?:率)?$/.test(q))
      return {topic:'呼吸',links:['./lab/#breath','./lessons/vital.html']};
    if (/^(?:雷达)?(?:怎么|如何)?测(?:量)?(?:方位)?角(?:度)?$/.test(q))
      return {topic:'测角',links:['./lab/#angle','#teaching/aoa','./lessons/aoa.html']};
  }
  const pair = q.replace(/(?:为什么|怎么|怎样)(?:总是|才能|能)?/,'');
  if(/^(实验对比|对比实验|场景差分|双文件对比)$/.test(pair)||/点云/.test(pair)&&/(对比|比较|变化|差异|差分)/.test(pair)&&!/(算法|配准|滤波|聚类|表示)/.test(pair))
    return {topic:'点云对比',links:['#bench/compare','#bench/cloud']};
  if (/^(?:dbscan|点云(?:聚类)?)?(?:两个目标|2个目标|双目标)只剩(?:下)?一簇$/.test(pair))
    return {topic:'DBSCAN', links:['#bench/cloud?lab=pair','#bench/cloud']};
  if (/^(?:fmcw|距离fft|rangefft)?(?:相隔6cm的?|两个目标|2个目标|双目标)(?:分不开|区分不开|分不清|分开|区分|只看到一个峰)$/.test(pair))
    return {topic:'距离分辨率', links:['./lessons/fmcw.html#lab','#overview/range','./lessons/fmcw.html#resolution']};

  const action = q.replace(/(?:毫米波|mmwave)?雷达/,'').replace(/是?(?:怎么|如何|怎样|为什么)(?:才能|能|用|通过)?/,'').replace(/(?:的|原理)$/,'');
  // A script can be indexed by its method alone, e.g. “FMCW 测距代码”.
  if (action === q && intent !== '代码') return;
  const measure = action.replace(/(?:目标|物体|人)的?/,'');
  if (/^(?:fmcw|调频连续波|rangefft|距离fft)?(?:测(?:量|出)?(?:距|距离)|知道有多远|判断距离)$/.test(measure))
    return {topic:'FMCW', links:['#teaching/range','./fmcw/','./lab/#range','./lessons/fmcw.html','./lessons/fmcw.html#overview']};
  if (/^(?:doppler|多普勒|dopplerfft|速度fft)?(?:测(?:量|出)?(?:速|速度|车速)|知道车?有多快)$/.test(measure))
    return {topic:'Doppler', links:['#teaching/doppler','./lab/#speed','./lessons/doppler.html','./lessons/doppler.html#phase']};
  if (/^(?:(?:知道|判断|测出|看出)(?:人|物体|目标|我)(?:在哪[里儿]?|在什么位置|的位置)|定位(?:人|物体|目标))$/.test(action))
    return {topic:'测角', links:['#teaching/range','#teaching/aoa','./lessons/aoa.html#intro','./lessons/radar-maps.html#xy']};
}

// Keep the topic and the desired type separate, e.g. “ICP 代码” or “CFAR推导”.
function parseQuery(query, aliases) {
  const raw = query.replace(/^(?:工具|找实验|虚拟(?:雷达)?实验室)\s*[：:]?\s*(?=\S)/,'').normalize('NFKC').replace(/[?!,;:。、“”‘’「」"']+|\.+$/g,' ').trim();
  const intent = [
    ['代码', /(?:python(?:\s*(?:代码|示例|脚本))?|源码|代码|脚本|\.py)$/i],
    ['实验', /(?:交互实验|交互仿真|实验|仿真)$/],
    ['计算', /(?:计算器|速算)$/],
    ['公式', /(?:公式推导|公式|推导)$/],
    ['术语', /(?:术语|定义)$/],
    ['论文', /(?:论文|文献)$/],
    ['课程', /(?:课程|专题)$/],
  ].find(([,rx]) => rx.test(raw));
  const request = intent ? raw.replace(intent[1], '').trim() : raw;
  const guide = beginnerGuide(request, aliases, intent?.[0]);
  const subject = guide?.topic || request;
  const merged = normalize(subject);
  const words = aliases.has(merged) ? [merged] : subject.split(/\s+/).map(normalize).filter(Boolean);
  return {subject, guide, intent:intent?.[0], words:words.map(word => [word, ...(aliases.get(word) || []).filter(x => x !== word)])};
}

function rank(index, search) {
  if (!search.words.length) return [];
  if (search.guide?.links) {
    const picks = search.guide.links.map(href => index.rows.find(row => row.href === href)).filter(Boolean);
    if (search.intent === '实验') picks.sort((a,b)=>Number(b.href.startsWith('./lab/#'))-Number(a.href.startsWith('./lab/#')));
    if (picks.length && (!search.intent || picks.some(row => row.group === search.intent))) return picks;
  }
  const hits = [];
  for (const row of index.rows) {
    let score = (boosts[row.kind] ?? 32) + (row.href.startsWith('#teaching/') ? 14 : 0);
    if (row.href.startsWith('./lab/#')) score += 26;
    if (search.guide?.definition && row.kind === 'term' &&
        row.title.split(/[·/／]/).some(name => search.words[0].includes(normalize(name)))) score += 100;
    let matched = true;
    for (const forms of search.words) {
      let best = 0;
      const [title,tags,source,body] = row.fields;
      for (const word of forms) {
        const s = title === word ? 102 : title.startsWith(word) ? 85 : title.includes(word) ? 74 :
            tags.includes(word) ? 58 : source.includes(word) ? 40 : body.includes(word) ? 12 : 0;
        best = Math.max(best, s - (word === forms[0] ? 0 : 5));
      }
      if (!best) { matched = false; break; }
      score += best;
    }
    if (matched) hits.push({row, score});
  }
  hits.sort((a,b) => b.score - a.score);
  // Surface the best direct action per matching category before incidental mentions.
  const seen = new Set(), first = [], more = [];
  for (const {row,score} of hits) {
    if (score >= 47 && !seen.has(row.group)) {
      seen.add(row.group);
      first.push(row);
    } else more.push(row);
  }
  return first.concat(more);
}

function validTarget(r) {
  if(r.kind==='tool'&&/^\.\/algorithms\/#(angle|icp|slam|vital)$/.test(r.href))return true;
  if (r.kind === 'paper') return /^https:\/\/[^/\s]+\/\S*$/i.test(r.href);
  if (r.kind === 'code') return /^\.\/lessons\/[\w-]+\.py$/.test(r.href);
  return /^(?:\.\/lessons\/[\w-]+\.html(?:#[\w-]+)?|#(?:overview|teaching|radarcourse|glossary|ai)\/[\w-]+)$/.test(r.href);
}
function mark(node, text, phrase) {
  const i = phrase ? text.toLowerCase().indexOf(phrase.toLowerCase()) : -1;
  if (i === -1) { node.textContent = text; return; }
  node.append(text.slice(0,i), el('mark','',text.slice(i,i+phrase.length)), text.slice(i+phrase.length));
}
function resultLink(r, subject) {
  const a = el('a', 'ds-item');
  a.href = r.href;
  if (r.kind === 'code') a.download = r.href.split('/').at(-1);
  if (r.kind === 'paper') {a.target = '_blank'; a.rel = 'noopener noreferrer';}
  const info = el('span','ds-info');
  const title = el('strong','ds-title');
  mark(title, r.title, subject);
  if (r.source) title.append(el('small','',r.source));
  info.append(title);
  if (r.body) {
    const desc = el('span','ds-desc');
    const i = r.body.toLowerCase().indexOf(subject.toLowerCase());
    const start = i > 25 ? i - 16 : 0;
    mark(desc, (start ? '…' : '') + r.body.slice(start,start + 128), subject);
    info.append(desc);
  }
  const end = r.kind === 'paper' ? '↗' : r.kind === 'code' ? '下载 ↓' : '→';
  a.dataset.kind = r.kind;
  a.append(el('span','ds-badge',r.group), info, el('span','ds-go',end));
  a.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('deskvisit', {detail:{title:r.title,href:r.href}}));
  });
  return a;
}

// Route directly to a term or chapter even on a cold load and with a stale local filter.
function reveal(hash, section, id) {
  const open = () => {
    const target = document.getElementById(id);
    if (!target || location.hash !== hash) return false;
    const controls = section === 'glossary' ? ['glossarySearch','glossaryCategory'] :
                     section === 'ai' ? ['aiCourseSearch','aiCourseFilter'] : [];
    if (controls.length) {
      const [field,select] = controls.map(key => document.getElementById(key));
      field.value = '';
      select.value = section === 'ai' ? 'all' : '';
      field.dispatchEvent(new Event('input'));
    }
    // The AI and radar course grids share the same chapter class.
    target.classList.remove('hidden');
    const detail = target.querySelector('details');
    if (detail) detail.open = true;
    const offset = document.querySelector('aside')?.getBoundingClientRect().height || 0;
    target.style.scrollMarginTop = (matchMedia('(max-width:850px)').matches ? offset + 12 : 16) + 'px';
    target.scrollIntoView({block:'start'});
    return true;
  };
  if (open()) return;
  const root = document.getElementById(section);
  if (!root) return;
  const observer = new MutationObserver(() => {
    if (location.hash !== hash || open()) observer.disconnect();
  });
  observer.observe(root,{childList:true,subtree:true});
  setTimeout(() => observer.disconnect(), 8000);
}

export function setupDeskSearch() {
  const input = document.getElementById('hubSearch');
  const form = document.getElementById('deskForm');
  const results = document.getElementById('deskResults');
  const home = document.getElementById('deskHome');
  if (!input || !form || !results || !home) return;
  const smallScreen = matchMedia('(max-width: 470px), (min-width: 741px) and (max-width: 1100px)');
  const hint = input.placeholder;
  function fitSearchHint() { input.placeholder = smallScreen.matches ? '试试“雷达怎么测距离”' : hint; }
  fitSearchHint();
  smallScreen.addEventListener('change', fitSearchHint);
  results.setAttribute('role','region');
  results.setAttribute('aria-label','检索结果');
  let index, pending, error, search, hits = [], selected = '全部', limit = 10;
  function load() {
    if (pending) return;
    pending = true;
    error = false;
    fetch('./data/desk-index.json').then(response => {
      if (!response.ok) throw new Error('Search index unavailable');
      return response.json();
    }).then(data => {
      index = indexRows([
        ...labRows,
        {kind:'tool',source:'算法实验',href:'./algorithms/#angle',title:'角度 FFT、Capon 与 MUSIC 测角',tags:'空间谱 MVDR DOA Bartlett 波束形成 阵列快拍',body:'同距离的两个人，为什么角度谱只有一个峰？'},
        {kind:'tool',source:'算法实验',href:'./algorithms/#icp',title:'ICP 点云配准',tags:'二维位姿 刚体变换 迭代最近点 均方根误差',body:'匹配同一房间的两帧扫描，查看旋转和平移。'},
        {kind:'tool',source:'算法实验',href:'./algorithms/#slam',title:'SLAM 定位与建图',tags:'位姿图优化 闭环 回环 ICP 雷达里程计',body:'为什么回到起点时轨迹合不上？'},
        {kind:'tool',source:'算法实验',href:'#bench/cloud?lab=track',title:'卡尔曼滤波与匈牙利匹配',tags:'目标跟踪 EKF KF αβ 数据关联 扩展卡尔曼',body:'从多帧点云估计位置，逐帧跟踪。'},
        {kind:'tool',source:'算法实验',href:'./algorithms/#vital',title:'生命体征 · 呼吸与心率候选',tags:'微动 相位解缠 胸腔 位移 FFT 心跳',body:'从固定距离格的慢时间相位找节律，识别运动干扰。'},
        {kind:'tool',source:'雷达分析',href:'./pipeline/',title:'信号处理 · 从 ADC 到点云',tags:'处理流水线 处理流程 原始回波 四通道 2D CFAR 目标检测 CA-CFAR GOCA SOCA OS-CFAR MTI 杂波 去直流 Hann Hamming Blackman Bartlett 波束形成 距离速度 角度估计 三维坐标 2x2 阵列 BIN I/Q',body:'导入单帧或多帧 I/Q，配套 TI 配置或参数 JSON，逐帧查看距离、速度、检测与测角，整段点云接续聚类和目标跟踪。'},
        {kind:'tool',source:'三维点云',href:'#bench/cloud?lab=walk',title:'人体行走点云 · 教学仿真',tags:'步态 人体点云 运动轨迹 回放 动态点云 行人',body:'旋转视角，逐帧看 3 秒的步态变化，下载示例 CSV。'},
        {kind:'tool',source:'雷达分析',href:'#bench/compare',title:'点云对比 · 两组实验的空间差异',tags:'点云对比 对比点云 双文件 前后变化 A/B 实验对比 两份 CSV 场景差分 差异图 热力图 实测对照',body:'比较两次采集时每个网格有点的帧占比，定位变化，导出差异数据与报告。'},
        ...data.filter(validTarget),
        {kind:'basic',source:'交互入门',href:'./fmcw/',title:'雷达怎么测距？跟着回波学 FMCW',tags:'零基础 入门 动画 测距原理 信号发射 回波延迟 混频 拍频 距离 FFT 带宽 距离分辨率',body:'拖动金属罐，从电波往返到距离谱，动手分开相隔 6 厘米的两个目标。'},
        {kind:'basic',source:'入门',href:'#roadmap',title:'新手学习路线 · 没有雷达开发板也能学',tags:'零基础 硬件',body:'先用浏览器里的单目标实验试着测距离，再按路线学习测速、测角和检测。'},
        {kind:'tool',source:'雷达分析',href:'#bench/config',title:'FMCW 参数对比',tags:'配置 帧率 采样窗口',body:'比较两套雷达配置的测距、测速和数据量。'},
        {kind:'tool',source:'雷达分析',href:'#bench/fft',title:'距离谱分析 · Range FFT',tags:'ADC BIN I/Q 距离 FFT 补零 NFFT 窗函数 去均值 复现包',body:'导入单通道单 chirp，查看峰值、距离谱和拍频。'},
        {kind:'tool',source:'三维点云',href:'#bench/cloud?lab=measure',title:'两点测距 · 3 米示例',tags:'点选测量 点云测距 两点距离 坐标 差值 高差 XYZ',body:'点选两个回波查看直线距离、水平距离与高差。'},
        {kind:'tool',source:'雷达分析',href:'#bench/cloud',title:'三维点云查看器',tags:'PCD CSV JSON 去噪 去孤立点 距离筛选 体素滤波 体素精简 下采样 voxel 3D point cloud XY聚类 目标跟踪 DBSCAN 最近邻 α-β 轨迹 质量诊断 智能导入',body:'逐帧查看、筛选和测距，用 DBSCAN 聚类与跟踪，导出整段点云。'},
        {kind:'tool',source:'实验排查',href:'#bench/cloud?lab=pair',title:'DBSCAN · 两个目标为什么只剩一簇？',tags:'点云聚类 半径 DBSCAN 噪声',body:'在同一帧切换邻域半径，对比聚类结果。'},
        {kind:'tool',source:'实验排查',href:'./lessons/fmcw.html#lab',title:'相隔 6 cm 的两个目标，怎样才能分开？',tags:'距离谱 弱目标 补零 矩形窗 Hann 旁瓣',body:'从课堂双目标实验进入距离谱工具，叠加两条曲线。'}
      ]);
      // Core search remains available if the literature feed is temporarily offline.
      latestFeed().then(feed => {
        if (!Array.isArray(feed.papers)) return;
        appendPreprints(index,feed.papers);
        if (input.value.trim()) refresh();
      }).catch(() => {});
    }).catch(() => {error = true;}).finally(() => {
      pending = false;
      refresh();
    });
  }
  function reset(focus = false) {
    input.value = '';
    refresh();
    if (focus) input.focus();
  }
  function render() {
    results.replaceChildren();
    const head = el('div','ds-head');
    const status = el('strong','ds-count');
    status.setAttribute('role','status');
    head.append(status, button('ds-reset','清空搜索 ×',() => reset(true)));
    results.append(head);
    if (!index) {
      status.textContent = error ? '索引暂时不可用' : '正在读取索引…';
      if (error) results.append(button('ds-filter','重新加载',() => {load(); render();}));
      return;
    }
    const list = selected === '全部' ? hits : hits.filter(item => item.group === selected);
    status.textContent = '搜索结果 · ' + list.length + ' 项';
    const filters = el('div','ds-filters');
    filters.setAttribute('role','group');
    filters.setAttribute('aria-label','按类型筛选');
    function makeFilter(name, count) {
      const b = button('ds-filter', name + ' ' + count, () => {
        selected = name;
        limit = 10;
        render();
        results.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed', String(name === selected));
      filters.append(b);
    }
    for (const name of groups) {
      const n = name === '全部' ? hits.length : hits.filter(r => r.group === name).length;
      if (n || name === selected) makeFilter(name, n);
    }
    if (hits.length && search.subject) results.append(filters);
    if (!list.length) {
      const message = hits.length ? '这个类型下没有匹配内容，可以切换到其他类型。' : '没有匹配内容。可以试试“距离分辨率”“CFAR”或“ICP 代码”。';
      results.append(el('p','ds-empty',message));
      return;
    }
    const links = el('div','ds-list');
    for (const r of list.slice(0,limit)) links.append(resultLink(r, search.subject));
    results.append(links);
    if (limit < list.length) {
      results.append(button('ds-more','查看更多 · 还有 ' + (list.length-limit) + ' 项',() => {
        const next = limit;
        limit += 15;
        render();
        results.querySelectorAll('.ds-item')[next]?.focus({preventScroll:true});
      }));
    }
  }
  function refresh() {
    const q = input.value.trim();
    results.hidden = !q;
    home.hidden = !!q;
    if (!q) {results.replaceChildren(); return;}
    if (index) {
      search = parseQuery(q, index.aliases);
      selected = search.intent || '全部';
      hits = search.intent && !search.subject
        ? index.rows.filter(r => r.group === search.intent)
        : rank(index,search);
      limit = 10;
    }
    render();
  }
  function route() {
    const hash = location.hash;
    const calc = hash.match(/^#overview\/(range|doppler|cfar)$/);
    if (calc) {
      reset();
      document.dispatchEvent(new CustomEvent('deskcalc', {detail:calc[1]}));
      return;
    }
    const item = hash.match(/^#(ai|radarcourse|glossary)\/((?:radar-chapter|ai-chapter|glossary-term)-\d+)$/);
    if (item) reveal(hash,item[1],item[2]);
    if (hash.startsWith('#teaching/')) window.scrollTo(0,0);
  }
  results.addEventListener('click', event => {
    const link = event.target.closest('.ds-item');
    if (link?.hash && link.getAttribute('href') === location.hash) requestAnimationFrame(route);
  });
  window.addEventListener('hashchange', route);
  document.querySelector('.nav [data-tab="overview"]')?.addEventListener('click', () => reset());
  requestAnimationFrame(route);
  input.addEventListener('input', event => {if (!event.isComposing) refresh();});
  input.addEventListener('compositionend', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    refresh();
    if (!input.value.trim()) input.focus();
    else if (matchMedia('(max-width:850px)').matches) input.blur();
  });
  document.querySelectorAll('[data-query]').forEach(b => b.addEventListener('click',event => {
    event.preventDefault();
    input.value = b.dataset.query;
    refresh();
    window.scrollTo(0,0);
  }));
  document.addEventListener('keydown',event => {
    if (event.isComposing || event.metaKey || event.altKey || event.ctrlKey || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && !results.hidden && input.getClientRects().length) {
      event.preventDefault();
      reset(true);
    }
    if (event.key !== '/' || event.target.closest('input,textarea,select,[contenteditable]')) return;
    event.preventDefault();
    if (!document.getElementById('overview')?.classList.contains('active')) {
      document.querySelector('.nav [data-tab="overview"]')?.click();
    }
    window.scrollTo({top:0, behavior:'instant'});
    input.focus(); input.select();
  });
  load();
}
