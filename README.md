# dsh-sidebar-preview

简体中文 | [English](./README.en.md)

DSH Web GUI 右侧文件侧边栏插件（`@linxin666/dsh-sidebar-preview`）。

在对话中点击「产出文件」即可在右侧侧边栏查看文件内容，无需离开聊天界面。

## 功能

- **右侧侧边栏面板**：会话产出文件列表 + 搜索 + 预览
  - 代码预览（带行号）
  - Markdown 渲染
  - 图片预览（PNG/JPG/GIF/WebP/SVG 等）
  - 目录浏览
- **消息底部「产出文件」chips**：点击任意文件直接在侧边栏打开（接管系统自带文件行）
- **任务进程**：统计当前会话任务（当前目标 + todo 列表，含进行中/已完成计数）
- **产物**：当前会话产出的全部文件
- **交互**：会话头部「📂 侧边栏」按钮开关；点击对话区域自动收起；收起后右侧边缘保留竖条把手可重新展开
- **设置页**：设置 → 插件 → 侧边栏（面板宽度、chips 数量、点击自动打开）

## 安装

本机开发安装（`link:` 到本地目录）：

```bash
# 1. 构建
cd sidebar-preview && pnpm install && pnpm build

# 2. 挂入 profile
# 在 ~/.dsh/profiles/web/package.json 的 dependencies 添加：
#   "@linxin666/dsh-sidebar-preview": "link:/绝对路径/sidebar-preview"
# 并在 dsh.profile.bundles 列表添加 "@linxin666/dsh-sidebar-preview"
cd ~/.dsh/profiles/web && pnpm install
```

重启 DSH 后生效（host 半部分注册 `/sidebar-preview/read` 路由，client 半部分注册侧边栏 UI）。

## 结构

```
src/index.ts          # Host：/sidebar-preview/read 路由（经 DSH fs 服务读文件）
src/client/index.ts   # Browser：侧边栏面板、chips、任务进程、设置卡片
cordis.patch.yml      # 插件行插入定义
```

文件读取经 DSH `fs` 服务（尊重沙箱策略），仅限 localhost，2MB 大小上限、大文件截断、二进制/图片分类处理。

## License

BSD-3-Clause
