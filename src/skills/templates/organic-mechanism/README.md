# 原生组件与示范目录

目标版本：Kekule 1.0.5.26110400；当前验证局限于原生解析、独立渲染和部分反应提取，未验证平台评分。

|文件|类别|用途与边界|独立评测|
|---|---|---|---|
|mechanism-template.json|完整组件板 ChemSpace|乙烯/H+电子绑定，加若干独立组件；不是合理完整反应，必须删除无关对象|可读|
|electron-attachment-example.json|完整 owner 示例|电子对弯箭真实绑定；复制孤立弯箭会丢失引用语境|可读|
|EtONa-reagent.json|单独 Molecule 组件|真实乙氧负离子+钠离子，折叠标签 EtONa；不能仅替换标签冒充别的试剂|可读|
|HCl-reagent.json|单独 Molecule 组件|分子式型 HCl，不能当作任意分子图|可读|
|Cl-minus-reagent.json|单独 Molecule 组件|Cl(-)原子|可读|
|reaction-arrow.json|单独 glyph 组件|普通步骤箭头，不是电子推动箭头|可读|
|HCl-mechanism-example.json|完整解答示范|1-甲基环己烯酸加成；仅用于教学/制作，不代表其他题机制|禁止读取|
|template-index.json|索引/资产哈希|已知组件及兼容限制|可读；文件名提及不等于允许读取完整解答|

## 必守规则

- 实际答案为完整 ChemSpace；组件文件不是可独立交付的整题答案。
- 标签与隐藏图必须一致；不把 Et 当普通元素，也不画虚假的 O-Na 共价键。
- customRtLabel 是 RichText 对象；用于需提取的化学试剂不能使用普通 TextBlock。
- donor/receptor 与箭头须同 owner；coordStickTarget 是 owner 索引路径。重排/拓扑修改后必须重建并验证。
- 不复制旧 IDs 导致实际场景实例冲突；不要把原生内联引用副本误作独立实例。
- 模板提供语法与组件，不提供新题答案。不得强行套用三结构两步，或把所有机理画成相同箭头模式。
- 反应式、逐步合成题、电子推动历程、实验报告不是同一种输出任务，先辨别需求。

## 已知覆盖边界

已做示范：离子表示的 HCl 加成、电子对弯箭、EtONa 化学对象识别。自由基单电子箭头、重排、复杂共振、立体化学、多环/大分子、多行长机制等仍需新题验证。普通温压 TextBlock 的显示不代表平台会把它提取为语义条件。
