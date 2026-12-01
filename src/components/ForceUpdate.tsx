import { AlertTriangle, Download, RefreshCw } from "lucide-react";
import { AromaticMark } from "./Brand";
import { CLIENT_VERSION, type AppUpdateConfig } from "../lib/version";

export function ForceUpdate({ config }: { config: AppUpdateConfig }) {
  const isDownload = Boolean(
    config.updateUrl && config.updateUrl !== "/",
  );
  const action = () => {
    if (isDownload) {
      window.location.href = config.updateUrl;
      return;
    }
    window.location.reload();
  };

  return (
    <div className="force-update">
      <div className="force-update-card">
        <div className="force-update-brand">
          <span className="force-update-mark">
            <AromaticMark size={30} />
          </span>
          <div>
            <strong>智化小助手</strong>
            <span>版本更新</span>
          </div>
        </div>
        <span className="force-update-icon">
          <AlertTriangle size={24} />
        </span>
        <h1>需要更新后继续使用</h1>
        <p>{config.message}</p>
        <dl>
          <div>
            <dt>当前版本</dt>
            <dd>{CLIENT_VERSION}</dd>
          </div>
          <div>
            <dt>需要版本</dt>
            <dd>{config.minVersion}</dd>
          </div>
        </dl>
        <button className="force-update-btn" onClick={action}>
          {isDownload ? <Download size={16} /> : <RefreshCw size={16} />}
          {isDownload ? "下载新版本" : "刷新更新"}
        </button>
        <small>
          更新后再打开 App。遇到问题请联系团队管理员。
        </small>
      </div>
    </div>
  );
}
