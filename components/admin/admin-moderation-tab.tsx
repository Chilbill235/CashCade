'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, Lock, Save, ShieldAlert, SlidersHorizontal } from '@/components/icons';
import Link from 'next/link';
import {
  DEFAULT_MODERATION_SETTINGS,
  type ModerationBotSummary,
  type ModerationSettings,
} from '@/lib/moderation-defaults';

function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-white/[0.055] py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-white">{label}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="switch-track mt-0.5 shrink-0 disabled:opacity-50"
      >
        <span className="switch-knob" />
      </button>
    </div>
  );
}

function NumberField({
  label,
  hint,
  value,
  onChange,
  min = 0,
  max = 8760,
  disabled,
  suffix,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : 0}
          disabled={disabled}
          onChange={(event) => {
            const next = Number(event.target.value);
            onChange(Number.isFinite(next) ? Math.max(min, Math.min(max, Math.trunc(next))) : min);
          }}
          className="input min-h-[44px] flex-1 text-xs tabular-nums disabled:opacity-60"
        />
        {suffix && <span className="shrink-0 text-[10px] text-slate-500">{suffix}</span>}
      </div>
      {hint && <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">{hint}</span>}
    </label>
  );
}

const ACTION_OPTIONS: Array<{ value: ModerationSettings['autoAction']; label: string }> = [
  { value: 'timeout', label: 'Timeout (short pause, dashboard stays open)' },
  { value: 'freeze', label: 'Freeze (pauses earning and cashouts)' },
  { value: 'suspend', label: 'Suspend (signs out and locks the dashboard)' },
  { value: 'ban', label: 'Ban (signs out and blocks devices)' },
];

export function AdminModerationTab({
  role,
  initial,
  bot,
  runAction,
}: {
  role: string;
  initial: ModerationSettings;
  bot?: ModerationBotSummary | null;
  runAction?: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
}) {
  const canEdit = role === 'owner' || role === 'admin';
  const [value, setValue] = useState<ModerationSettings>(initial ?? DEFAULT_MODERATION_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [teaching, setTeaching] = useState<string | null>(null);

  async function teach(direction: 'harsher' | 'softer') {
    if (!runAction || teaching) return;
    setTeaching(direction);
    await runAction(
      { action: 'bot_feedback', direction },
      direction === 'harsher'
        ? 'Auto-mod bot updated: it will escalate a little sooner.'
        : 'Auto-mod bot updated: it will escalate a little later.',
    );
    setTeaching(null);
  }
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The console refreshes the summary every 10s. Do not wipe unsaved edits
  // when that background refresh delivers an equal-value object.
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) setValue(initial ?? DEFAULT_MODERATION_SETTINGS);
  }, [initial, dirty]);

  function patch(next: Partial<ModerationSettings>) {
    setDirty(true);
    setValue((prev) => ({ ...prev, ...next }));
  }

  async function save() {
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/moderation', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(value),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not save the moderation rules.');
        return;
      }
      if (data?.moderation) setValue(data.moderation as ModerationSettings);
      setDirty(false);
      setNotice('Moderation rules saved. New rules apply to the next offer completion and staff action.');
    } catch {
      setError('Network error — the moderation rules were not changed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Moderation controls</p>
            <p className="text-[10.5px] leading-relaxed text-slate-500">
              Customise offer holds, automatic restrictions, and default ban / freeze / suspension / timeout settings.
            </p>
          </div>
          {!canEdit && (
            <span className="pill border-amber-500/30 bg-amber-500/10 text-amber-300">
              <Lock className="h-3 w-3" /> Read only · Owner / Admin edit
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-[11px] text-rose-300">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-[11px] text-emerald-200">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {notice}
          </p>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4">
          <p className="text-sm font-semibold text-white">Offer completion holds</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Holds are per-account. Normal users are credited instantly; an account whose risk score reaches the threshold below has its completions held until a moderator or owner approves them in the Review queue.
          </p>
          <div className="mt-3 space-y-3">
            <NumberField
              label="Hold accounts at risk score"
              hint={`Currently ${value.holdRiskScore > 0 ? `risk score ${value.holdRiskScore} or higher` : 'off — no account is held by risk'}. 0 turns this off.`}
              value={value.holdRiskScore}
              min={0}
              max={10_000}
              disabled={!canEdit}
              onChange={(next) => patch({ holdRiskScore: next })}
              suffix="points"
            />
            <label className="block">
              <span className="label">Additional hold rule</span>
              <select
                value={value.holdMode}
                disabled={!canEdit}
                onChange={(event) => patch({ holdMode: event.target.value as ModerationSettings['holdMode'] })}
                className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
              >
                <option value="off">Off — only risky accounts are held</option>
                <option value="high_value">Also hold high-value offers</option>
              </select>
            </label>
            {value.holdMode === 'high_value' && (
              <NumberField
                label="Hold offers paying at least (cents)"
                hint={`Currently ${(value.holdMinCents / 100).toFixed(2)} USD.`}
                value={value.holdMinCents}
                min={0}
                max={10_000_000}
                disabled={!canEdit}
                onChange={(next) => patch({ holdMinCents: next })}
                suffix="cents"
              />
            )}
            <label className="block">
              <span className="label">Who can approve held offers</span>
              <select
                value={value.reviewMinRole}
                disabled={!canEdit}
                onChange={(event) => patch({ reviewMinRole: event.target.value as ModerationSettings['reviewMinRole'] })}
                className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
              >
                <option value="mod">Moderators, admins and owners</option>
                <option value="admin">Admins and owners only</option>
                <option value="owner">Owners only</option>
              </select>
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4">
          <p className="text-sm font-semibold text-white">Automatic moderation from offers</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Controls what happens after an offer completion is flagged as sharing a network with other accounts.
          </p>
          <div className="mt-2">
            <Toggle
              checked={value.autoModerationEnabled}
              onChange={(next) => patch({ autoModerationEnabled: next })}
              label="Enable automatic restrictions"
              description="Master switch for the rules below. When off, shared-network offers only raise the risk score and an owner alert."
              disabled={!canEdit}
            />
            <Toggle
              checked={value.autoHoldSharedNetwork}
              onChange={(next) => patch({ autoHoldSharedNetwork: next })}
              label="Restrict after repeated shared-network flags"
              description="Counts shared-network flags in the last 24 hours and applies the chosen action at the limit."
              disabled={!canEdit || !value.autoModerationEnabled}
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <NumberField
              label="Flag limit in 24h"
              value={value.sharedNetworkFlagLimit}
              min={1}
              max={50}
              disabled={!canEdit || !value.autoModerationEnabled || !value.autoHoldSharedNetwork}
              onChange={(next) => patch({ sharedNetworkFlagLimit: next })}
              suffix="flags"
            />
            <NumberField
              label="Action duration"
              hint="0 = permanent"
              value={value.autoActionHours}
              min={0}
              max={8760}
              disabled={!canEdit || !value.autoModerationEnabled || !value.autoHoldSharedNetwork}
              onChange={(next) => patch({ autoActionHours: next })}
              suffix="hours"
            />
          </div>
          <label className="mt-3 block">
            <span className="label">Action at flag limit</span>
            <select
              value={value.autoAction}
              disabled={!canEdit || !value.autoModerationEnabled || !value.autoHoldSharedNetwork}
              onChange={(event) => patch({ autoAction: event.target.value as ModerationSettings['autoAction'] })}
              className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
            >
              {ACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <NumberField
              label="Risk score action threshold"
              hint="0 turns this rule off"
              value={value.autoRiskScore}
              min={0}
              max={10_000}
              disabled={!canEdit || !value.autoModerationEnabled}
              onChange={(next) => patch({ autoRiskScore: next })}
              suffix="points"
            />
            <NumberField
              label="Risk action duration"
              hint="0 = permanent"
              value={value.autoRiskActionHours}
              min={0}
              max={8760}
              disabled={!canEdit || !value.autoModerationEnabled}
              onChange={(next) => patch({ autoRiskActionHours: next })}
              suffix="hours"
            />
          </div>
          <label className="mt-3 block">
            <span className="label">Action at risk threshold</span>
            <select
              value={value.autoRiskAction}
              disabled={!canEdit || !value.autoModerationEnabled}
              onChange={(event) => patch({ autoRiskAction: event.target.value as ModerationSettings['autoRiskAction'] })}
              className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
            >
              {ACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="mt-3 block">
            <span className="label">Automatic action reason</span>
            <input
              value={value.autoActionReason}
              disabled={!canEdit}
              maxLength={300}
              onChange={(event) => patch({ autoActionReason: event.target.value })}
              className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">Auto-moderation bot</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                The bot watches each account&apos;s warning count and escalates automatically: hold offers, timeout, freeze, suspend, then ban. It learns from staff actions and the feedback buttons below and shifts the warning thresholds up or down.
              </p>
            </div>
            <Link href="/dashboard/admin/review" className="admin-action admin-action-sky min-h-[40px] text-[11px]">
              Open review queue{bot && bot.recent.length === 0 ? '' : ''} →
            </Link>
          </div>
          <div className="mt-2">
            <Toggle
              checked={value.autoBotEnabled}
              onChange={(next) => patch({ autoBotEnabled: next })}
              label="Enable auto-mod bot"
              description="When on, each new warning re-checks the account and applies the strongest action whose threshold it has reached. Moderators are never auto-actioned."
              disabled={!canEdit}
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <NumberField
              label="Hold offers at"
              value={value.botHoldAtWarnings}
              min={1}
              max={100}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botHoldAtWarnings: next })}
              suffix="warnings"
            />
            <NumberField
              label="Timeout at"
              value={value.botTimeoutAtWarnings}
              min={1}
              max={100}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botTimeoutAtWarnings: next })}
              suffix="warnings"
            />
            <NumberField
              label="Freeze at"
              value={value.botFreezeAtWarnings}
              min={1}
              max={100}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botFreezeAtWarnings: next })}
              suffix="warnings"
            />
            <NumberField
              label="Suspend at"
              value={value.botSuspendAtWarnings}
              min={1}
              max={100}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botSuspendAtWarnings: next })}
              suffix="warnings"
            />
            <NumberField
              label="Ban at"
              value={value.botBanAtWarnings}
              min={1}
              max={100}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botBanAtWarnings: next })}
              suffix="warnings"
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label="Bot timeout duration"
              value={value.botTimeoutMinutes}
              min={1}
              max={43_200}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botTimeoutMinutes: next })}
              suffix="minutes"
            />
            <NumberField
              label="Bot freeze duration"
              hint="0 = permanent"
              value={value.botFreezeHours}
              min={0}
              max={8760}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botFreezeHours: next })}
              suffix="hours"
            />
            <NumberField
              label="Bot suspend duration"
              hint="0 = permanent"
              value={value.botSuspendHours}
              min={0}
              max={8760}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botSuspendHours: next })}
              suffix="hours"
            />
            <NumberField
              label="Bot ban duration"
              hint="0 = permanent"
              value={value.botBanHours}
              min={0}
              max={8760}
              disabled={!canEdit || !value.autoBotEnabled}
              onChange={(next) => patch({ botBanHours: next })}
              suffix="hours"
            />
          </div>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Bot learning</p>
              {bot && (
                <span
                  className={`pill text-[9px] ${
                    bot.bias > 0.05
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                      : bot.bias < -0.05
                        ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  {bot.bias > 0.05 ? 'Stricter' : bot.bias < -0.05 ? 'Softer' : 'Balanced'} · bias {bot.bias >= 0 ? '+' : ''}{bot.bias.toFixed(2)}
                </span>
              )}
              {bot && (
                <span className="text-[10px] text-slate-500">
                  {bot.outcomes} outcome{bot.outcomes === 1 ? '' : 's'} learned
                </span>
              )}
              {runAction && (
                <span className="ml-auto flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(teaching)}
                    onClick={() => void teach('softer')}
                    className="admin-action min-h-[36px] text-[10.5px]"
                  >
                    {teaching === 'softer' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    Teach softer
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(teaching)}
                    onClick={() => void teach('harsher')}
                    className="admin-action admin-action-gold min-h-[36px] text-[10.5px]"
                  >
                    {teaching === 'harsher' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    Teach harsher
                  </button>
                </span>
              )}
            </div>
            {bot?.lastReason && (
              <p className="mt-2 text-[10.5px] leading-relaxed text-slate-400">
                <span className="font-semibold text-slate-500">Last learned signal · </span>
                {bot.lastReason}
              </p>
            )}
            {bot && bot.thresholds && (
              <p className="mt-1 text-[10px] text-slate-500">
                Base ladder: hold {bot.thresholds.hold} · timeout {bot.thresholds.timeout} · freeze {bot.thresholds.freeze} · suspend {bot.thresholds.suspend} · ban {bot.thresholds.ban} warnings. The learned bias shifts these by up to 1 warning.
              </p>
            )}
            {bot && bot.recent.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">Recent bot actions</p>
                {bot.recent.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.05] bg-black/20 px-2.5 py-1.5 text-[10.5px]"
                  >
                    <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-300">
                      {entry.action.replace(/^auto_bot_/, '').replace(/_/g, ' ')}
                    </span>
                    <span className="font-medium text-slate-200">{entry.username}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-500">{entry.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4 lg:col-span-2">
          <p className="text-sm font-semibold text-white">Default ban, freeze, suspension and timeout settings</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Used when staff pick an action without a duration or reason. 0 hours means permanent for ban, freeze and suspension. Timeout always has an end.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(
              [
                { key: 'Ban', hoursKey: 'defaultBanHours', reasonKey: 'defaultBanReason', hint: '0 = permanent' },
                { key: 'Freeze', hoursKey: 'defaultFreezeHours', reasonKey: 'defaultFreezeReason', hint: '0 = permanent' },
                { key: 'Suspension', hoursKey: 'defaultSuspendHours', reasonKey: 'defaultSuspendReason', hint: '0 = permanent' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[11px] font-semibold text-slate-200">{item.key}</p>
                <div className="mt-2 space-y-2.5">
                  <NumberField
                    label="Default duration"
                    hint={item.hint}
                    value={value[item.hoursKey]}
                    min={0}
                    max={8760}
                    disabled={!canEdit}
                    onChange={(next) => patch({ [item.hoursKey]: next } as Partial<ModerationSettings>)}
                    suffix="hours"
                  />
                  <label className="block">
                    <span className="label">Default reason</span>
                    <input
                      value={value[item.reasonKey]}
                      disabled={!canEdit}
                      maxLength={300}
                      onChange={(event) => patch({ [item.reasonKey]: event.target.value } as Partial<ModerationSettings>)}
                      className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
                    />
                  </label>
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="text-[11px] font-semibold text-slate-200">Timeout</p>
              <div className="mt-2 space-y-2.5">
                <NumberField
                  label="Default duration"
                  hint="Short earning pause; always temporary."
                  value={value.defaultTimeoutMinutes}
                  min={1}
                  max={43_200}
                  disabled={!canEdit}
                  onChange={(next) => patch({ defaultTimeoutMinutes: next })}
                  suffix="minutes"
                />
                <label className="block">
                  <span className="label">Default reason</span>
                  <input
                    value={value.defaultTimeoutReason}
                    disabled={!canEdit}
                    maxLength={300}
                    onChange={(event) => patch({ defaultTimeoutReason: event.target.value })}
                    className="input mt-1.5 min-h-[44px] text-xs disabled:opacity-60"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.07] bg-[#0E1117] px-3.5 py-3">
          <p className="min-w-0 flex-1 text-[11px] text-slate-500">
            Changes are saved to the shared database and apply to every server and staff console.
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="btn-primary min-h-[44px] w-full justify-center px-4 text-xs sm:w-auto"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? 'Saving…' : 'Save moderation rules'}
          </button>
        </div>
      )}
    </div>
  );
}
