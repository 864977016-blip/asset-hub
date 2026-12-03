## ADDED Requirements

### Requirement: 双存储兼容
网站 SHALL 在现有认证、成员和 RLS 检查通过后，通过原 URL 返回对应位置的图片。

#### Scenario: 读取历史素材
- **WHEN** 活跃成员请求有权访问且键为旧 R2 格式的图片
- **THEN** 网站从 R2 返回现有对象内容

#### Scenario: 保存新图
- **WHEN** NAS 写入已启用且获授权的用户通过网页或已有插件上传
- **THEN** 网站保持 Sharp 20 MB、EXIF、最长边 2400 px、不放大和 WebP 83 规则，并使用 NAS 持久目录

### Requirement: 不完整保存处理
网站 SHALL 在仅有部分写入时保留可重试或可对账的状态。

#### Scenario: 写满或挂载不可用
- **WHEN** NAS 文件无法安全提交
- **THEN** 客户端不得收到成功结果，不得落入容器层或自动写回 R2

#### Scenario: 删除与转换
- **WHEN** 用户删除素材或改变素材归属
- **THEN** 仅无引用文件进入提交后的清理，改变归属不会复制或重新上传图片
