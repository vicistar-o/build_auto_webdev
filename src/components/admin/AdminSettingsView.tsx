import type { FormEvent } from 'react';
import { Trash2, Upload } from 'lucide-react';

export interface AdminSettingsViewProps {
  configState: Record<string, string | number>;
  onConfigChange: (patch: Record<string, string | number>) => void;
  savingSettings: boolean;
  settingsMsg: string;
  onSaveConfig: (e: FormEvent) => void;
  audioFile: File | null;
  onAudioFileChange: (f: File | null) => void;
  uploadingAudio: boolean;
  onUploadAudio: (e: FormEvent) => void;
  wipeConfirmText: string;
  onWipeConfirmChange: (v: string) => void;
  wipingAllData: boolean;
  onWipeAllData: () => void;
}

export function AdminSettingsView({
  configState,
  onConfigChange,
  savingSettings,
  settingsMsg,
  onSaveConfig,
  audioFile,
  onAudioFileChange,
  uploadingAudio,
  onUploadAudio,
  wipeConfirmText,
  onWipeConfirmChange,
  wipingAllData,
  onWipeAllData,
}: AdminSettingsViewProps) {
  const canWipe = wipeConfirmText.trim().toUpperCase() === 'DELETE';

  return (
    <div className="adm-section-stack">
      {/* PLATFORM CONFIG FORM */}
      <form className="adm-card" onSubmit={onSaveConfig}>
        <div className="adm-card-head">
          <div>
            <h2 className="adm-card-title">Pricing, AI, Payments &amp; Contact</h2>
            <p className="adm-card-sub">Changes apply immediately to the live funnel</p>
          </div>
        </div>

        <div className="adm-form-grid">
          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-commitment-fee">
              Commitment Fee (₦)
            </label>
            <input
              id="cfg-commitment-fee"
              className="adm-input adm-mono"
              type="number"
              value={configState.commitment_fee ?? 5000}
              onChange={(e) => onConfigChange({ commitment_fee: Number(e.target.value) })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-anchor-fee">
              Crossed-Out Anchor Fee (₦)
            </label>
            <input
              id="cfg-anchor-fee"
              className="adm-input adm-mono"
              type="number"
              value={configState.standard_anchor_fee ?? 25000}
              onChange={(e) => onConfigChange({ standard_anchor_fee: Number(e.target.value) })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-scoping-model">
              Scoping AI Model (OpenRouter)
            </label>
            <input
              id="cfg-scoping-model"
              list="openrouter-model-presets"
              className="adm-input adm-mono"
              value={configState.scoping_model ?? 'openai/gpt-oss-20b'}
              placeholder="openai/gpt-oss-20b"
              onChange={(e) => onConfigChange({ scoping_model: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-preview-model">
              Preview / Blueprint Model
            </label>
            <input
              id="cfg-preview-model"
              list="openrouter-model-presets"
              className="adm-input adm-mono"
              value={configState.preview_model ?? 'openai/gpt-oss-20b'}
              placeholder="openai/gpt-oss-20b"
              onChange={(e) => onConfigChange({ preview_model: e.target.value })}
            />
            <datalist id="openrouter-model-presets">
              <option value="openai/gpt-oss-20b">openai/gpt-oss-20b (Recommended Default)</option>
              <option value="google/gemini-2.5-flash-lite">google/gemini-2.5-flash-lite</option>
              <option value="google/gemini-3.8-flash">google/gemini-3.8-flash</option>
            </datalist>
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-reasoning-effort">
              Reasoning Effort
            </label>
            <select
              id="cfg-reasoning-effort"
              className="adm-select"
              value={configState.reasoning_effort ?? 'low'}
              onChange={(e) => onConfigChange({ reasoning_effort: e.target.value })}
            >
              <option value="none">None</option>
              <option value="low">Low (Fast)</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-ai-mode">
              Scoping &amp; Blueprint Engine Mode
            </label>
            <select
              id="cfg-ai-mode"
              className="adm-select"
              value={configState.ai_mode ?? 'hybrid'}
              onChange={(e) =>
                onConfigChange({
                  ai_mode: e.target.value === 'instant_only' ? 'instant_only' : 'hybrid',
                })
              }
            >
              <option value="hybrid">Hybrid (OpenRouter AI + Instant Failover)</option>
              <option value="instant_only">Instant Engine Only (₦0 AI Cost)</option>
            </select>
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-admin-wa">
              Admin WhatsApp (234...)
            </label>
            <input
              id="cfg-admin-wa"
              className="adm-input adm-mono"
              value={configState.admin_whatsapp ?? '2347081912104'}
              onChange={(e) => onConfigChange({ admin_whatsapp: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-engineer">
              Lead Engineer Name
            </label>
            <input
              id="cfg-engineer"
              className="adm-input"
              value={configState.lead_engineer_name ?? 'Victor Ogazie'}
              onChange={(e) => onConfigChange({ lead_engineer_name: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-company">
              Company Name
            </label>
            <input
              id="cfg-company"
              className="adm-input"
              value={configState.company_name ?? 'Aliax Services'}
              onChange={(e) => onConfigChange({ company_name: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-cac">
              CAC Number
            </label>
            <input
              id="cfg-cac"
              className="adm-input adm-mono"
              value={configState.cac_number ?? ''}
              onChange={(e) => onConfigChange({ cac_number: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-korapay">
              Korapay Public Key (pk_...)
            </label>
            <input
              id="cfg-korapay"
              className="adm-input adm-mono"
              value={configState.korapay_public_key ?? ''}
              placeholder="pk_live_... or pk_test_..."
              onChange={(e) => onConfigChange({ korapay_public_key: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-bank-name">
              Fallback Bank Name
            </label>
            <input
              id="cfg-bank-name"
              className="adm-input"
              value={configState.fallback_bank_name ?? ''}
              onChange={(e) => onConfigChange({ fallback_bank_name: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-bank-acct">
              Fallback Settlement Account
            </label>
            <input
              id="cfg-bank-acct"
              className="adm-input adm-mono"
              value={configState.fallback_account_number ?? ''}
              onChange={(e) => onConfigChange({ fallback_account_number: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-bank-holder">
              Fallback Account Name
            </label>
            <input
              id="cfg-bank-holder"
              className="adm-input"
              value={configState.fallback_account_name ?? ''}
              onChange={(e) => onConfigChange({ fallback_account_name: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-tg-token">
              Telegram Bot Token (Optional)
            </label>
            <input
              id="cfg-tg-token"
              className="adm-input adm-mono"
              value={configState.telegram_bot_token ?? ''}
              onChange={(e) => onConfigChange({ telegram_bot_token: e.target.value })}
            />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="cfg-tg-chat">
              Telegram Chat ID (Optional)
            </label>
            <input
              id="cfg-tg-chat"
              className="adm-input adm-mono"
              value={configState.telegram_chat_id ?? ''}
              onChange={(e) => onConfigChange({ telegram_chat_id: e.target.value })}
            />
          </div>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 14,
            fontSize: 13.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={Boolean(Number(configState.audio_enabled ?? 1))}
            onChange={(e) => onConfigChange({ audio_enabled: e.target.checked ? 1 : 0 })}
          />
          <span>Woman&apos;s Voice Gate Enabled (98% Listen Required)</span>
        </label>

        <div style={{ marginTop: 16 }}>
          <button
            id="admin-save-config-btn"
            type="submit"
            className="adm-btn adm-btn--primary adm-btn--full"
            disabled={savingSettings}
          >
            {savingSettings ? 'Saving…' : 'Save Platform Settings'}
          </button>
        </div>

        {settingsMsg && (
          <div className="adm-banner adm-banner--ok" role="status" style={{ marginTop: 12 }}>
            <span>{settingsMsg}</span>
          </div>
        )}
      </form>

      {/* CUSTOM VOICE MP3 UPLOAD */}
      <form className="adm-card" onSubmit={onUploadAudio}>
        <div className="adm-card-head">
          <div>
            <h3 className="adm-card-title">Custom Nigerian Woman&apos;s Voice MP3</h3>
            <p className="adm-card-sub">Stored in R2 and served on the final commitment gate</p>
          </div>
        </div>

        <p className="adm-user-meta" style={{ marginTop: 0, marginBottom: 12, wordBreak: 'break-all' }}>
          Active URL:{' '}
          <code className="adm-mono">{String(configState.audio_url || '/audio/final-cta-ng.mp3')}</code>
        </p>

        <div className="adm-field">
          <input
            id="admin-audio-upload-input"
            type="file"
            accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4"
            className="adm-input"
            onChange={(e) => onAudioFileChange(e.target.files?.[0] || null)}
          />
        </div>

        <div style={{ marginTop: 12 }}>
          <button
            id="admin-audio-upload-btn"
            type="submit"
            className="adm-btn adm-btn--emerald adm-btn--full"
            disabled={!audioFile || uploadingAudio}
          >
            <Upload size={15} />
            <span>{uploadingAudio ? 'Uploading to R2…' : 'Upload & Activate Custom Audio'}</span>
          </button>
        </div>
      </form>

      {/* DANGER ZONE */}
      <section className="adm-card adm-danger-card" aria-label="Danger Zone">
        <h3 className="adm-danger-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Trash2 size={16} />
          <span>Danger Zone — Clear All User Data</span>
        </h3>
        <p className="adm-danger-copy">
          Permanently deletes every <strong>session</strong>, <strong>chat message</strong>,{' '}
          <strong>telemetry event</strong> (including pre-session landing visits),{' '}
          <strong>payment record</strong>, <strong>exit inquiry</strong>, and uploaded{' '}
          <strong>receipt proof</strong> in R2.
          <br />
          Kept safe: <strong>platform settings</strong>, <strong>admin passcode</strong>, and{' '}
          <strong>uploaded voice-note MP3s</strong>.
        </p>
        <div className="adm-danger-row">
          <input
            id="admin-wipe-confirm-input"
            className="adm-input adm-mono"
            placeholder="Type DELETE to unlock"
            value={wipeConfirmText}
            onChange={(e) => onWipeConfirmChange(e.target.value)}
          />
          <button
            id="admin-wipe-all-btn"
            type="button"
            className="adm-btn adm-btn--danger"
            disabled={wipingAllData || !canWipe}
            onClick={onWipeAllData}
          >
            <Trash2 size={15} />
            <span>{wipingAllData ? 'Wiping…' : 'Clear All User Data'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
