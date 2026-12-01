# Organic skill 使用入口

版本：2026-11-12 same-source-board-1。普通问题必须提供画板外讲解及同源关联的可编辑 KCJ 画板；用户编辑后再问，必须携带当前完整 fullboard。合成/历程原生画板不是自动判分保证。实验教师示范按 references/lab-report-json.md 保留完整全英文正文，默认 Teacher Demonstration Standard 仅作报告标题状态后缀，不进入画板，不使用预览草稿措辞。

## 先选任务

|任务|必读规则|参考资产|
|---|---|---|
|普通聊天：讲解 + 同源可编辑画板|references/stepwise-synthesis-json.md|单次回答 scheme → 程序生成关联 KCJ；再问携带当前完整 fullboard|
|合成题：产物/中间步骤|references/stepwise-synthesis-json.md + references/native-kcj-format.md|templates/organic-mechanism/ 中需要的组件|
|反应历程：电子推动|上述两份 + references/reaction-mechanism-templates.md|完整电子绑定示例与所需组件|
|实验报告|references/lab-report-json.md|实际报告原生空白导出；不要使用合成答案外壳|
|独立模型评测|上述适用规则 + references/model-test-protocol.md|只提供通用组件；排除完整解答示范|

没有通用的固定反应步骤数。根据新题推导，不照抄 HCl 示例的三结构两步。未验证过的反应类型须明确标为待验证，不能套用已验证结论。

## 资产分层

1. **通用格式/组件**：templates/organic-mechanism/mechanism-template.json 是组件板，不是反应答案；electron-attachment-example.json 展示完整 owner 内的电子箭头绑定。单独的 reagent/arrow JSON 是组件，不是完整导入答案。
2. **完整解答示范**：templates/organic-mechanism/HCl-mechanism-example.json 仅供教学/制作参考。独立解题测试禁止读取。
3. **旧版格式样本**：assets/native-example.kcj 是旧版乙酰乙酸乙酯格式标本，含与新题无关内容，不是答案模板；默认独立评测不提供它，确需格式对照时须记录放行，不能拷贝旧题化学内容或说明文字。
4. **实验报告规则**：独立分支，不得与题目答案 JSON 混用。

模板明细、适用性及限制见 templates/organic-mechanism/README.md。所有资产均是已知版本的参考，平台更新后须重新核对。

## 明确区分输出模式

- **生产普通聊天**：讲解留在画板外。模型可输出一次含分子 SMILES、`reagentStructures: [{label, smiles}]` 的 `scheme`，由程序从同一来源生成并关联可编辑原生 KCJ；不得另调模型独立生成第二份化学答案。用户编辑画板后再问，发送当前完整序列化 `fullboard`，不是初始画板、旧 scheme、截图或选区。
- **Desktop 严格原生模式**：模型自行输出完整 `Kekule.ChemSpace` JSON 和坐标；不接受 scheme/proposal 代替原生文件。
- **电子推动历程**：模型须提供 `nativeKCJ`，含真实化学结构和正确锚定的原生电子箭头；程序不得从 SMILES 自动发明历程或电子流。
- **制作模式**：可以自检并修订；若修改他人/模型交付，先获授权、另存修订版，不覆盖原件，记录改了什么。
- **独立原始模型评测**：模型自行完成后封存原件；收集者只读检查，失败也交付。禁止代转换、补步骤、改坐标、修箭头或重存 JSON。若另测程序派生画板，在画板外单独标明 program-derived，保留原始答案不变，不将派生产物冒充 raw。

## 输出与验收

所有导入画板（含普通聊天、合成/历程、实验报告内嵌画板）只含真实原生化学结构、原生反应箭头及适用的电子推动箭头、必要短物理条件。禁止讲解、标题、名称图注、步骤长文、版本/模型名；TextBlock 化学方程式不能代替实际原子/键。试剂必须是相应原生图，紧凑子基团显示标签必须与隐藏真实图及电荷一致。严格模式交付 .json/.kcj 原件；普通聊天交付画板外讲解及同源关联 KCJ；验证说明另存。实验报告正文不受画板无文字规则限制：使用独立报告字段，保留正常完整英文原理和教学正文；教师示范默认仅报告标题以 Teacher Demonstration Standard 作状态后缀，不添加 Draft/Version2，安全操作仍写入实际步骤。

检查分层：JSON/结构 → 目标解析 → 独立渲染与视觉检查 → 化学语义检查 → 平台反应提取 → 用户授权的实际导入/判分。各层独立报告 passed/failed/not-run，不把某层通过当作其他层通过。检查不能修改真实答题控件，禁止提交。

## 后续 V4 Pro 测试指令

> 使用 opencode-go/deepseek-v4-pro。读取本 skill 的 START-HERE.md、适用规则和通用组件，不读取完整解答示范、历史答案或其他模型输出。按用户原题独立识图、解题并生成无包装原生 Kekule.ChemSpace JSON。默认不写文字讲解，保留原题形状；只有题目要求中间步骤/反应历程时按其要求展开。自行完成前可自检。最终写入本次指定目录 answer.raw.json，报告实际使用的资料和自行验证情况。交付后封存，收集者只读检查，不修复、不提交。题图关键信息不清时先询问，不猜测。

输出路径、输入题图、模型路由及测试类型每次单独记录。不要默认为上一题、上一目录或其他提供方。
