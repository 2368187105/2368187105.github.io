# RadarLab：16 篇 RF 论文筛选与复现路线

整理日期：2026-12-12。研究目标：室内定位与 SLAM；以现有 RadarLab 页面描述的前视 MIMO 毫米波雷达为参考，用户尚未提供确切硬件与计算资源。

来源：[用户提供的 RF 阅读专题](https://estelledc.github.io/embodied-ai-reading-station/topics/rf/)。专题页面在检索工具中未能直接打开，已通过该站公开仓库 notes/ 文件交叉确认 16 个 RF 条目，并逐一核对论文摘要、作者项目或资源入口。本文为选题与复现准备，不声称已经完成全文逐公式审稿或算法复现。各篇原文链接见下文。

## 先给结论

**先读 milliEgo → milliMap → RadarHD，穿插 RadarSLAM 的系统架构；之后再读 PanoRadar → CartoRadar。** 前三篇更接近普通单芯片毫米波室内系统；后两篇对高保真 RF 成像和三维 SLAM 很有价值，但依赖旋转扫描和不同的观测管线。

没有硬件也可以从公开样本和预训练推理开始。不要先采购机械臂或旋转平台，也不要同时实现融合、点云增强和完整后端。现有硬件若只输出固件点云，先建立几何里程计基线；原始 ADC 或热力图可用时，再评估 RadarHD 类前端。

P0：优先阅读并评估复现。P1：系统框架与研究设计必读，复现受硬件约束。P2：拓展方向，当前不作为第一项目。P3：人体或 Wi-Fi 感知，与当前 SLAM 主线关联较低。

## 16 篇总表

| 优先级 | 论文 | 研究任务 | 对你有什么用 | 主要门槛 |
|---|---|---|---|---|
| P0 | [milliEgo: Single-chip mmWave Radar Aided Egomotion Estimation via Deep Sensor Fusion](https://arxiv.org/abs/2006.02266) | 定位与融合 | 最贴近室内前视毫米波里程计。重点看稀疏观测表征、时间同步和融合消融。 | AWR1843 与 60 GHz 平台频段、天线、视场不同；旧版 TensorFlow/Keras 环境需要隔离。 |
| P0 | [See Through Smoke: Robust Indoor Mapping with Low-cost mmWave Radar](https://arxiv.org/abs/1911.00398) | 室内建图 | 适合理解墙面、走廊与稀疏观测的地图重建；为室内几何基线提供思路。 | 地图补全不等于解决全部 SLAM；学习生成的结构需与真实观测区分。 |
| P0 | [High Resolution Point Clouds from mmWave Radar](https://arxiv.org/abs/2206.09273) | 点云增强 | 可作为室内 SLAM 的前端增强候选；重点看原始信号到几何输出。 | 仅有固件稀疏点云时不保证满足输入要求；生成点云可能产生错误结构。 |
| P1 | [RadarSLAM: Radar based Large-Scale SLAM in All Weathers](https://arxiv.org/abs/2005.02198) | SLAM 系统 | 适合学习前端、局部建图、回环和图优化如何组成完整系统。 | 扫描图不等于前视 MIMO 稀疏点云；不能直接用室外扫描雷达精度代表室内性能。 |
| P1 | [Enabling Visual Recognition at Radio Frequency (PanoRadar)](https://arxiv.org/abs/2405.19516) | RF 成像 | 研究信号处理、运动估计与学习的组合，是理解 CartoRadar 的前置论文。 | 依赖旋转、相干成像和运动补偿；固定前视雷达不具备相同观测条件。 |
| P1 | [CartoRadar: RF-Based 3D SLAM Rivaling Vision Approaches](https://waves.seas.upenn.edu/projects/cartoradar/) | 三维 SLAM | 值得深入借鉴不确定性感知建图、观测加权与隐式地图设计。 | 不是普通点云 ICP；论文结果依赖其 RF 成像管线及建筑数据。 |
| P2 | [3DRIMR: 3D Reconstruction and Imaging via mmWave Radar based on Deep Learning](https://arxiv.org/abs/2108.02858) | 物体重建 | 可学习两阶段几何重建，但对象级重建与房间级 SLAM 任务不同。 | 两阶段条件 GAN 需要训练监督；局部形状质量不能直接说明轨迹精度。 |
| P2 | [mmNorm: Non-Line-of-Sight 3D Object Reconstruction via mmWave Surface Normal Estimation](https://www.mit.edu/~fadel/papers/mmNorm-paper.pdf) | 遮挡重建 | 适合理解镜面反射中的几何信息，为多径与表面建模提供启发。 | 不是隔墙人体跟踪，也不是移动平台完整 SLAM；机械采样成本较高。 |
| P2 | [Wave-Former: Through-Occlusion 3D Reconstruction via Wireless Shape Completion](https://arxiv.org/abs/2511.14152) | 遮挡重建 | 适合研究物理约束与形状先验，属于室内机器人感知的后续扩展。 | 补全的隐藏表面是模型推断，不应无置信度地作为 SLAM 硬约束。 |
| P2 | [mmCLIP: Boosting mmWave-based Zero-shot HAR via Signal-Text Alignment](https://doi.org/10.1145/3666025.3699331) | 人体语义 | 可作为动态人体语义分支的后续学习，借鉴信号与文本对齐方法。 | 输出是活动语义而非相机位姿或地图；不能作为 SLAM 精度基线。 |
| P3 | [Can WiFi Estimate Person Pose?](https://arxiv.org/abs/1904.00277) | Wi-Fi 人体感知 | 可借鉴视觉伪标签与跨模态监督，当前 SLAM 方向只需了解。 | 该标题对应 WiSPPN；不能与另一篇 Person-in-WiFi 论文混为同一工作。 |
| P3 | [Through-Wall Pose Imaging in Real-Time with a Many-to-Many Encoder/Decoder Paradigm](https://arxiv.org/abs/1904.00739) | 人体姿态 | 可参考时序聚合及教师学生训练；对室内定位只有方法层面的启发。 | 此文为 Meng 等人的 2019 工作，不能当作 MIT CVPR 2018 RF-Pose。 |
| P3 | [RFMask: A Simple Baseline for Human Silhouette Segmentation with Radio Signals](https://arxiv.org/abs/2201.10175) | 人体轮廓 | 为动态目标掩码提供方法启发，但需要匹配输入与额外监督。 | 不是现成的动态点云剔除器；原文承诺公开不等于本次已确认资源可下载。 |
| P3 | [RFPose-OT: RF-Based 3D Human Pose Estimation via Optimal Transport Theory](https://arxiv.org/abs/2301.13013) | 人体姿态 | 可学习不同观测空间之间的特征对齐，SLAM 初期优先级低。 | 人体关键点空间与机器人位姿空间不同；最优传输并非直接解决雷达扫描匹配。 |
| P3 | [Diffusion Model is a Good Pose Estimator from 3D RF-Vision (mmDiff)](https://arxiv.org/abs/2403.16198) | 人体姿态 | 可参考稀疏点云条件建模和时序一致性；不是雷达里程计论文。 | pose 指 human pose；多步扩散推理的延迟需要单独评测。 |
| P3 | [Argus: Multi-View Egocentric Human Mesh Reconstruction Based on Stripped-Down Wearable mmWave Add-on](https://arxiv.org/abs/2411.00419) | 可穿戴人体 | 能帮助理解多视角补偿低天线能力，当前定位建图方向可暂缓。 | 可穿戴自视角人体网格不等于环境地图；多节点同步与布局成本需要评估。 |

## 逐篇整理

### 1. milliEgo: Single-chip mmWave Radar Aided Egomotion Estimation via Deep Sensor Fusion

- 版本：SenSys 2020；优先级：P0。
- 硬件与观测：前视单芯片毫米波雷达 + IMU；作者实现使用 TI AWR1843。
- 输入输出：稀疏雷达观测与惯性数据 → 六自由度相对运动。
- 可借鉴点：最贴近室内前视毫米波里程计。重点看稀疏观测表征、时间同步和融合消融。
- 迁移限制：AWR1843 与 60 GHz 平台频段、天线、视场不同；旧版 TensorFlow/Keras 环境需要隔离。
- 最小验证：先运行预训练推理，固定一段轨迹，再比较 radar-only 与融合的轨迹误差、失跟比例。
- 资源核验：作者仓库有模型、数据入口；外部下载与本机运行尚未验证。
- [论文原文](https://arxiv.org/abs/2006.02266) · [代码／作者项目](https://github.com/ChristopherLu/milliEgo)。

### 2. See Through Smoke: Robust Indoor Mapping with Low-cost mmWave Radar

- 版本：MobiSys 2020；优先级：P0。
- 硬件与观测：低成本单芯片毫米波雷达，训练需要对应参考地图。
- 输入输出：雷达观测 → 稠密室内地图与语义。
- 可借鉴点：适合理解墙面、走廊与稀疏观测的地图重建；为室内几何基线提供思路。
- 迁移限制：地图补全不等于解决全部 SLAM；学习生成的结构需与真实观测区分。
- 最小验证：先复现一段地图重建，按建筑划分训练测试；记录墙面误差与不可观测区域的误补全。
- 资源核验：已核对作者代码仓库；数据与权重下载尚未测试。
- [论文原文](https://arxiv.org/abs/1911.00398) · [代码／作者项目](https://github.com/ChristopherLu/milliMap)。

### 3. High Resolution Point Clouds from mmWave Radar

- 版本：ICRA 2023（预印本 2022）；优先级：P0。
- 硬件与观测：单芯片毫米波雷达原始 I/Q，训练配对 LiDAR。
- 输入输出：低分辨率雷达观测 → 类 LiDAR 点云。
- 可借鉴点：可作为室内 SLAM 的前端增强候选；重点看原始信号到几何输出。
- 迁移限制：仅有固件稀疏点云时不保证满足输入要求；生成点云可能产生错误结构。
- 最小验证：先推理一段公开样本；分别用原始与增强点云跑同一配准器，报告几何误差和轨迹误差。
- 资源核验：已定位作者仓库与数据入口；未下载大数据集或验证复现。
- [论文原文](https://arxiv.org/abs/2206.09273) · [代码／作者项目](https://github.com/akarsh-prabhakara/RadarHD)。

### 4. RadarSLAM: Radar based Large-Scale SLAM in All Weathers

- 版本：2020 预印本；与站内 IJRR 2022 版本区分；优先级：P1。
- 硬件与观测：Navtech 360° 扫描雷达。
- 输入输出：雷达扫描图 → 平面轨迹、地图与回环。
- 可借鉴点：适合学习前端、局部建图、回环和图优化如何组成完整系统。
- 迁移限制：扫描图不等于前视 MIMO 稀疏点云；不能直接用室外扫描雷达精度代表室内性能。
- 最小验证：先学习数据关联与回环验证，在匹配硬件的数据上建立几何基线，再迁移鲁棒估计思路。
- 资源核验：原文已核对；代码版本需与 2020/2022 论文对应确认。
- [论文原文](https://arxiv.org/abs/2005.02198) · [代码／作者项目](https://github.com/ziyanghong/Radar-SLAM)。

### 5. Enabling Visual Recognition at Radio Frequency (PanoRadar)

- 版本：MobiCom 2024；优先级：P1。
- 硬件与观测：旋转式单芯片毫米波雷达 + 合成孔径。
- 输入输出：相干 RF 成像 → 高分辨率距离、法向和语义。
- 可借鉴点：研究信号处理、运动估计与学习的组合，是理解 CartoRadar 的前置论文。
- 迁移限制：依赖旋转、相干成像和运动补偿；固定前视雷达不具备相同观测条件。
- 最小验证：优先使用作者公开数据，检查距离图的误差和不确定区域，不直接采购旋转硬件。
- 资源核验：论文摘要已核对；项目页用于继续查找代码与数据。
- [论文原文](https://arxiv.org/abs/2405.19516) · [代码／作者项目](https://waves.seas.upenn.edu/projects/panoradar/)。

### 6. CartoRadar: RF-Based 3D SLAM Rivaling Vision Approaches

- 版本：MobiCom 2025；优先级：P1。
- 硬件与观测：基于旋转 RF 成像的移动机器人系统。
- 输入输出：距离图与不确定性 → 三维定位与地图。
- 可借鉴点：值得深入借鉴不确定性感知建图、观测加权与隐式地图设计。
- 迁移限制：不是普通点云 ICP；论文结果依赖其 RF 成像管线及建筑数据。
- 最小验证：先看公开演示与数据，复用不确定性加权思想，比较有无权重的轨迹与地图误差。
- 资源核验：作者项目页与仓库已核对，提供论文、代码与数据入口。
- [论文原文](https://waves.seas.upenn.edu/projects/cartoradar/) · [代码／作者项目](https://github.com/penn-waves-lab/CartoRadar)。

### 7. 3DRIMR: 3D Reconstruction and Imaging via mmWave Radar based on Deep Learning

- 版本：2021 预印本；优先级：P2。
- 硬件与观测：多视角毫米波强度数据。
- 输入输出：雷达强度 → 深度图 → 三维点云。
- 可借鉴点：可学习两阶段几何重建，但对象级重建与房间级 SLAM 任务不同。
- 迁移限制：两阶段条件 GAN 需要训练监督；局部形状质量不能直接说明轨迹精度。
- 最小验证：若转向物体重建，先固定视角与配准，测 Chamfer 距离及未见物体泛化。
- 资源核验：原文摘要已核对；本次未确认可直接运行的作者代码。
- [论文原文](https://arxiv.org/abs/2108.02858)。

### 8. mmNorm: Non-Line-of-Sight 3D Object Reconstruction via mmWave Surface Normal Estimation

- 版本：MobiSys 2025；优先级：P2。
- 硬件与观测：TI IWR1443 Boost + UR5e 机械臂多位姿采样。
- 输入输出：毫米波反射 → 表面法向 → 物体表面。
- 可借鉴点：适合理解镜面反射中的几何信息，为多径与表面建模提供启发。
- 迁移限制：不是隔墙人体跟踪，也不是移动平台完整 SLAM；机械采样成本较高。
- 最小验证：先读法向估计与反演，使用现有数据比较背投影与法向重建；暂不作为首个复现项目。
- 资源核验：MIT 原论文与代码已核对；机械臂采样流程仍需专门条件。
- [论文原文](https://www.mit.edu/~fadel/papers/mmNorm-paper.pdf) · [代码／作者项目](https://github.com/signalkinetics/mmNorm)。

### 9. Wave-Former: Through-Occlusion 3D Reconstruction via Wireless Shape Completion

- 版本：arXiv 2025；优先级：P2。
- 硬件与观测：多位置毫米波反射及物理约束。
- 输入输出：候选几何表面 → Transformer 补全 → 熵引导表面选择。
- 可借鉴点：适合研究物理约束与形状先验，属于室内机器人感知的后续扩展。
- 迁移限制：补全的隐藏表面是模型推断，不应无置信度地作为 SLAM 硬约束。
- 最小验证：先研究候选面与不确定性表达，再比较可观测表面和推断表面的误差。
- 资源核验：摘要已核对：以纯合成点云训练并迁移真实数据；未确认作者代码发布。
- [论文原文](https://arxiv.org/abs/2511.14152)。

### 10. mmCLIP: Boosting mmWave-based Zero-shot HAR via Signal-Text Alignment

- 版本：SenSys 2024；优先级：P2。
- 硬件与观测：人体活动毫米波信号与文本语义。
- 输入输出：雷达信号 → 活动类别。
- 可借鉴点：可作为动态人体语义分支的后续学习，借鉴信号与文本对齐方法。
- 迁移限制：输出是活动语义而非相机位姿或地图；不能作为 SLAM 精度基线。
- 最小验证：如需语义分支，先测未见动作类别的零样本识别，严格隔离训练与测试动作。
- 资源核验：作者仓库提供模型代码和预处理合成数据；不等于完整原始实测数据已验证。
- [论文原文](https://doi.org/10.1145/3666025.3699331) · [代码／作者项目](https://github.com/QM20/mmCLIP)。

### 11. Can WiFi Estimate Person Pose?

- 版本：2019 预印本；优先级：P3。
- 硬件与观测：三天线 Wi-Fi 发射端与接收端，CSI。
- 输入输出：Wi-Fi CSI → 单人人体关键点。
- 可借鉴点：可借鉴视觉伪标签与跨模态监督，当前 SLAM 方向只需了解。
- 迁移限制：该标题对应 WiSPPN；不能与另一篇 Person-in-WiFi 论文混为同一工作。
- 最小验证：只有确定转向 CSI 人体感知时再复现，先确认网卡驱动和 CSI 采集能力。
- 资源核验：原论文与作者测试代码已核对；阅读站 slug person-in-wifi 容易造成混淆。
- [论文原文](https://arxiv.org/abs/1904.00277) · [代码／作者项目](https://github.com/geekfeiw/WiSPPN)。

### 12. Through-Wall Pose Imaging in Real-Time with a Many-to-Many Encoder/Decoder Paradigm

- 版本：ICMLA 2019；优先级：P3。
- 硬件与观测：专用 RF 阵列与同步相机监督。
- 输入输出：RF 时序 → 连续人体骨架。
- 可借鉴点：可参考时序聚合及教师学生训练；对室内定位只有方法层面的启发。
- 迁移限制：此文为 Meng 等人的 2019 工作，不能当作 MIT CVPR 2018 RF-Pose。
- 最小验证：暂缓工程复现，先理解 CNN/RPN/LSTM 的时序分工与监督标签来源。
- 资源核验：原文身份已核对；未确认完整可复现代码。
- [论文原文](https://arxiv.org/abs/1904.00739)。

### 13. RFMask: A Simple Baseline for Human Silhouette Segmentation with Radio Signals

- 版本：2022 预印本；阅读站标为 TMM；优先级：P3。
- 硬件与观测：两个平面的毫米波 RF 观测与相机标注。
- 输入输出：RF 观测 → 人体轮廓 mask。
- 可借鉴点：为动态目标掩码提供方法启发，但需要匹配输入与额外监督。
- 迁移限制：不是现成的动态点云剔除器；原文承诺公开不等于本次已确认资源可下载。
- 最小验证：若开展动态 SLAM，先用简易速度筛选作基线，再评估学习 mask 的收益与静态误删。
- 资源核验：摘要已核对；作者代码和数据的实际可用性待确认。
- [论文原文](https://arxiv.org/abs/2201.10175)。

### 14. RFPose-OT: RF-Based 3D Human Pose Estimation via Optimal Transport Theory

- 版本：2022 提交；阅读站标为 TCSVT 2023；优先级：P3。
- 硬件与观测：RF 系统 + 多视角相机真值。
- 输入输出：RF 特征经最优传输对齐 → 三维人体姿态。
- 可借鉴点：可学习不同观测空间之间的特征对齐，SLAM 初期优先级低。
- 迁移限制：人体关键点空间与机器人位姿空间不同；最优传输并非直接解决雷达扫描匹配。
- 最小验证：暂作理论阅读；若转人体任务，复现跨环境与遮挡条件下的 MPJPE。
- 资源核验：摘要已核对；未确认公开代码与数据。
- [论文原文](https://arxiv.org/abs/2301.13013)。

### 15. Diffusion Model is a Good Pose Estimator from 3D RF-Vision (mmDiff)

- 版本：CVPR 2024；优先级：P3。
- 硬件与观测：毫米波雷达三维人体点云。
- 输入输出：含噪人体点云 + 结构/运动先验 → 人体骨架。
- 可借鉴点：可参考稀疏点云条件建模和时序一致性；不是雷达里程计论文。
- 迁移限制：pose 指 human pose；多步扩散推理的延迟需要单独评测。
- 最小验证：仅在人体感知分支复现，先跑预训练推理并报告 MPJPE、跨人泛化和延迟。
- 资源核验：论文与项目入口已核对；本次未运行代码。
- [论文原文](https://arxiv.org/abs/2403.16198) · [代码／作者项目](https://fanjunqiao.github.io/mmDiff-site/)。

### 16. Argus: Multi-View Egocentric Human Mesh Reconstruction Based on Stripped-Down Wearable mmWave Add-on

- 版本：SenSys 2024；优先级：P3。
- 硬件与观测：多视角可穿戴简化毫米波雷达，单节点 1 发 3 收。
- 输入输出：多视角复数点云 → 人体网格。
- 可借鉴点：能帮助理解多视角补偿低天线能力，当前定位建图方向可暂缓。
- 迁移限制：可穿戴自视角人体网格不等于环境地图；多节点同步与布局成本需要评估。
- 最小验证：若转可穿戴任务，先测单节点与多节点消融、顶点误差及佩戴变化影响。
- 资源核验：原文摘要已核对；未确认可直接使用的作者代码与数据。
- [论文原文](https://arxiv.org/abs/2411.00419)。

## 阅读站中需要纠正或谨慎引用的地方

1. **RF-SLAM 并非唯一论文名称。** 该站 slug `rf-slam` 指向 CartoRadar，正式会议为 MobiCom 2025，笔记 year 字段却为 2023。引用采用作者项目页，不沿用该字段。
2. **RadarSLAM 要区分版本。** 此专题对应 2020 年《Radar based Large-Scale SLAM in All Weathers》；RadarLab 原论文库保留 IJRR 2022《A Robust SLAM System for All Weather Conditions》。二者相关，但题名与年份不能混用。
3. **RF-Pose 的身份不能混淆。** 该站 `rf-pose-through-wall` 实为 Meng 等人的 many-to-many 工作，见 [arXiv:1904.00739](https://arxiv.org/abs/1904.00739)，不是 MIT CVPR 2018 RF-Pose，也不是普通 Wi-Fi 路由器即可直接复现的系统。
4. **Can WiFi Estimate Person Pose? 与 Person-in-WiFi 不能仅凭 slug 合并。** 此清单严格按前者原题名及 WiSPPN 仓库整理。
5. **mmNorm 是 MobiSys 2025 的对象级重建。** 笔记 year=2023 不宜直接引用；它以多位姿采样估计表面法向，不等同于隔墙看人或完整 SLAM。
6. **Wave-Former 摘要给出的管线是候选几何面、Transformer 补全和熵引导选择，使用纯合成点云训练。** 阅读站笔记中的“可能”“大概率”“从标题推测”等部分不是已核实结论，不能继续写成真实数据微调等确定事实。
7. **人体 pose 与机器人 pose 是不同任务。** mmDiff、RFPose-OT、Argus 输出人体骨架或网格，不输出机器人轨迹；不能拿 MPJPE 与 SLAM ATE 直接比较。
8. **毫米波抗烟雾不表示可穿透任意墙体。** 频率、带宽、材料、厚度、安装与采样方式均影响结果；旋转 SAR、Navtech 扫描图、前视 MIMO 点云和 Wi-Fi CSI 不可互换。

## 推荐的三条可执行实验

### A. 首个基线：可重复的室内毫米波里程计

目标：在一条固定轨迹上稳定输出位姿和误差，建立后续比较基准。

1. 确认输入字段、雷达坐标系、速度符号、时间戳单位与 IMU 外参。只拿到点云就从点云开始。
2. 固定静态空房间、直线、L 形、闭环四段序列；有条件时加入动态行人序列。公开数据先核对传感器类型与真值，不能将 Navtech 户外结果当作前视室内性能。
3. 固定体素、最大匹配距离、鲁棒核、采样率，运行简单配准与轨迹累积。几何退化时明确记录失败，不以删除困难帧改善均值。
4. 报告 ATE RMSE（有真值时）、RPE、终点漂移、丢失帧比例和每帧耗时。无真值时只能报告闭环误差等代理指标，不宣称绝对精度。
5. 以 RadarSLAM 学系统结构，以 milliEgo 学稀疏观测与融合；先建立同一数据划分，再尝试 IMU。

交付：数据清单、配置 JSON、固定评测脚本、轨迹 CSV、误差表、失败案例与环境版本。

### B. 前端增强是否真的改善 SLAM

目标：验证 RadarHD／milliMap 的几何补全是否对下游定位有益。

使用同一测试轨迹和同一配准器，比较原始观测、传统滤波和学习增强三组。除 Chamfer／地图几何误差外，必须同时看 ATE、RPE、跟踪失败和耗时；特别检查增强“生成了好看的墙面”却使错误匹配更确信的情况。按建筑或独立采集序列划分，避免相邻帧泄漏到训练与测试。先做预训练推理，确认有收益才投入重训练。

### C. 不确定性感知的室内建图

目标：借鉴 CartoRadar 的可靠性思想，而非照搬全部旋转成像系统。

在基线稳定后，对观测按距离、入射角、反射强度或经验残差建立可解释权重，比较等权与加权配准；报告动态行人、玻璃、走廊等失败场景。权重模型与评测数据分离，避免根据测试真值反调权重。PanoRadar／CartoRadar 的公开数据适合先读懂距离图和不确定性，但与现有雷达的观测兼容性仍需单独验证。

## 研究问题建议

当前最值得探索的是：**有限视场和稀疏静态结构条件下，如何利用 Doppler／IMU 与观测可靠性控制室内里程计漂移？** 第二候选是：**学习增强点云产生的错误结构，能否通过不确定性加权避免影响定位？** 这些是研究问题建议，不是已经验证的新颖性或论文结论；正式立项需补查近期相关工作。

## 与 RadarLab 平台的结合

论文管理保存优先级、收藏、阅读进度和自己的笔记；实验记录关联论文、输入数据、参数、结果、附件和失败原因。所有推荐保留原文链接和核验日期。公开网站只展示这里重新整理的摘要与索引，不复制阅读站整篇精读笔记或论文全文。

