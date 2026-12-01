import { useEffect, useState } from "react";
import {
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  Gift,
  KeyRound,
  Laptop,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ServerCog,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UsersRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { AppConfig, PricingTable, TransportMode } from "../types";
import {
  CLIENT_VERSION,
  fetchAppUpdateConfig,
  isOutdated,
  type AppUpdateConfig,
} from "../lib/version";
import {
  fetchPricing,
  normalizeBaseUrl,
  testConnection,
} from "../lib/newapi";
import { MODEL_POOLS, normalizePool, poolModels, type ModelPool } from "../lib/models";
import { UPDATE_5_0_MD } from "../lib/changelog";
import { MarkdownView } from "../components/MarkdownView";
import { formatQuota, quotaPercent } from "../lib/quota";
import { isVipActive, formatVipExpiry } from "../lib/membership";
import { useToast } from "../components/Toast";

interface SettingsScreenProps {
  config: AppConfig;
  proxyAvailable: boolean | null;
  teamEnabled: boolean;
  onChange: (patch: Partial<AppConfig>) => void;
  onReset: () => void;
  onTeamLogout: () => void;
  onTeamDetect: (baseUrl: string) => Promise<void>;
  onRefreshQuota: () => Promise<void>;
  onGoChat: () => void;
}

const TRANSPORTS: { id: TransportMode; label: string; hint: string }[] = [
  { id: "auto", label: "自动", hint: "同源代理可用时走代理，否则直连" },
  { id: "proxy", label: "代理", hint: "经本机 Node 服务转发，绕过跨域" },
  { id: "direct", label: "直连", hint: "浏览器直接请求 NewAPI" },
];

export function SettingsScreen({
  config,
  proxyAvailable,
  teamEnabled,
  onChange,
  onReset,
  onTeamLogout,
  onTeamDetect,
  onRefreshQuota,
  onGoChat,
}: SettingsScreenProps) {
  const notify = useToast();
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [teamDetectBusy, setTeamDetectBusy] = useState(false);
  const [teamDetectError, setTeamDetectError] = useState<string | null>(null);
  const [quotaBusy, setQuotaBusy] = useState(false);
  const [pricing, setPricing] = useState<PricingTable | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateConfig | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);

  const teamMode = false;

  useEffect(() => {
    if (!teamMode) {
      setPricing(null);
      return;
    }
    let alive = true;
    fetchPricing(config.teamBaseUrl).then((value) => {
      if (alive) setPricing(value);
    });
    return () => {
      alive = false;
    };
  }, [teamMode, config.teamBaseUrl]);

  useEffect(() => {
    let alive = true;
    fetchAppUpdateConfig(config.teamBaseUrl).then((value) => {
      if (alive) setUpdateInfo(value);
    });
    return () => {
      alive = false;
    };
  }, [config.teamBaseUrl]);

  const checkUpdate = async () => {
    setUpdateBusy(true);
    try {
      const value = await fetchAppUpdateConfig(config.teamBaseUrl);
      setUpdateInfo(value);
      if (!value) notify("检查更新失败，请稍后再试。");
      else if (!isOutdated(value)) notify("已经是最新版本。");
    } finally {
      setUpdateBusy(false);
    }
  };

  const openUpdate = () => {
    const url = updateInfo?.updateUrl || "";
    if (url && url !== "/") {
      window.location.href = url;
      return;
    }
    window.location.reload();
  };
  const ready = teamMode
    ? Boolean(config.teamToken.trim())
    : Boolean(config.baseUrl.trim() && config.apiKey.trim());
  const modelValue = teamMode
    ? config.teamModel || config.model
    : config.model;
  const poolValue = normalizePool(config.modelPool);

  const setPool = (value: ModelPool) => {
    const primary = poolModels(value)[0];
    onChange(
      teamMode
        ? { modelPool: value, teamModel: primary, model: primary, modelPinned: true }
        : { modelPool: value, model: primary, modelPinned: true },
    );
  };

  const runTest = async () => {
    if (teamMode && !config.teamToken.trim()) {
      setTestState({
        ok: false,
        message: "还没有登录团队账号。回到对话页用邮箱登录。",
      });
      return;
    }
    if (!teamMode && !ready) {
      setTestState({ ok: false, message: "先填写 Base URL 和 API Key。" });
      return;
    }
    setTesting(true);
    setTestState(null);
    try {
      const testConfig = teamMode
        ? { ...config, teamMode: true, teamModel: modelValue, model: modelValue }
        : { ...config, baseUrl: normalizeBaseUrl(config.baseUrl) };
      const result = await testConnection(testConfig);
      setTestState({
        ok: true,
        message: `连接成功 · ${result.latencyMs} ms · ${result.models.length} 个模型`,
      });
      notify("网关连接正常");
    } catch (err) {
      setTestState({
        ok: false,
        message: (err as Error)?.message || "连接失败",
      });
    } finally {
      setTesting(false);
    }
  };

  const runTeamDetect = async () => {
    setTeamDetectBusy(true);
    setTeamDetectError(null);
    try {
      await onTeamDetect(config.teamBaseUrl);
    } catch (err) {
      setTeamDetectError((err as Error)?.message || "检测失败。");
    } finally {
      setTeamDetectBusy(false);
    }
  };

  const refreshQuota = async () => {
    setQuotaBusy(true);
    try {
      await onRefreshQuota();
      notify("额度已刷新");
    } finally {
      setQuotaBusy(false);
    }
  };

  const modelPicker = (
    <div className="model-options" role="group" aria-label="模型池">
      {Object.values(MODEL_POOLS).map((option) => (
        <button
          key={option.id}
          type="button"
          className={poolValue === option.id ? "is-active" : ""}
          onClick={() => setPool(option.id)}
        >
          <strong>{option.label}</strong>
          <small>{option.hint}</small>
          {option.id === "normal" ? <em>默认</em> : null}
        </button>
      ))}
    </div>
  );

  return (
    <section className="screen settings-screen" aria-label="设置">
      <header className="screen-head">
        <div>
          <div className="screen-kicker">
            <SlidersHorizontal size={13} />
            <span>
              {teamMode ? "团队账号 · 独立额度" : "本机配置 · 自动保存"}
            </span>
          </div>
          <h1>设置</h1>
        </div>
        <span className={"status-chip " + (ready ? "ok" : "warn")}>
          {ready ? <Wifi size={13} /> : <WifiOff size={13} />}
          {teamMode
            ? ready
              ? "已登录"
              : "未登录"
            : ready
              ? "已配置"
              : "待连接"}
        </span>
      </header>

      <div className="settings-scroll">
        <section className="settings-group">
          <div className="group-title">
            <span>个人 API</span>
            <em>本机配置</em>
          </div>
          <small>
            使用你自己的 OpenAI 兼容 Base URL 和 API Key；有机 Skill 在前端注入，不经过任何团队服务端。
          </small>
        </section>

        {teamMode ? (
          <section className="settings-group">
            <div className="group-title">
              <span>团队账号</span>
              <em>Key 由服务端托管</em>
            </div>
            {config.teamToken ? (
              <>
                <div className="team-account-row">
                  <span className="team-account-icon">
                    <UsersRound size={17} />
                  </span>
                  <div className="team-account-copy">
                    <strong>
                      {config.teamUserName || config.teamEmail || "团队成员"}
                    </strong>
                    <small>
                      {config.teamEmail || "邮箱账号"} ·{" "}
                      {config.teamName || "团队空间"}
                    </small>
                  </div>
                  <button
                    className="ghost-btn danger"
                    onClick={onTeamLogout}
                  >
                    <LogOut size={14} />
                    退出
                  </button>
                </div>

                <div className="quota-card">
                  <div className="quota-head">
                    <span>
                      <Gauge size={13} />
                      {isVipActive(config) ? "VIP 每周额度" : "每周额度"}
                    </span>
                    <strong>
                      {formatQuota(config.teamQuotaRemaining)}
                      <em> / {formatQuota(config.teamQuotaTotal || config.teamDailyQuota)}</em>
                    </strong>
                  </div>
                  <div className="quota-bar">
                    <i
                      style={{
                        width: `${quotaPercent(config.teamQuotaRemaining, config.teamQuotaTotal || config.teamDailyQuota)}%`,
                      }}
                    />
                  </div>
                  <div className="quota-meta">
                    <span>
                      已用 {formatQuota(config.teamQuotaUsed)} · 每周一北京时间 00:00 刷新
                      {config.teamRole === "admin" ? " · 管理员" : ""}
                    </span>
                    <button
                      type="button"
                      className="quota-refresh"
                      onClick={() => void refreshQuota()}
                      disabled={quotaBusy}
                    >
                      <RefreshCw
                        size={11}
                        className={quotaBusy ? "spin" : ""}
                      />
                      刷新
                    </button>
                  </div>
                  <small className="quota-weekly-note">
                    普通约 ¥5/周 · VIP 约 ¥15/周（按 $1≈¥7.2 折算）
                  </small>
                  <p className="quota-membership-note">
                    {isVipActive(config)
                      ? `VIP 有效至 ${formatVipExpiry(config.teamVipExpiresAt)}（北京时间）；每次续期增加 30 天，每周额度由管理员设置。`
                      : config.teamVipExpiresAt > 0 && config.teamVipExpiresAt <= Date.now()
                        ? "VIP 已到期，当前按普通用户每周额度使用。"
                        : "普通用户每周额度；如需开通 30 天 VIP，请联系管理员。"}
                  </p>
                </div>

                <div className="invite-card">
                  <div className="invite-card-head">
                    <span>
                      <Gift size={14} />
                      邀请好友
                    </span>
                    <em>每邀请 1 人 +200 分子</em>
                  </div>
                  <div className="invite-code-row">
                    <code>{config.teamInviteCode || "生成中…"}</code>
                    <button
                      type="button"
                      className="ghost-btn"
                      disabled={!config.teamInviteCode}
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(config.teamInviteCode)
                          .then(() => notify("邀请码已复制"))
                          .catch(() => notify("复制失败，请手动选择邀请码"));
                      }}
                    >
                      <Copy size={13} />
                      复制
                    </button>
                  </div>
                  <small>好友注册时填写这个邀请码，邀请人获得额外额度；同一个邀请码可重复使用。</small>
                  {config.teamBonusMolecules > 0 ? (
                    <div className="bonus-quota-line">
                      <Gift size={13} />
                      额外额度 +{config.teamBonusMolecules} 分子 · 周额度用完后使用，可跨周保留
                    </div>
                  ) : null}
                </div>

                <div className="update-card changelog-card">
                  <div className="update-card-head">
                    <div>
                      <strong>5.0 更新日志</strong>
                      <small>本机试用版 · 2026-11-29</small>
                    </div>
                  </div>
                  <MarkdownView content={UPDATE_5_0_MD} />
                </div>

                <div className="update-card">
                  <div className="update-card-head">
                    <div>
                      <strong>版本更新</strong>
                      <small>当前 v{CLIENT_VERSION}</small>
                    </div>
                    <button
                      className="ghost-btn"
                      type="button"
                      onClick={() => void checkUpdate()}
                      disabled={updateBusy}
                    >
                      <RefreshCw
                        size={13}
                        className={updateBusy ? "spin" : ""}
                      />
                      检查更新
                    </button>
                  </div>
                  {updateInfo && isOutdated(updateInfo) ? (
                    <>
                      <p>
                        新版本 v{updateInfo.latestVersion} 已发布。下载安装会覆盖旧版本，
                        对话和账号数据保留。
                      </p>
                      <button
                        className="update-download"
                        type="button"
                        onClick={openUpdate}
                      >
                        <Download size={15} />
                        下载新版本
                      </button>
                    </>
                  ) : updateInfo?.updateUrl &&
                    updateInfo.updateUrl !== "/" ? (
                    <>
                      <p>
                        当前已是最新版本。也可以重新下载安装包，覆盖安装不会清空本机对话。
                      </p>
                      <button
                        className="update-download"
                        type="button"
                        onClick={openUpdate}
                      >
                        <Download size={15} />
                        下载安装包
                      </button>
                    </>
                  ) : (
                    <p>已是最新版本。安装包更新会覆盖旧版本，不会清空本机对话。</p>
                  )}
                </div>

                <div className="update-card">
                  <div className="update-card-head">
                    <div>
                      <strong>电脑版 · 模板工作台</strong>
                      <small>大屏生成实验 / 题目模板</small>
                    </div>
                  </div>
                  <p>
                    产出实验报告 JSON、Markdown、可打印 HTML，以及分步题目
                    JSON、教师版和可选 KCJ 文件。与手机端共用账号和额度。
                  </p>
                  <button
                    className="update-download"
                    type="button"
                    onClick={() => window.open("/studio", "_blank")}
                  >
                    <Laptop size={15} />
                    打开电脑版 Studio
                  </button>
                </div>

                <div className="field">
                  <span className="field-label">模型</span>
                  {modelPicker}
                  <small>普通使用 DeepSeek；高级由 Claude Haiku 处理常规题，反应机理自动交给 Gemini。</small>
                </div>

                {pricing ? (
                  <div className="price-card">
                    <div className="price-head">
                      <span>额度消耗价位表</span>
                      <small>每 100 万 tokens</small>
                    </div>
                    <table className="price-table">
                      <thead>
                        <tr>
                          <th>模型</th>
                          <th>输入</th>
                          <th>输出</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pricing.models.map((item) => (
                          <tr key={item.id}>
                            <td>{item.label}</td>
                            <td>${item.inputPerMillionUsd.toFixed(2)}</td>
                            <td>${item.outputPerMillionUsd.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p>
                      按 NewAPI 实际倍率估算；实际扣减以 NewAPI
                      账单为准。$1 = 500,000 额度。
                    </p>
                  </div>
                ) : null}

                <p className="team-key-note">
                  <KeyRound size={13} />
                  一个账号自动分配额度；NewAPI Key 只保存在服务器，不会下发到浏览器。
                </p>
                {config.teamRole === "admin" ? (
                  <button
                    className="admin-link"
                    onClick={() =>
                      window.open(
                        config.teamBaseUrl
                          ? `${config.teamBaseUrl.replace(/\/+$/, "")}/admin`
                          : "/admin",
                        "_blank",
                      )
                    }
                  >
                    <ExternalLink size={14} />
                    打开团队管理后台
                  </button>
                ) : null}
              </>
            ) : (
              <div className="team-login-prompt">
                <span className="team-account-icon">
                  <KeyRound size={17} />
                </span>
                <div>
                  <strong>还没有登录</strong>
                  <p>回到对话页，用邮箱登录或注册，领取独立额度。</p>
                </div>
                <button
                  className="sheet-primary compact"
                  onClick={onGoChat}
                >
                  去登录
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="settings-group">
            <div className="group-title">
              <span>个人 API</span>
              <em>OpenAI 兼容接口</em>
            </div>

          <label className="field">
            <span className="field-label">Base URL</span>
            <input
              value={config.baseUrl}
              onChange={(e) => onChange({ baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <small>
              填到 <code>/v1</code> 为止；支持 OpenAI 兼容接口。
            </small>
          </label>

          <label className="field">
            <span className="field-label">API Key</span>
            <div className="input-with-action">
              <input
                type={showKey ? "text" : "password"}
                value={config.apiKey}
                onChange={(e) => onChange({ apiKey: e.target.value })}
                placeholder="sk-..."
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
              <button
                className="field-action"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "隐藏 Key" : "显示 Key"}
                type="button"
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <small>
              使用你自己的 API Key，只保存在这台设备；不会上传到本站服务器。
            </small>
          </label>

          <div className="field">
            <span className="field-label">模型</span>
            {modelPicker}
            <small>普通使用 DeepSeek；高级使用外国大模型，常规题由 Claude Haiku 处理，反应机理由 Gemini 处理。</small>
          </div>

          <button
            className="test-btn"
            onClick={() => void runTest()}
            disabled={testing}
          >
            {testing ? (
              <LoaderCircle size={16} className="spin" />
            ) : testState?.ok ? (
              <Check size={16} />
            ) : (
              <RefreshCw size={16} />
            )}
            {testing ? "正在测试" : "测试连接并拉取模型"}
          </button>

          {testState ? (
            <p className={"test-result " + (testState.ok ? "ok" : "bad")}>
              {testState.ok ? <Check size={14} /> : <CircleHelp size={14} />}
              {testState.message}
            </p>
          ) : null}

          <div className="transport">
            <span className="field-label">请求方式</span>
            <div className="segmented">
              {TRANSPORTS.map((item) => (
                <button
                  key={item.id}
                  className={config.transport === item.id ? "is-active" : ""}
                  onClick={() => onChange({ transport: item.id })}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <small>
              {TRANSPORTS.find((t) => t.id === config.transport)?.hint}
              {proxyAvailable === null
                ? " · 正在探测本机代理"
                : proxyAvailable
                  ? " · 本机代理在线"
                  : " · 未检测到本机代理，将直连"}
            </small>
          </div>
          </section>
        )}

        <section className="settings-group">
          <div className="group-title">
            <span>专业能力</span>
            <em>每次对话注入</em>
          </div>

          <button
            className="toggle-row"
            onClick={() => onChange({ skillEnabled: !config.skillEnabled })}
            aria-pressed={config.skillEnabled}
          >
            <span className="toggle-icon">
              <Sparkles size={17} />
            </span>
            <span className="toggle-copy">
              <strong>有机反应 Skill</strong>
              <small>
                注入 KCJ 契约、紧凑试剂标签、反应箭头布局等规范。
              </small>
            </span>
            <span
              className={
                "switch " + (config.skillEnabled ? "is-on" : "")
              }
              aria-hidden="true"
            >
              <i />
            </span>
          </button>

          <label className="field">
            <span className="field-label">
              附加指令 <em className="muted">可选</em>
            </span>
            <textarea
              value={config.systemExtra}
              onChange={(e) => onChange({ systemExtra: e.target.value })}
              placeholder="例如：我在准备考研，解释时多写反应机理；不要使用缩写。"
              rows={3}
            />
          </label>

          <label className="field range-field">
            <span className="field-label">
              回答温度 <em className="muted">{config.temperature.toFixed(1)}</em>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={config.temperature}
              onChange={(e) =>
                onChange({ temperature: Number(e.target.value) })
              }
            />
            <small>越低越稳，越高越发散。思考型模型会自动忽略这个值。</small>
          </label>
        </section>

        <section className="settings-group">
          <div className="group-title">
            <span>本机数据</span>
            <em>不会上传到第三方</em>
          </div>
          <div className="info-row">
            <LockKeyhole size={16} />
            <p>
              {teamMode
                ? "团队模式下 API Key 只保存在服务器；登录凭证、对话与反应库保存在这台设备。"
                : "API Key、对话与反应库都保存在这台设备的 localStorage。使用「代理」时，Key 会经本机 Node 服务转发到你的 NewAPI。"}
            </p>
          </div>
          <button className="ghost-btn danger wide" onClick={onReset}>
            <Trash2 size={15} />
            清空本机全部数据
          </button>
        </section>

        <section className="settings-group">
          <button
            className="about-toggle"
            onClick={() => setShowHelp((v) => !v)}
          >
            <span>
              <ServerCog size={16} />
              关于与使用说明
            </span>
            <ChevronRight
              size={16}
              className={showHelp ? "rot90" : ""}
            />
          </button>
          <div className="about-meta">
            <span>智化小助手 v{CLIENT_VERSION}</span>
            <span>Kekule.js 1.0.4 · OpenChemLib 9.25.2</span>
            <span>{teamMode ? "团队账号 · 独立额度" : "个人模式 · 本机 Key"}</span>
          </div>
          {showHelp ? (
            teamMode ? (
              <ol className="help-list">
                <li>
                  管理员在 <code>/admin</code> 或用{" "}
                  <code>tools/accounts-admin.mjs</code> 管理邮箱账号与额度。
                </li>
                <li>
                  你在对话页用邮箱注册 / 登录，自动获得独立额度；登录 7
                  天内有效。
                </li>
                <li>
                  额度用完会提示；让管理员在后台加额度，或刷新额度查看最新值。
                </li>
                <li>
                  对话里生成的结构可以直接点铅笔进画板；画板里也能导出{" "}
                  <code>.kcj</code> 回到 Organic / Moodle。
                </li>
                <li>
                  在手机浏览器菜单里选择「添加到主屏幕」，就能像 App
                  一样全屏使用；正式安装需要 HTTPS。
                </li>
              </ol>
            ) : (
              <ol className="help-list">
                <li>
                  打开 NewAPI 后台（<code>http://127.0.0.1:3000</code>），
                  在「令牌」里为每位成员建一个 Key。
                </li>
                <li>
                  把本次隧道的 <code>https://…trycloudflare.com/v1</code>{" "}
                  和专属 Key 发给成员。
                </li>
                <li>成员在「设置」里粘贴，点「测试连接」；成功后即可对话。</li>
                <li>
                  对话里生成的结构可以直接点铅笔进画板；画板里也能导出{" "}
                  <code>.kcj</code> 回到 Organic / Moodle。
                </li>
                <li>
                  在手机浏览器菜单里选择「添加到主屏幕」，就能像 App
                  一样全屏使用；正式安装需要 HTTPS。
                </li>
              </ol>
            )
          ) : null}
        </section>
      </div>
    </section>
  );
}
