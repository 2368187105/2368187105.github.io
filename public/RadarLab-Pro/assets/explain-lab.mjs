// The live panel reports the current result. These are reproducible exercises,
// independent of the current data or controls. Only static copy is rendered.
const notes = {
  range: {
    title: '两个罐子的回声只隔了多久？',
    idea: '两罐前后相差 6 cm，电波多走一个来回，回声只差约 0.4 纳秒。扫频的跨度越大，雷达越容易分清这点时间差。',
    action: '仿真中保持间距 6 cm、矩形窗，把带宽从 1 调到 4 GHz。看两个罐子之间的谷底怎样显出来。',
    caution: '只给 FFT 补零会让曲线更细，分开近邻目标的能力并没有提高。',
    question: '6 cm 的间隔，大约需要多大带宽？',
    answer: '理想距离分辨率 ΔR = c / (2B)，c 是光速，B 是有效扫频带宽。代入 0.06 m 得 B 约为 2.5 GHz。两峰能否看清还受窗函数、回波强弱与相位影响。'
  },
  speed: {
    title: '速度谱的零点在哪里？',
    idea: '把每次回波的相位想成钟表指针。车在靠近或远离时，指针逐次向不同方向转。转得有多快，就反映距离变化有多快。',
    action: '保持脉冲间隔 100 μs，把 A 车从 −6 调到 0 m/s。它的峰会从左边移到零点，停车也有回波。',
    caution: '这里负值代表靠近。沿圆弧绕着雷达行驶，距离不变时，径向速度也为零。',
    question: '为什么车速太快，读数反而会变号？',
    answer: '两次读数之间，指针转过大半圈就可能被看成反向转了小半圈。无模糊速度上限为 λ / (4T)，λ 是波长，T 是脉冲间隔。5 mm 和 100 μs 对应约 12.5 m/s，+16 m/s 在这里会显示为约 −9 m/s。'
  },
  angle: {
    title: '同一束回波，哪根天线先收到？',
    idea: '从侧面来的波会先后到达一排天线。雷达逐个尝试可能的方向，把各天线的回波对齐相加。猜对方向时，信号就叠得更强。',
    action: '保持两人夹角 16°、半波长间距，把接收阵元从 4 个改为 16 个。看正前方的宽峰分成左右两峰。',
    caution: '随意拉大天线间距，两个方向可能给出相同的相位差，图上就会多出假峰。',
    question: '增加天线为什么能让峰变窄？',
    answer: '阵列的总跨度叫孔径。M 根天线相隔 d，孔径为 (M − 1)d。方向猜偏一点，跨度越大，两端回波就越难同时对齐，只有较窄的角度范围还能叠得很强。',
    more: ['angle', '对比四种测角方法']
  },
  cfar: {
    title: '多高的浪花才值得报警？',
    idea: '同样高的回波，在平静水面很显眼，在大浪里却很常见。CFAR 先用附近几格估计背景，再决定这一格超过多高的门限才报警。',
    action: '保持小船不动，把标称虚警概率从 5% 改成 0.1%。看随波起伏的门限抬高，固定门限仍留在原处。',
    caution: '门限越高，误报通常越少，弱小的目标也更容易漏掉。',
    question: '估计背景时，为什么要跳过紧邻的格子？',
    answer: '船的回波可能延伸到相邻格子。让它们参与平均，会把门限抬高，反而掩盖这条船。本例在两侧各跳过 2 格，再各取 8 格，用这 16 格的线性功率均值估计背景。'
  },
  mapping: {
    title: '拼一张地图，先得知道车在哪儿',
    idea: '每一帧只记录墙相对小车的位置。车轮多报一点路程，同一面墙就会被画在几个位置。把相邻两帧里重合的墙段对齐，可以修正部分偏差。',
    action: '选「仅里程计」，行驶 8 m，把里程计偏高从 0% 调到 8%。看终点误差增至 64 cm，再看墙边的点怎样散开。',
    caution: '沿笔直长墙前进时，前后挪一点仍能贴齐墙面。墙对齐了，车也可能停错位置。',
    question: '什么样的墙比一面直墙更有用？',
    answer: '能同时扫到的拐角。走廊侧墙能限制左右偏移，尽头的横墙还能限制前后偏移。本例只修正相邻帧的平移，没让小车绕一圈再回到起点校正整张地图。',
    more: ['slam', '继续做 SLAM 实验']
  },
  multipath: {
    title: '金属板就像一面电波镜子',
    idea: '同一个人，回波能直接回来，也能经金属板折返。绕路的回波晚到，按直线推算就像板后还站着一个更远的人。',
    action: '重置后选「叠加虚像」，把板中心从 2.3 移到 5.8 m。反射点离开板面后，绕路的峰消失，直达峰还在。',
    caution: '板后的点是按来波方向反推的位置，不能据此断定板后有人。',
    question: '默认站位下，第二个峰离雷达多远？',
    answer: '把人沿板面翻到对侧，折线路径就能拉直。横向相差 4.5 m，纵向相差 2.4 m，单程为 √(4.5² + 2.4²) = 5.1 m。这里来回都经过金属板，所以第二个峰比直达峰远 0.6 m。'
  },
  breath: {
    title: '看起伏有多快，要数完整的来回',
    idea: '胸口起伏会改变电波的往返路程。即使还在同一个距离格里，回波的相位也在变。把这种变化连起来，就能看出起伏的节奏。',
    action: '选「静卧」，保持振幅 2 mm，把设定频率从 15 调到 30 次/分。20 秒里约 5 次起伏变成 10 次，波峰挨得更近。',
    caution: '挪身和被子抖动也会改变相位。仅凭周期无法确认呼吸，更不能作医疗判断。',
    question: '把振幅加倍，频率也会加倍吗？',
    answer: '不会。振幅表示起伏多大，频率取决于一次完整起伏用了多久。相邻波峰相隔 T 秒，每分钟约有 60 / T 次。两次波峰相隔 4 秒，对应 15 次/分。',
    more: ['vital', '继续分析微动信号']
  },
  rd: {
    title: '同一个距离，还能按速度再分一次',
    idea: '每次扫频先把回波按距离分组，再看同一组在连续多次扫频中怎样变化。热力图上，横着找距离，竖着找径向速度，亮度表示回波相对强弱。',
    action: '在仿真里选「同距异速」，从「只看距离」切到「距离 × 速度」。原来挤在 7 m 的两辆车，在同一列上下分开。',
    caution: '同距又同速时，两个目标可能仍挤在一格里。亮点数和车辆数并不总相等。',
    question: '停着的车为什么也会被当成杂波？',
    answer: '选「一动一停」再勾选「去静态杂波」。算法对连续多次扫频减去均值，几乎不变的回波都会被压低，其中也包括停在 5 m 的车。亮点变暗并不代表道路畅通。'
  }
};

const short = {
  range: '电波往返用时越长，物体越远。扫过的频率范围越宽，越容易分清两个相邻的罐子。',
  speed: '雷达量的是距离变化的快慢。车开得一样快，迎面开来和从身旁经过，读数会不同。',
  angle: '声音先到左耳，人会朝左看。雷达也会比较一排天线收到的回波，判断目标在哪一边。',
  cfar: '旁边越吵，报警的门槛就要越高。先听周围的背景声，再看中间的峰够不够突出。',
  mapping: '车在动，墙没动。把前后两次扫到的同一面墙对齐，就能帮小车纠正走偏的路线。',
  multipath: '回波经金属板绕了一段路，回来得更迟。按直线算，就好像远处又多了一个人。',
  breath: '胸口每起伏一次，回波就跟着变化一次。数一数一分钟里重复几轮，就能估计节奏。',
  rd: '先按距离分组，再看每一组的距离怎样变化。两辆车一样远，一来一去也能分开。'
};

function showExplanation() {
  const key = location.hash.slice(1);
  const id = Object.hasOwn(notes, key) ? key : 'speed';
  const host = id === 'rd' ? 'rdLab' : id === 'range' ? 'oldLab' : 'newLab';
  const footer = document.getElementById(host)?.querySelector('#basebar, .labFoot');
  if (!footer) return;
  const note = notes[id];
  const more = note.more ? `<a href="../algorithms/#${note.more[0]}">${note.more[1]} →</a>` : '';
  const panel = document.createElement('section');
  panel.className = 'lab-explain';
  panel.setAttribute('aria-labelledby', 'lab-explain-title');
  panel.innerHTML = `
    <div>
      <h2 id="lab-explain-title">${note.title}</h2>
      <p>${note.idea}</p>
    </div>
    <div class="lab-explain-task">
      <p><strong>试一试</strong>${note.action}</p>
      <p><strong>留意</strong>${note.caution}</p>
    </div>
    <details>
      <summary>${note.question}</summary>
      <p>${note.answer}</p>
      ${more}
    </details>`;
  document.querySelector('.lab-explain')?.remove();
  footer.before(panel);
  panel.tabIndex = -1;
  document.querySelector('.lab-idea')?.remove();
  const line = document.createElement('div');
  line.className = 'lab-idea';
  line.innerHTML = `<span>${short[id]}</span><button type="button">看懂这张图 ↓</button>`;
  if(id==='range'){
    const lesson=document.createElement('a');
    lesson.href='../fmcw/';
    lesson.textContent='从回波学测距 →';
    lesson.style.cssText='font-weight:700;color:#00685f;margin-left:auto';
    line.querySelector('button').before(lesson);
  }
  line.querySelector('button').onclick = () => {
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'center'});
  };
  document.getElementById(host).querySelector('.intro')?.after(line);
}

// The desk uses an iframe with a stripped-down scene and no controls.
if (!document.documentElement.classList.contains('preview')) {
  showExplanation();
  window.addEventListener('experimentchange', showExplanation);
}
