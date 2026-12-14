import React, { useState } from 'react';
import { Send, Plus, AlertCircle, Trash2 } from 'lucide-react';
import type { AICoachMode, AIConversationMessage, AppState, Note, Task } from '../types/os';
import { buildGroundedContext, SYSTEM_PROMPTS } from '../services/aiPrompts';
import { getTodayDateStr } from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  Button,
  SectionHeader,
  SegmentedControl,
  Surface,
  inputClassName,
} from '../components/ui/Primitives';

interface AICoachViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
  accessToken?: string | null;
}

const MODE_KEYS: Array<{
  id: AICoachMode;
  labelKey: string;
  promptKey: string;
}> = [
  { id: 'daily_planning', labelKey: 'ai_mode_daily', promptKey: 'ai_prompt_daily' },
  { id: 'learning_assistant', labelKey: 'ai_mode_learning', promptKey: 'ai_prompt_learning' },
  { id: 'project_assistant', labelKey: 'ai_mode_project', promptKey: 'ai_prompt_project' },
  { id: 'weekly_reflection', labelKey: 'ai_mode_weekly', promptKey: 'ai_prompt_weekly' },
  { id: 'knowledge_assistant', labelKey: 'ai_mode_knowledge', promptKey: 'ai_prompt_knowledge' },
  { id: 'accountability', labelKey: 'ai_mode_accountability', promptKey: 'ai_prompt_accountability' },
];

export function AICoachView({ state, onUpdate, accessToken }: AICoachViewProps) {
  const lang = state.settings.language;
  const [mode, setMode] = useState<AICoachMode>('daily_planning');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(false);

  const activeModeConfig = MODE_KEYS.find((m) => m.id === mode) || MODE_KEYS[0];
  const activeModeLabel = t(lang, activeModeConfig.labelKey);
  const activePromptPlaceholder = t(lang, activeModeConfig.promptKey);
  const groundedContext = buildGroundedContext(state, mode, input);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    const userMsg: AIConversationMessage = {
      id: `ai-u-${Date.now()}`,
      role: 'user',
      mode,
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    onUpdate((prev) => ({
      ...prev,
      aiMessages: [...prev.aiMessages, userMsg],
    }));
    setInput('');
    setLoading(true);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch('/api/ai/coach', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider: state.settings.aiSettings.provider,
          model: state.settings.aiSettings.model,
          customEndpoint: state.settings.aiSettings.customEndpoint,
          mode,
          systemInstruction: SYSTEM_PROMPTS[mode],
          context: buildGroundedContext(state, mode, trimmed),
          message: trimmed,
          history: state.aiMessages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const rawText = await res.text();
      let data: {
        reply?: string;
        provider?: string;
        model?: string;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { error: rawText.slice(0, 200) };
      }

      if (!res.ok || !data.reply) {
        throw new Error(data.error || `Server responded with status ${res.status}`);
      }

      const assistantMsg: AIConversationMessage = {
        id: `ai-a-${Date.now()}`,
        role: 'assistant',
        mode,
        content: data.reply,
        timestamp: new Date().toISOString(),
        provider: data.provider,
        model: data.model,
      };

      onUpdate((prev) => ({
        ...prev,
        aiMessages: [...prev.aiMessages, assistantMsg],
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach IDRIS AI service.'
      );
    } finally {
      setLoading(false);
    }
  };

  const saveAsEditableTask = (content: string) => {
    const firstLine = content.split('\n').find((l) => l.trim().length > 4) || 'AI Suggested Action';
    const cleanTitle = firstLine.replace(/^[-*#\d.\s]+/, '').slice(0, 110);
    const now = new Date().toISOString();
    const task: Task = {
      id: `task-${Date.now()}`,
      title: cleanTitle,
      description: content,
      status: 'todo',
      priority: 'medium',
      isTopThree: false,
      scheduledDate: getTodayDateStr(),
      estimatedMinutes: 30,
      postponedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
  };

  const saveAsNote = (content: string) => {
    const now = new Date().toISOString();
    const note: Note = {
      id: `note-${Date.now()}`,
      title: `IDRIS AI (${activeModeLabel}) — ${getTodayDateStr()}`,
      content,
      folder: 'AI Coach Insights',
      tags: ['idris-ai', mode],
      type: 'note',
      isFavorite: false,
      isBookmarked: false,
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, 'ai_title')}
        subtitle={`${t(lang, 'ai_subtitle')} · ${state.settings.aiSettings.provider} (${state.settings.aiSettings.model})`}
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowContext(!showContext)}>
              {showContext ? t(lang, 'hide_context') : t(lang, 'inspect_context')}
            </Button>
            {state.aiMessages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onUpdate((prev) => ({ ...prev, aiMessages: [] }))}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'clear_chat')}</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Mode Switcher */}
      <SegmentedControl
        options={MODE_KEYS.map((m) => ({ id: m.id, label: t(lang, m.labelKey) }))}
        value={mode}
        onChange={setMode}
      />

      {showContext && (
        <Surface className="p-4">
          <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
            {t(lang, 'ai_grounding_title')}
          </p>
          <pre className="text-[11px] font-mono whitespace-pre-wrap text-[var(--text-secondary)] max-h-60 overflow-y-auto leading-relaxed">
            {groundedContext}
          </pre>
        </Surface>
      )}

      {/* Conversation Container */}
      <Surface className="flex flex-col min-h-[440px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
          {state.aiMessages.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                {t(lang, 'ai_empty_title')} · {activeModeLabel}
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                {t(lang, 'ai_empty_desc')}
              </p>
              <div className="pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => sendMessage(activePromptPlaceholder)}
                >
                  {t(lang, 'run_prompt')} · {activeModeLabel}
                </Button>
              </div>
            </div>
          ) : (
            state.aiMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 rounded-xl border ${
                  msg.role === 'user'
                    ? 'bg-[var(--surface-secondary)] border-[var(--border-subtle)] ms-8'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] me-4'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] mb-1.5">
                  <span className="font-medium text-[var(--text-primary)]">
                    {msg.role === 'user' ? state.profile.name : t(lang, 'ai_title')} ·{' '}
                    {t(lang, MODE_KEYS.find((mk) => mk.id === msg.mode)?.labelKey || 'ai_mode_daily')}
                  </span>
                  {msg.model && <span className="font-mono">{msg.model}</span>}
                </div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                  {msg.content}
                </div>
                {msg.role === 'assistant' && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => saveAsEditableTask(msg.content)}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t(lang, 'save_as_task')}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => saveAsNote(msg.content)}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t(lang, 'save_to_brain')}</span>
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-xs text-[var(--text-secondary)]">
              {t(lang, 'ai_analyzing')}
            </div>
          )}

          {errorMsg && (
            <div className="p-4 rounded-xl border border-[var(--semantic-danger)]/35 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t(lang, 'ai_failed')}</p>
                <p className="mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[var(--border-subtle)] flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={activePromptPlaceholder}
            aria-label={t(lang, 'ai_title')}
            className={inputClassName}
          />
          <Button type="submit" variant="primary" disabled={loading || !input.trim()}>
            <Send className="w-4 h-4" />
            <span>{t(lang, 'send')}</span>
          </Button>
        </form>
      </Surface>
    </div>
  );
}
