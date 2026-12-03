# NAS 图片存储验收归档

正式切换已完成。用户确认三个网站素材入口和现有火麦助手均能上传，并通过 SSH 确认 inspirations、stores、shared 三类新图片写入 NAS。历史 R2 保留，本次未搬迁或批量删除。

已核验：生产存储键四项零冲突（用户提供）、NAS 独立文件系统验收（挂载、并发写入、容器更换后读取、文件级备份恢复），以及正式数据库备份归档可读且 SHA-256 匹配。DSM 报告 PIDs limit 不支持，测试进程数上限未实际生效。

尚未完成生产专项验证：权限与停用账号的边界、异常重试与未知提交对账、完整无引用清理、数据库与 NAS 文件联合恢复。生产 Logo／手册写入、复制、下载与素材转移未单独验收。独立文件恢复不能代替联合恢复。

正式部署路径 /volume1/docker/firefloat-storage-release/firefloat，媒体 /volume1/firefloat-media，容器 /var/lib/firefloat/media。候选镜像 sha256:11af4317533e6d9b294713ddc2c133d0d999b9a6d0ee1418191c4f573bc9bf0f。正式库备份 D:/火麦项目资料/数据库备份/nas-cutover-20261202-140347-119/production.dump。操作单约定 NAS 同窗归档为 /volume1/docker/firefloat-storage-release/cutover-backup/nas-media.tar，本轮未连接 NAS 独立复核该文件。

回退保留双读镜像和挂载，只将写入配置切为 r2 后重建 web。已写入 NAS 的图片继续使用原键。
