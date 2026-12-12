# RadarLab 维护与本次实施

独立入口为 `public/SJTU-MmWave-RadarLab/index.html`，Next.js 静态导出会原样复制到 `out/SJTU-MmWave-RadarLab/`。无新增运行时依赖，不修改数学站 `src/`、Next 配置或现有数据库迁移。

## 检查后的实施顺序

1. 将单文件样式和脚本拆分到 `assets/`，验证可还原原始页面。
2. 保留八篇原有核心论文，增加十六篇 RF 专题索引、收藏、笔记、筛选和个人论文。PanoRadar／CartoRadar 两处卡片共用 ID，因此已读总数按唯一 ID 统计。
3. 增加实验记录和 IndexedDB 附件管理，保留原有实验路线；提供工作区 JSON 合并备份。
4. 核查现有 Supabase 仓库结构并提交独立云端设计；生产结构未读取，未执行迁移。
5. 增加实际计算的 FMCW／Doppler DFT 和二维 ICP 教学，覆盖移动端、键盘焦点、状态提示与导出构建。

## 文件职责

- `assets/main.mjs`：导航、阅读状态和模块初始化。
- `assets/store.mjs`：本地状态规范化、兼容旧 `radarlab-v1`、保存错误反馈。
- `assets/papers.mjs`：论文索引、个人论文、收藏与笔记。
- `assets/experiments.mjs`：实验编辑、删除、参数校验与备份合并。
- `assets/files.mjs`：IndexedDB 文件事务、20 MB 单附件限制与下载。
- `assets/algorithms.mjs`：可独立测试的 DFT 和 2D 刚体 ICP 算法。
- `assets/teaching.mjs`：交互控制与 SVG 绘图。
- `assets/feed.mjs`：保留已有 arXiv 数据读取、空状态与错误回退，外链限定 HTTPS。
- `data/rf-reading.json`：16 篇重新整理的事实、适用性、限制、最小实验和原文资源。
- `data/rf-reading-guide.md`：完整阅读、复现与来源修正报告。

新增论文维护 JSON 即可；不复制第三方精读全文。所有用户文字用 `textContent`／textarea 输出，备份链接只接受 HTTPS。公开索引与用户本地状态分离。

本地文件并非永久存储，清理浏览器会删除记录；JSON 备份不包含附件二进制，须单独下载。当前不提供云端登录与同步，相关落地前置条件见 `radarlab-cloud-sync.md`。当前支持个人论文新增和删除、收藏和笔记编辑；公开论文条目通过 JSON 维护。

## 验证

```sh
node --test scripts/verify-radarlab.mjs
npm run check:learning
npm run check:workspace
npm run check:curriculum
npm run build
```

本地缺少公开 Supabase 环境变量时，现有数学站静态导出会失败。可在独立进程用明显的 build-placeholder URL/key 仅验证编译与导出；不可把占位配置用于线上账号功能。GitHub Pages 继续使用现有 Actions secrets。

工作流保留周一 `0 0 * * 1`（UTC，即北京时间周一 08:00）的 arXiv 刷新；新增独立 RadarLab 测试步骤，部署仍发布全站 `out/`。
