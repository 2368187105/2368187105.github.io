# RadarLab 云端账号与同步评估

日期：2026-12-12。结论：可继续使用现有 Supabase 项目和 Auth，但 RadarLab 应拥有独立业务表与 Storage bucket；当前版本保持本地模式。本次未获得生产数据库管理连接，**只核对了仓库中的结构，未验证生产 schema，也未执行任何数据库迁移或云端写入**。

## 已检查的现有结构

- `src/lib/supabase/client.ts` 使用 `@supabase/ssr` 的浏览器客户端，读取 `NEXT_PUBLIC_SUPABASE_URL` 与 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`；认证回调还处理数学站密码恢复。
- `supabase/migrations/202610210001_learning_rankings.sql` 定义学习排名、学习时长等表，并引用已有 `practice_attempts`。
- `supabase/migrations/202610210002_learning_workspace.sql` 定义 `mistake_reviews`、`mistake_review_events`、`weekly_review_plans`、`chapter_assessments` 及 owner RLS。
- `docs/learning-workspace.sql` 为学习工作区结构资料；不能据此认定线上已完全应用。
- Pages 构建从 Actions secrets 注入公开客户端配置。静态 RadarLab 当前不注入配置，不读取或展示任何密钥。

这些表保存数学学习业务；RadarLab 不复用它们来存笔记或实验，也不改变它们的 RLS、函数和数据。

## 上线前的只读核验

由拥有生产只读权限的连接执行以下查询，先确认实际结构、RLS 与 bucket；不读取用户笔记、学习记录或密钥。

```sql
select table_schema,table_name,column_name,data_type,is_nullable
from information_schema.columns
where table_schema='public' order by table_name,ordinal_position;

select n.nspname,c.relname,c.relrowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r';

select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_policies where schemaname in ('public','storage');

select id,name,public,file_size_limit,allowed_mime_types from storage.buckets;
```

另从 Supabase 控制台核对 Auth Site URL 与 redirect allowlist，保留数学站原地址；新增的 RadarLab 回调必须是固定允许路径，不能接受任意外站跳转。

## 建议的独立数据结构（设计，尚未建表）

| 新资源 | 关键字段 | 约束与隔离 |
|---|---|---|
| `radarlab_paper_states` | `user_id`, `paper_id`, `read`, `favorite`, `notes`, `version`, `updated_at` | `(user_id,paper_id)` 主键，owner RLS |
| `radarlab_custom_papers` | `id`, `user_id`, `title`, `url`, `version` | 独立个人论文，与公开索引分开 |
| `radarlab_experiments` | `id`, `user_id`, `paper_id`, `parameters jsonb`, `results`, `version`, `updated_at` | 参数必须为对象；字段长度与总量限制 |
| `radarlab_attachments` | `id`, `user_id`, `experiment_id`, `object_path`, `name`, `size`, `sha256` | owner 约束，关联同一用户实验 |
| `radarlab-private` bucket | 路径 `user_id/experiment_id/file_uuid` | private，owner Storage RLS，按需短期签名下载 |

所有表对 `authenticated` 的 SELECT/INSERT/UPDATE/DELETE 都限定 `(select auth.uid()) = user_id`，INSERT/UPDATE 还要求 `WITH CHECK`。默认不给 anon 访问，不使用公开 bucket，不把邮箱写入公开论文数据。客户端只使用 publishable key；**service_role、secret key、数据库连接串不得进入静态文件、日志、提交或构建产物**。

## 账号和同步流程

1. 保留独立 `/SJTU-MmWave-RadarLab/`。初次访问无需登录；明确显示本地模式。使用单独 storageKey 的 Supabase 浏览器客户端，避免改动数学站现有认证回调。
2. 正式接入前核对现有 Auth 配置；可选邮件 OTP 或现有账号密码登录。密码恢复继续走已验证的数学站流程，不能由 RadarLab 另写不兼容回调。
3. 登录不自动上传所有本地资料。显示待上传论文、笔记、实验和附件数量，用户选择后迁移；本地副本和 JSON 备份保留。
4. 行级同步使用版本号进行 compare-and-swap；冲突保留本地和云端两个版本供用户处理，不能简单“最后写入覆盖”。删除用 tombstone 并同步，避免旧设备把已删记录恢复。
5. 附件先上传私有对象，成功后事务性写入元数据；失败时重试或清理孤立对象，不提交公开永久 URL。大数据集只存路径和校验值，限制配额。
6. 退出或切换账号后清理内存中的该账号数据，不把上一个账号的缓存同步到新账号。离线记录按用户分区，访客记录只在明确导入时归属账号。

## 必需验收

- 两个测试账号互相无法读取、覆盖、删除对方行和附件；匿名请求失败。
- 登录、退出、刷新、过期会话、密码恢复保持原数学站可用。
- 双设备离线编辑冲突、断网上传、附件失败、导入重复、账号切换均不丢数据。
- 新 schema 先在隔离环境做迁移与回滚验证，生产先备份再执行 additive migration。当前提交不包含可自动应用的迁移，以免工作流意外更改生产结构。
- GitHub Pages 静态导出保持可用，RLS 在服务端实施，不能依靠前端筛选保证隔离。

官方参考：[密码认证](https://supabase.com/docs/guides/auth/passwords)、[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)、[Storage 访问控制](https://supabase.com/docs/guides/storage/security/access-control)。
