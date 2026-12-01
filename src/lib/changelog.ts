export const UPDATE_5_0_MD = `# 智化小助手 5.0 更新

> 本机试用版更新日志 · 2026-11-29

## 接入方式

- 新增 **个人 API** 模式：可填写自己的 Base URL 和 API Key
- 个人 API 不消耗团队额度，Key 只保存在本机
- 团队账号模式保持不变，仍由服务端托管 Key 和额度

## 模型

- 新增 **Claude Haiku 5.5** 独立入口
- 新增 **Muse Spark 1.3 Contributor** 独立入口
- 两个模型均使用完整高级提示词
- 普通池继续使用 DeepSeek / GLM / GPT-6 Luna / MiMo / MiniMax

## 画板

- 修复导入 JSON / KCJ 后无法导出的问题
- 原生 ChemSpace 保持原结构导出，不再强制重包
- 裸分子和旧格式对象增加兼容包装
- 修复部分画板点击“问 AI”时报 \`KCJ $\` 的问题

## 账号

- 支持邀请码注册和邀请奖励
- 额外额度在周额度用完后使用，可跨周保留
- 邀请码每人独立、可重复使用

## 已知说明

- Muse Spark 1.3 会先消耗 reasoning tokens，回答速度可能慢于 Claude
- 非 VIP 账号的高级模型仍有每日次数限制
- 5.0 APK 安装包尚未重新打包，当前为本机试用版
`;

// Backward-compatible alias for older imports.
export const UPDATE_4_9_MD = UPDATE_5_0_MD;
