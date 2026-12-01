# 项目内置有机技能

同步基准：全局 kekule-organic-reaction-schemes，2026-11-11 organized-1。

## 两个入口

- kekule-organic-reaction-schemes.md：做题表达主规则；references/ 包含逐步合成、原生序列化、电子机制与原件评测协议。
- organic-lab-report.md：实验报告字段、数字列、可编辑结构嵌入和危险品边界。与全局 references/lab-report-json.md 同步；并非将做题规则当成实验报告 schema。

## 真正发送给模型的内容

organic.ts 组装提示词。前端/API 模型不能打开本机 Markdown 链接，所以代码将做题主规则、四份引用规则、模板说明与一个完整通用组件板直接附入 ORGANIC_SKILL；实验规则单独附入 lab-skill。关闭 skill 开关时不注入这些载荷。

完整 HCl 解答只存放在 templates/organic-mechanism/HCl-mechanism-example.json，不默认注入。旧资产 native-example.kcj 未随本次同步复制或注入。通用模板不是反应答案，不能照抄其无关对象或固定步骤数。

普通聊天可用结构代码块；要求原生文件/JSON 时只给 JSON 本体。实验报告、教师出题、字段修改任务继续使用各自的结构化外壳，不额外插入结构代码块。教师出题模板本来允许题干、评分文字，不受“答案画布无讲解”限制。

## 来源与验证

sync-manifest.json 记录同步文件哈希；organic.ts 是项目特有的装配适配层，不是全局 skill 原文件。更新全局规则后需要重新同步项目快照并运行检查，不会自动跟随更新。

执行 node tools/check-organic-skills.mjs（从项目根目录）检查：规则实际注入、完整答案排除、冲突默认移除、同步哈希、技能开关以及实验/出题/修改提示词。2026-11-11 已通过；node tools/build.mjs 的 TypeScript 和 Vite 生产构建也已通过。

本次没有新模型测试、目标平台导入、判分或浏览器验收，没有修改历史模型原件。此同步不等于把 Studio 数据模型升级成平台完整导入适配器：原生导出字段类型、危险品选择器和重新编辑等仍需单独核对。后续模型测试按 references/model-test-protocol.md 执行。
