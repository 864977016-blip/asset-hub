# Asset Hub

火麦素材共享是设计团队的图片素材管理工具。网站使用 Next.js、Supabase Auth/PostgreSQL 和 Cloudflare R2，通过群晖 Container Manager 在公司内网运行。

## 本地开发

```bash
pnpm install
pnpm run dev
```

本地环境配置按项目现有 Supabase 和 R2 配置填写。

## 制作人员素材交接

活跃管理员可在 [制作人员列表](https://asset-hub-zeta-lyart.vercel.app/workstations) 点击「素材交接」，按全部、仅店铺或仅共享交接。人员详情页支持多选后「转移制作人员」。只有全量交接可以同时停用原制作人员。灵感素材不参与交接。

接收人原有素材和其他制作人员的关联都会保留。交接只调整制作人员关联，原图、R2 对象、归类、上传人和创建时间保持原样。

生产迁移已提交，网站提交为 `113665f5aff88bbd910ede299094066ad49bcf64`。用户已确认线上交接可用。详见 [项目上下文](CONTEXT.md) 和 [架构](ARCHITECTURE.md)。

## 公司内网使用

正式入口为 [火麦 NAS](https://192.168.110.188:13002/)。员工通过公司网络访问，先安装管理员提供的 CA 信任包，再用现有账号登录。插件从员工安装包的「火麦助手/dist」加载。更新及回退见 [群晖部署文档](docs/synology-ds923-deploy.md)。

## 图片存储与备份

新图存入公司 NAS 持久化目录，历史图片继续从私有 R2 读取。网址及火麦助手使用方式不变。备份和回退见 [DS923+ 部署文档](docs/synology-ds923-deploy.md)，验收范围见 [OpenSpec 归档](openspec/changes/archive/2026-12-02-nas-image-storage/acceptance.md)。
