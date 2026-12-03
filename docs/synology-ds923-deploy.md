# DS923+ 部署火麦

DS923+ 使用 AMD Ryzen R1600，使用 Linux amd64 镜像。项目以 Debian glibc 构建并运行 Node 24，锁定 pnpm 12.5.1，Linux 内安装 Sharp 原生依赖。现有 Supabase、私有 R2、登录和业务路径继续使用。此部署不含数据库服务或迁移步骤。

## 管理员授权后操作

1. 在 DSM 套件中心安装或启用 Container Manager。将项目源码与 Dockerfile、compose.yaml、.dockerignore 上传到独立共享目录。旧电脑的 node_modules、.next、日志、Git 历史和本地密钥无需复制。
2. 在同一目录把 .env.nas.example 复制为 .env，填入现有 Supabase 项目 URL、公开 key 和 R2 四项配置。R2 密钥通过安全渠道交给管理员，限制目录权限。R2 凭据只在运行时注入。变更公开 Supabase URL 或 key 后需重建镜像。
3. Container Manager → 项目 → 新增。工作目录指向源码根目录，选择 compose.yaml，完成并启动。若界面版本要求 docker-compose.yml，可将同一文件以该名称导入。构建需要访问 Docker Hub 和 npm。查看项目日志，健康检查应通过。
4. 推荐保留默认 127.0.0.1:13000。在 DSM 控制面板 → 登录门户 → 高级 → 反向代理，新建 HTTPS 入口，目标为 HTTP 127.0.0.1:13000，绑定受团队设备信任的证书。为该主机名设置局域网 DNS。代理需保留外部 Host，正确传递 X-Forwarded-Host / X-Forwarded-Proto，并允许至少 21 MiB 请求及充足上传超时。当前 cookie 上传按请求 URL 严格核对 Origin，必须通过真实 HTTPS 上传确认 DSM 转发兼容。不要临时放宽校验。
5. 如果只需临时 LAN 页面检查，可以把 FIREMAI_LISTEN_IP 设为 NAS 的局域网 IP，访问 http://NAS_IP:13000。使用 DSM 防火墙限制局域网来源。正式登录与扩展使用可信 HTTPS。无需开放 NAS 管理端口或做公网端口转发。
6. 同一 Supabase 项目在 Authentication → URL Configuration 加入实际 HTTPS 站点的 /auth/confirm 和 /auth/recovery。切换主站后再决定是否调整 Site URL。保留旧回调到回退期结束。用户在新地址通常需要重新登录。
7. 扩展当前构建默认指向旧 Vercel。正式切换时用原 Supabase 公开配置，把 EXT_WEBSITE_URL 设置为新的 HTTPS origin 并重建。核对 manifest host permissions 和信任来源，刷新扩展后测试上传与提示词。本次没有修改或重建扩展。抽样检查历史灵感的绝对旧域名地址，发现后单独规划兼容处理。相对图片路由随新站正常解析。

## 验收与回退

- 本地有 Docker 时，复制模板并填写测试配置，执行 docker compose config --quiet，再 docker compose up -d --build。用 docker compose ps、docker compose logs --tail 100 web 和 docker stats 检查。内存上限 1536 MiB 是初始建议，不是已测值。
- 首轮用隔离 Supabase/R2 或获准测试素材。验证未登录拒绝、登录/邮件回调、浏览私有图片、网站及扩展上传。用带 EXIF 的小图、接近 20 MB 的图和两张并发，确认方向、最长边 2400、不放大、WebP 83，记录空闲/峰值内存、容器重启和 HTTP 413/502。现有 Docker 引擎不可用，此处尚未实测。
- restart: unless-stopped 随 Docker 服务恢复。更新前保留上一版源码和有效镜像。故障时停用新入口，按计划恢复旧入口或上一镜像。数据库与 R2 保持原位置。不要使用项目 Clean/Delete 作回退。

## 正式内网入口与火麦助手

正式地址为 https://192.168.110.188:13002，DSM 转发至 HTTP localhost:13000。用户确认容器运行、HTTPS 登录、图片浏览及网页上传正常。火麦助手已用新地址重新构建，现有 Supabase 登录与 Bearer 上传机制保留。扩展本地 65 项测试、类型检查和构建通过，NAS 无效 Bearer 返回 403。真实扩展上传和邮件回调待验收。

Supabase Authentication → URL Configuration：确认 Site URL 是否应切换为上述正式内网地址，添加精确 Redirect URLs：
- https://192.168.110.188:13002/auth/confirm
- https://192.168.110.188:13002/auth/recovery

邮箱链接须从公司网络、使用已信任火麦 CA 的设备打开。旧站仍需使用时保留原回调。无须变更 Supabase 项目或 R2 连接。

## 已验收与后续更新

用户确认 HTTPS 网站及 NAS 版火麦助手实际使用正常，关闭 VPN 后内网可达。Supabase Site URL 和两个 Redirect URLs 已配置，密码重置邮件已正常收到，继续使用链接重置。

- 网站更新：负责人从已审核的提交制作覆盖包，管理员在低峰按原项目目录覆盖更新文件，保留现有 .env。在 Container Manager 对原项目构建并启动，再检查登录、浏览和测试上传。若 GUI 构建仍复用旧产物，使用原项目名和路径执行 docker compose build --no-cache web，成功后执行 docker compose up -d --no-deps --force-recreate web。保留上一版可用镜像。
- 插件更新：在开发机按正式 NAS origin 构建，核对 manifest、打开网站和上传地址，更新员工包中的 dist。一份员工包集中分发。员工在原路径替换 dist，再在扩展管理页重新加载并刷新网页。网站单独更新、地址和插件协议未变化时，无需重装扩展。
- 证书续期：同一 CA 签发新服务器证书时，仅管理员更新 DSM 的专用入口证书。只有根 CA 更换才分发新的信任包。
- 员工 ZIP 路径：D:/火麦项目资料/员工安装包/firefloat-employee-delivery-20261202/火麦员工安装包.zip。只分发这个 ZIP。证书私钥、R2 配置和项目 .env 各自留在受限位置。

## NAS 图片存储切换与回退

使用 compose.yaml 加 compose.nas-media.yaml。管理员先在实际卷准备独立私有目录（例如 /volume1/firefloat-media），将目录权限交给应用容器 UID/GID，并在该目录设置空文件 .firefloat-media-volume。设置 FIREFLOAT_NAS_MEDIA_HOST_DIR 指向该目录。保留旧 R2 配置。Linux 应用同时检查实际挂载点和标记，Compose 禁止自动创建宿主源目录。不要将媒体路径挂为公开静态目录。

先在隔离目录验证两张并发上传、磁盘保留空间、硬链接原子发布、目录 fsync 和容器重建后的双读。回退设置 FIREFLOAT_IMAGE_WRITE_BACKEND=r2，同时保留挂载及双读代码，已落盘的 NAS 图片仍能读取。发生未知提交结果时系统保留文件，不在请求内直接删除 NAS 对象。持久文件对账须以恢复一致的库快照为准，检查 asset_files.storage_key、inspirations.image_key 和清理队列，排除在途上传，先列清单再由管理员确认清理。重试遇到缺失文件或仍在保存的记录会拒绝假成功。对确认孤立项的修复和清理需要另行授权。

在同一停写窗口完成 Supabase 逻辑备份和 NAS 私有媒体目录备份，保留对应时间戳和哈希。保留历史 R2 对象与凭据。隔离恢复后逐键比对并抽样验证权限、下载与文件内容。

## 正式存储切换记录与备份节奏

2026-12-02 用户确认三个网页入口及现有扩展上传成功，并在 NAS 检查到 inspirations、stores、shared 落盘。正式目录 /volume1/docker/firefloat-storage-release/firefloat，媒体目录 /volume1/firefloat-media，容器挂载 /var/lib/firefloat/media。正式库归档 D:/火麦项目资料/数据库备份/nas-cutover-20261202-140347-119/production.dump 已通过归档和 SHA-256 检查。操作单的媒体归档路径为 /volume1/docker/firefloat-storage-release/cutover-backup/nas-media.tar，本轮未独立复核 NAS 文件。

建议每周及每次发布前，在低峰暂停写入，将 Supabase 逻辑备份和 NAS 媒体快照作为同一批次保存，记录时间、校验和、镜像版本及恢复路径。至少保留最近 4 个周版本及发布前备份，另存加密的独立副本。每季度在隔离环境联合恢复，检查路径、文件哈希、历史 R2 和权限。此为运维要求，尚未配置自动任务。

回退保留双读镜像及媒体挂载，将 FIREFLOAT_IMAGE_WRITE_BACKEND 改为 r2 后仅重建 web。权限、异常重试、完整清理机制及联合恢复尚未生产专项验证。
