# 智化小助手

有机化学 AI 垂直工作台，支持 Web、iPad 布局和 Android（Capacitor）。

当前版本：**5.0.0**

## 功能

- 有机化学问答、合成路线、反应机理和结构式生成
- 内置 Kekule.js 结构画板，可编辑、导入/导出 KCJ / CML / MOL
- 内置有机化学 Skill 和实验报告 Skill
- **个人 API 模式**：填写自己的 OpenAI 兼容 Base URL 和 API Key
- 普通池 / 高级池模型选择
- Claude Haiku 5.5、Muse Spark 1.3 等模型入口

## 个人 API

在「设置」中填写：

```text
Base URL: https://your-api.example.com/v1
API Key:  sk-...
```

前端会把完整的有机化学 Skill 注入 `system` 消息，然后直接请求该 OpenAI 兼容接口。Key 只保存在本机 `localStorage`，不会上传到任何团队服务端。

## 开发

```bash
npm install
npm run build
npm run preview
```

默认地址：

```text
http://127.0.0.1:8787
```

## Android

需要 JDK 21、Android SDK 和 Gradle：

```bash
npm run apk
```

输出在 `release/`。

## Skill

有机化学 Skill 位于：

```text
src/skills/organic.ts
src/skills/kekule-organic-reaction-schemes.md
src/skills/organic-lab-report.md
src/skills/references/
```

个人 API 模式在前端注入：

```text
src/lib/newapi.ts
```

## 安全

- 不要把真实 API Key、账号数据库、服务器 IP、SSH 凭据提交到仓库
- 个人 API Key 只保存在用户本机
- 本公开版本不包含团队服务端、NewAPI 集成、账号数据库或部署配置

## License

MIT
