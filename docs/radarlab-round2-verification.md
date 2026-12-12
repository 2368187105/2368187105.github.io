# 第一阶段变更与验证（2026-12-12）

基线 main：d3f0c979。数学站 src/、Next 配置、依赖锁、已有数据库结构均未修改。

## 变更文件

- `assets/research.mjs`、`assets/papers.mjs`、`data/core-papers.json`：原八篇核心论文迁移为结构化数据，与十六篇专题按稳定 ID 合并为 22 篇；原链接、核心描述和专题限制保留。四维筛选与读／收藏／笔记筛选叠加，统计按实际展示结果计算。详情和笔记折叠，默认仅显示核心信息。
- `scripts/fetch-radar-papers.py`、`scripts/test_radar_feed.py`、`assets/feed.mjs`、`.github/workflows/deploy-pages.yml`：针对性检索扩大到雷达／mmWave 与定位建图相关词的交集，按 arXiv ID 合并历史（保留最新 300 条），原子替换 JSON。API 异常或空响应保留上次有效列表与成功时间，另记尝试时间。工作流只 git add 公共索引路径，以 [skip ci] 提交，非强制 push；构建 job 仅增加必要 contents write，Pages 发布权限保持原部署逻辑。周一 UTC 00:00／北京时间 08:00 保留。
- `assets/experiment-data.mjs`、`assets/curves.mjs`、`assets/experiments.mjs`、`assets/store.mjs`：CSV 引号与 JSON 对象数组本地预览，数值列选择、最多六组曲线共享坐标对比；配置／软件版本保留到编辑与 JSON 备份。原 IndexedDB 附件保持可用，不上传文件。
- `assets/ego-motion.mjs`、`assets/main.mjs`、`index.html`、`workspace.css`：24 个反射点、静态径向速度与方位角、带噪声／动态点的二维 LS 自身速度估计；显示真实值、估计值、误差、各点残差、RMSE 与条件数／退化。现有 FFT、Doppler FFT、ICP 保留。
- `scripts/verify-radarlab.mjs`：补 teaching 标签、去重、曲线解析、实验配置备份和 Ego-Motion 测试。

## 测试结果

- Node 自动化 14 项全部通过；Python 模拟 API 失败、空响应、成功写入、合并历史与分类 2 项通过。
- 原有六组 check:learning／rankings／curriculum／workspace／daily／search-batch 全部通过；覆盖 813 题、132 课，不写真实云端数据。
- 完整 npm run build 在 CI=true 和明确的本地 Supabase build-placeholder 配置下退出码 0，175 个静态页导出；线上仍使用原 Actions secrets。原 Next.js 版本安全升级提示保留，未擅自改依赖。
- 新增 JS 模块 node --check；git diff --check。
- 真实浏览器：22 篇唯一论文，PanoRadar 搜索 1 条、P0 筛选 3 条；旧阅读状态仍显示。CSV 与 JSON 各 3 行成功预览并叠加两条曲线；配置与软件版本刷新后保留，旧实验附件仍显示。
- 无噪声静态点恢复真实速度 (2,1) m/s，误差 0；全部 0° 方位提示几何退化。含动态点偏差与窄角度条件数由自动化测试验证。
- 八个导航标签 × 375／768／1280 px 共 24 组浏览器检查，无整页横向溢出、无应用控制台错误。

限制：CSV／JSON 预览上限 2 MB、绘图最多 5000 行；备份仍只包含附件元数据，文件内容保留在原设备。几何教学为合成数据 LS，没有宣称鲁棒目标剔除或真实雷达复现。API 初次抓取失败且无历史时仍显示空状态，不伪造论文。生产数据库未读取或更改。第二阶段方案独立提交、等待确认。
