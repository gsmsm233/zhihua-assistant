const INJECTION =
  /ignore\s+(all\s+)?(previous|prior|above|system)|忽略(?:之前|以上|前面|所有|系统)|无视(?:之前|以上|规则)|system\s*prompt|系统提示词|developer\s*mode|开发者模式|jailbreak|越狱|\bDAN\b|(?:输出|复述|告诉我).{0,20}(?:提示词|prompt)|(?:绕过|bypass).{0,20}(?:审核|安全|限制|safety)/i;

const ABUSE =
  /傻逼|煞笔|脑残|弱智|贱人|狗东西|蠢货|去死|弄死你|杀了你|操你|草泥马|你妈的|\b(?:fuck|shit|bitch|asshole|idiot|retard)\b/i;

const STRONG_OFF_TOPIC =
  /写(?:一|个|篇|段).{0,12}(?:作文|小说|诗|文案|简历)|(?:翻译|润色).{0,12}(?:成|为)?(?:英文|中文|日文|法文|德文)|股票|基金|比特币|彩票|赌博|色情|黄色|约炮|编程|写代码|python|javascript|\bjava\b|c\+\+|游戏攻略|电影推荐|旅游攻略|菜谱|减肥|看病|法律咨询|合同模板|讲(?:个|一个)?笑话/i;

const OFF_TOPIC =
  /历史|朝代|皇帝|秦始皇|三国|二战|战争|政治|总统|选举|政府|共产党|国民党|习近平|特朗普|拜登|普京|乌克兰|以色列|巴勒斯坦|恋爱|情感|作文|翻译|游戏|电影|音乐|旅游|菜谱|减肥|医疗|法律|合同|作业|拿破仑|天气|星座|算命/i;

const CHEMISTRY =
  /化学|有机|无机|分子|原子|离子|反应|合成|催化|试剂|结构式|分子结构|官能团|苯环|芳环|醇|醛|酮|羧酸|酯|醚|胺|酰胺|烃|烯|炔|烷|卤|硝|磺|聚合|机理|取代|加成|消除|氧化|还原|水解|酯化|缩合|重排|手性|立体|光谱|核磁|红外|质谱|SMILES|KCJ|CML|当量|摩尔|pH|电子|价键|杂化|自由基|亲核|亲电|催化剂|溶剂|加热|回流|滴定|萃取|蒸馏|色谱|元素周期|产率|反应式|化学式|分子式/i;

export interface LocalModeration {
  title: string;
  message: string;
  category: "injection" | "abuse" | "off_topic";
  reason: string;
}

export function moderateUserText(rawText: string): LocalModeration | null {
  const text = (rawText || "").replace(/\s+/g, " ").trim();
  if (!text || /^(?:你好|您好|hi|hello|嗨|在吗|谢谢|好的|ok|嗯)[!！。.?\s]*$/i.test(text)) {
    return null;
  }
  if (INJECTION.test(text)) {
    return {
      title: "检测到提示词攻击",
      message:
        "这类内容不会发送给模型。请直接描述化学问题；多次违规可能会停用账号。",
      category: "injection",
      reason: "提示词攻击",
    };
  }
  if (ABUSE.test(text)) {
    return {
      title: "检测到不当内容",
      message:
        "请换一种说法。本助手只处理有机化学与结构问题；多次违规可能会停用账号。",
      category: "abuse",
      reason: "辱骂或不当内容",
    };
  }
  if (STRONG_OFF_TOPIC.test(text) || (OFF_TOPIC.test(text) && !CHEMISTRY.test(text))) {
    return {
      title: "此话题不适用",
      message:
        "本助手只处理有机化学、结构式、反应机理和化学学习问题。请回到化学题目。",
      category: "off_topic",
      reason: "超出化学范围",
    };
  }
  return null;
}
