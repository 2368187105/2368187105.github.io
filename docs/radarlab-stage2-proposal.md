# 第二阶段技术方案：复用主站身份的 RadarLab 云端同步（待确认）

2026-12-12。只调研、只提交文档；未改登录代码、数据库、RLS、Storage 或用户资料。禁止使用 service_role。本文替代上一轮文档中“另设认证 storageKey”的建议：要复用主站会话就不能换认证存储。

## 1. 已核实的现状与具体阻碍

- `src/lib/supabase/client.ts` 使用 `@supabase/ssr` 的 `createBrowserClient`，共享浏览器单例，注册主站密码恢复跳转。
- `src/app/login/page.tsx` 已支持邮箱密码登录／注册，登录后读取 `returnTo` 并调用 `safeReturnPath`。
- `src/lib/login-return.ts` 的路径白名单目前**没有 `/SJTU-mmWave-RadarLab/`**，直接使用该地址作为 returnTo 会回到首页。后续需在独立实现提交中明确增加该路径并测试恶意站外跳转仍被拒绝，不能假定已经兼容。
- 已安装 `@supabase/ssr` 的源码确认：`createBrowserClient` 的会话由 cookie adapter 管理，默认 cookie path 为 `/`、SameSite=Lax；不是简单读取 localStorage 的 `sb-…` 字符串。需匹配原项目 URL、cookie 名、编码和分块方式。RadarLab 与主站同源，具备复用条件。
- 主站公开 URL/publishable key 由构建环境注入。静态 `public/SJTU-mmWave-RadarLab/` 本身没有该桥接模块，不能直接引用未编译的 TypeScript，也不能手工解析 cookie／拷贝 token 到 URL。
- 仓库迁移包含学习排名、错题、周计划、测评，均不应复用作科研表。本次没有生产数据库只读连接，仓库迁移不代表线上实际 schema；实施前仍需只读盘点表、RLS 与 bucket，查询见 `radarlab-cloud-sync.md`。

## 2. 建议认证接入

保留独立静态入口，通过构建生成一个同源、固定版本的浏览器 auth bridge，复用与主站相同的 `createBrowserClient` 配置和恢复规则。仅注入 URL 与 publishable key；绝不注入 secret、service_role 或数据库连接串。不要改主站客户端的现有行为。

用户在 RadarLab 点击登录后走 `/login/?returnTo=%2Fradarlab%2F`。先完成上述白名单补充。加载时通过 SDK 获取会话并校验用户，订阅 Auth 事件；退出或切换用户立即暂停同步、清空当前用户内存视图与签名 URL。处理跨标签页、token 过期、刷新失败、密码恢复流程；不要创建第二个竞争刷新同一 session 的手工逻辑。

登录本身不上传任何实验或附件。访客记录保持本地；第一次同步显示变更清单，允许仅同步笔记／指定实验／指定附件。账号身份不作为浏览器过滤器使用，真实授权由数据库和 Storage RLS 执行。

## 3. 独立数据模型（设计，未建表）

| 表 | 字段与唯一性 |
|---|---|
| `radarlab_paper_states` | `(user_id,paper_id)` 主键；read/favorite/notes、version、updated_at、deleted_at |
| `radarlab_papers` | `(user_id,id)` 主键；个人标题、原文 URL、研究分类、version、deleted_at |
| `radarlab_experiments` | `(user_id,id)` 主键；paper_id、parameters JSON 对象、configuration、software、results、version、deleted_at |
| `radarlab_attachments` | `(user_id,id)` 主键；experiment_id、object_path、original_name、size、sha256、upload_status、version、deleted_at |
| `radarlab_sync_operations`（可选） | `(user_id,operation_id)`，支持上传和重试幂等；限额和保留期 |

`user_id` 引用 Auth 用户。附件用 `(user_id,experiment_id)` 复合外键指向同一用户实验，禁止用户 A 的附件绑定用户 B 的实验。长度、JSON 类型、URL、文件大小和总配额在服务器再次验证。公共论文目录继续作为版本化静态 JSON，用户状态以稳定 ID 关联。

## 4. RLS 与 Storage

四类表开启 RLS；anon 无权访问。对 authenticated 分别授予必要 SELECT／INSERT／UPDATE／DELETE 权限，策略均限定 `(select auth.uid()) = user_id`，写入同时设置 `WITH CHECK`，索引以 user_id 开头。版本号、updated_at 由受控数据库函数／触发器产生，不相信客户端时间。RPC 优先用 invoker 权限，若必须采用 definer，则固定 search_path、撤销默认执行权限、再次校验 auth.uid()。

私有 bucket `radarlab-private`，路径固定为 `uid/experiment_uuid/attachment_uuid`，原文件名只作元数据。Storage 策略同时验证 bucket、路径首段等于 auth.uid() 和该用户有对应实验，不只信任客户端提交的 owner 字段。下载使用 authenticated 请求或短时签名 URL；不存公开永久地址，不在日志或分享链接中输出 token。签名 URL 过期／退出后立即弃用。

上传采取 `pending metadata → private upload → checksum verification → finalize` 状态机；失败可幂等重试，只有完成状态才呈现“已同步”。不覆盖已有对象，替换附件生成新 UUID；孤立对象按用户授权的清理流程回收。文件仍留 IndexedDB 作离线副本；云配额不足不删除本地数据。

## 5. 本地合并与冲突

IndexedDB 增加按用户分区的 outbox、baseVersion、操作 UUID 和游标。初次导入本地副本前导出可回滚备份；保留访客副本和附件哈希。主站退出或切账号时，当前 outbox 仍绑定原 user_id，禁止上传到新账号。

每次写入使用 compare-and-swap：仅当云端 version=baseVersion 才更新并递增。版本冲突时三方比较基线／本地／云端：独立字段可自动合并；同一笔记或实验字段两边均修改时，保留两个版本，让用户选择或另存。不要使用客户端“最后更新时间较新就覆盖”。read/favorite 也需明确冲突选择，不能用布尔 OR 导致取消收藏永远无法同步。

删除先用 tombstone；上传与下载都传播删除标记。离线设备不能复活已删除数据。附件按 UUID+hash 去重，不把同名文件当同一内容。数据库元数据与对象存储不在同一事务，故通过上述状态机处理断网、崩溃和部分失败；所有重试使用操作 UUID 防止重复。

## 6. 实施顺序与验收

确认方案后：先生产结构只读核验与备份 → 隔离环境 additive migration 和 RLS 双用户测试 → 同源登录桥接与主站回归 → 仅论文状态同步 → 实验与附件显式迁移 → 冲突处理与离线测试 → 小范围启用。每步保留本地模式和回滚开关；不改数学站业务表、策略、学习时长逻辑。

验收必须覆盖：匿名拒绝；用户 A 无法读写 B 的所有行与对象；伪造 user_id／实验 ID 拒绝；主站登录恢复跳转；过期 token；双标签页退出；双设备同字段冲突；重复导入；断网上传；附件配额失败；删除传播；取消收藏；切账号无串写。未通过不得启用生产同步。

待用户确认的范围：同意复用主站 cookie 会话与登录页、独立业务表和私有 bucket、默认不自动上传、冲突保留双方版本。**本提交不包含迁移 SQL 或启用代码，确认后再开发。**

参考：[Supabase SSR 客户端](https://supabase.com/docs/guides/auth/server-side/creating-a-client)、[Storage RLS](https://supabase.com/docs/guides/storage/security/access-control)。认证存储细节还以本仓库锁定版本源码为准。

