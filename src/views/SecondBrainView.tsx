import React, { useState } from 'react';
import { Plus, Star, Bookmark, Trash2, ExternalLink, Search } from 'lucide-react';
import type { AppState, Note, NoteType, ResourceItem } from '../types/os';
import { isSafeHttpUrl } from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  ModalDialog,
  SectionHeader,
  SegmentedControl,
  Surface,
  inputClassName,
} from '../components/ui/Primitives';

interface SecondBrainViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
}

function SafeMarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n');
  return (
    <div className="space-y-2 text-sm text-[var(--text-primary)] leading-relaxed">
      {lines.map((line, idx) => {
        if (line.startsWith('# ')) {
          return (
            <h3 key={idx} className="font-display text-lg font-semibold pt-2">
              {line.slice(2)}
            </h3>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h4 key={idx} className="font-display text-sm font-semibold pt-2 text-[var(--accent-primary)]">
              {line.slice(3)}
            </h4>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <p key={idx} className="ps-3 flex gap-2">
              <span className="text-[var(--text-muted)]">•</span>
              <span>{line.slice(2)}</span>
            </p>
          );
        }
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }
        return <p key={idx}>{line}</p>;
      })}
    </div>
  );
}

export function SecondBrainView({ state, onUpdate }: SecondBrainViewProps) {
  const lang = state.settings.language;
  const [filterType, setFilterType] = useState<'all' | NoteType | 'favorites' | 'resources'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string>(state.notes[0]?.id || '');
  const [previewMode, setPreviewMode] = useState<'edit' | 'preview'>('edit');

  const [resModalOpen, setResModalOpen] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resCat, setResCat] = useState('AI Engineering');
  const [resNotes, setResNotes] = useState('');
  const [resError, setResError] = useState('');

  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);

  const noteTypeLabel = (type: NoteType) => {
    const map: Record<NoteType, string> = {
      note: t(lang, 'note_type_note'),
      learning_note: t(lang, 'note_type_learning'),
      project_doc: t(lang, 'note_type_project_doc'),
      prompt: t(lang, 'note_type_prompt'),
      certificate: t(lang, 'note_type_certificate'),
      inbox: t(lang, 'note_type_inbox'),
    };
    return map[type] || type;
  };

  const filteredNotes = state.notes.filter((n) => {
    if (filterType === 'favorites' && !n.isFavorite) return false;
    if (filterType !== 'all' && filterType !== 'favorites' && filterType !== 'resources') {
      if (n.type !== filterType) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        n.folder.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeNote =
    state.notes.find((n) => n.id === selectedNoteId) || filteredNotes[0] || null;

  const createNote = (type: NoteType = 'note') => {
    const now = new Date().toISOString();
    const id = `note-${Date.now()}`;
    const defaultTitle = t(lang, 'untitled_note');
    const newNote: Note = {
      id,
      title: defaultTitle,
      content: `# ${defaultTitle}\n\n`,
      folder: type === 'prompt' ? 'Prompt Library' : type === 'inbox' ? 'Inbox' : 'General',
      tags: [],
      type,
      isFavorite: false,
      isBookmarked: false,
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
    setSelectedNoteId(id);
    setFilterType('all');
    setPreviewMode('edit');
  };

  const updateNote = (id: string, patch: Partial<Note>) => {
    onUpdate((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      ),
    }));
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !isSafeHttpUrl(resUrl.trim())) {
      setResError(t(lang, 'resource_error'));
      return;
    }
    const item: ResourceItem = {
      id: `res-${Date.now()}`,
      title: resTitle.trim(),
      url: resUrl.trim(),
      category: resCat.trim() || t(lang, 'general'),
      notes: resNotes.trim(),
      isBookmarked: true,
      linkedSkillIds: [],
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, resources: [item, ...prev.resources] }));
    setResTitle('');
    setResUrl('');
    setResNotes('');
    setResError('');
    setResModalOpen(false);
  };

  const filterOptions: Array<{ id: 'all' | NoteType | 'favorites' | 'resources'; label: string }> = [
    { id: 'all', label: t(lang, 'filter_all_notes') },
    { id: 'inbox', label: t(lang, 'filter_inbox') },
    { id: 'prompt', label: t(lang, 'filter_prompts') },
    { id: 'certificate', label: t(lang, 'filter_certificates') },
    { id: 'favorites', label: t(lang, 'filter_favorites') },
    { id: 'resources', label: `${t(lang, 'filter_resources')} (${state.resources.length})` },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, 'brain_title')}
        subtitle={t(lang, 'brain_subtitle')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setResModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_resource')}</span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => createNote('note')}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_note')}</span>
            </Button>
          </div>
        }
      />

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedControl
          options={filterOptions}
          value={filterType}
          onChange={setFilterType}
        />

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, 'filter_notes_placeholder')}
            aria-label={t(lang, 'filter_notes_placeholder')}
            className={`${inputClassName} ps-9`}
          />
        </div>
      </div>

      {filterType === 'resources' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.resources.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState
                title={t(lang, 'no_resources_title')}
                description={t(lang, 'no_resources_desc')}
                actionLabel={t(lang, 'add_resource')}
                onAction={() => setResModalOpen(true)}
              />
            </div>
          ) : (
            state.resources.map((r) => (
              <Surface key={r.id} className="p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)]">{r.category}</span>
                    {isSafeHttpUrl(r.url) && (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[var(--accent-primary)] inline-flex items-center gap-1 hover:underline"
                      >
                        <span>{t(lang, 'open')}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] mt-1">{r.title}</h3>
                  {r.notes && (
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{r.notes}</p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <span>
                    {r.linkedSkillIds
                      .map((id) => state.skills.find((s) => s.id === id)?.name)
                      .filter(Boolean)
                      .join(', ') || t(lang, 'general')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        resources: prev.resources.filter((item) => item.id !== r.id),
                      }))
                    }
                    aria-label={`${t(lang, 'delete')} ${r.title}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Surface>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Note List */}
          <Surface className="divide-y divide-[var(--border-subtle)] max-h-[680px] overflow-y-auto">
            {filteredNotes.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                {t(lang, 'empty_notes')}
              </div>
            ) : (
              filteredNotes.map((n) => {
                const isSelected = activeNote?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSelectedNoteId(n.id)}
                    className={`w-full text-start p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-primary)] ${
                      isSelected
                        ? 'bg-[var(--surface-elevated)]'
                        : 'hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {n.title}
                      </p>
                      {n.isFavorite && (
                        <Star
                          className="w-3.5 h-3.5 text-[var(--semantic-warning)] shrink-0"
                          fill="currentColor"
                        />
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1 truncate">
                      {n.folder} · {noteTypeLabel(n.type)}
                    </p>
                  </button>
                );
              })
            )}
          </Surface>

          {/* Note Editor / Preview */}
          <Surface className="lg:col-span-2 p-5">
            {!activeNote ? (
              <EmptyState
                title={t(lang, 'select_or_create_note')}
                description={t(lang, 'select_or_create_note_desc')}
                actionLabel={t(lang, 'add_note')}
                onAction={() => createNote('note')}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                  <SegmentedControl
                    options={[
                      { id: 'edit', label: t(lang, 'edit_markdown') },
                      { id: 'preview', label: t(lang, 'preview_markdown') },
                    ]}
                    value={previewMode}
                    onChange={setPreviewMode}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateNote(activeNote.id, { isFavorite: !activeNote.isFavorite })}
                      aria-label={t(lang, 'toggle_favorite')}
                      className={`p-2 rounded-lg border border-[var(--border-subtle)] transition-colors cursor-pointer ${
                        activeNote.isFavorite
                          ? 'text-[var(--semantic-warning)] bg-[var(--semantic-warning-soft)] border-[var(--semantic-warning)]/25'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <Star className="w-4 h-4" fill={activeNote.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateNote(activeNote.id, { isBookmarked: !activeNote.isBookmarked })
                      }
                      aria-label={t(lang, 'toggle_bookmark')}
                      className={`p-2 rounded-lg border border-[var(--border-subtle)] transition-colors cursor-pointer ${
                        activeNote.isBookmarked
                          ? 'text-[var(--accent-primary)] bg-[var(--accent-soft)] border-[var(--accent-primary)]/25'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={activeNote.isBookmarked ? 'currentColor' : 'none'}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteNoteId(activeNote.id)}
                      aria-label={`${t(lang, 'delete')} ${activeNote.title}`}
                      className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                  aria-label={t(lang, 'title_label')}
                  className="w-full font-display text-lg font-semibold text-[var(--text-primary)] bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent-primary)] pb-1"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <FieldLabel htmlFor="note-folder">{t(lang, 'folder_label')}</FieldLabel>
                    <input
                      id="note-folder"
                      type="text"
                      value={activeNote.folder}
                      onChange={(e) => updateNote(activeNote.id, { folder: e.target.value })}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="note-type">{t(lang, 'note_type_label')}</FieldLabel>
                    <select
                      id="note-type"
                      value={activeNote.type}
                      onChange={(e) => updateNote(activeNote.id, { type: e.target.value as NoteType })}
                      className={inputClassName}
                    >
                      <option value="note">{t(lang, 'note_type_note')}</option>
                      <option value="learning_note">{t(lang, 'note_type_learning')}</option>
                      <option value="project_doc">{t(lang, 'note_type_project_doc')}</option>
                      <option value="prompt">{t(lang, 'note_type_prompt')}</option>
                      <option value="certificate">{t(lang, 'note_type_certificate')}</option>
                      <option value="inbox">{t(lang, 'note_type_inbox')}</option>
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="note-proj">{t(lang, 'linked_project')}</FieldLabel>
                    <select
                      id="note-proj"
                      value={activeNote.linkedProjectId || ''}
                      onChange={(e) =>
                        updateNote(activeNote.id, {
                          linkedProjectId: e.target.value || undefined,
                        })
                      }
                      className={inputClassName}
                    >
                      <option value="">{t(lang, 'none')}</option>
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="note-lp">{t(lang, 'linked_learning_path')}</FieldLabel>
                    <select
                      id="note-lp"
                      value={activeNote.linkedLearningPathId || ''}
                      onChange={(e) =>
                        updateNote(activeNote.id, {
                          linkedLearningPathId: e.target.value || undefined,
                        })
                      }
                      className={inputClassName}
                    >
                      <option value="">{t(lang, 'none')}</option>
                      {state.learningPaths.map((lp) => (
                        <option key={lp.id} value={lp.id}>
                          {lp.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="note-skill">{t(lang, 'linked_skill')}</FieldLabel>
                    <select
                      id="note-skill"
                      value={activeNote.linkedSkillId || ''}
                      onChange={(e) =>
                        updateNote(activeNote.id, {
                          linkedSkillId: e.target.value || undefined,
                        })
                      }
                      className={inputClassName}
                    >
                      <option value="">{t(lang, 'none')}</option>
                      {state.skills.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="note-tags">{t(lang, 'tags_label')}</FieldLabel>
                  <input
                    id="note-tags"
                    type="text"
                    value={activeNote.tags.join(', ')}
                    onChange={(e) =>
                      updateNote(activeNote.id, {
                        tags: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className={inputClassName}
                  />
                </div>

                {previewMode === 'edit' ? (
                  <textarea
                    rows={12}
                    value={activeNote.content}
                    onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                    aria-label={t(lang, 'qc_markdown_content')}
                    className={`${inputClassName} font-mono text-xs leading-relaxed`}
                  />
                ) : (
                  <div className="p-4 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-subtle)] min-h-[260px]">
                    <SafeMarkdownPreview markdown={activeNote.content} />
                  </div>
                )}
              </div>
            )}
          </Surface>
        </div>
      )}

      <ModalDialog open={resModalOpen} onClose={() => setResModalOpen(false)} title={t(lang, 'add_resource')}>
        <form onSubmit={handleAddResource} className="space-y-4">
          <div>
            <FieldLabel htmlFor="r-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="r-title"
              type="text"
              required
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="r-url">URL</FieldLabel>
            <input
              id="r-url"
              type="url"
              required
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://..."
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="r-cat">{t(lang, 'category_label')}</FieldLabel>
            <input
              id="r-cat"
              type="text"
              value={resCat}
              onChange={(e) => setResCat(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="r-notes">{t(lang, 'notes_label')}</FieldLabel>
            <textarea
              id="r-notes"
              rows={2}
              value={resNotes}
              onChange={(e) => setResNotes(e.target.value)}
              className={inputClassName}
            />
          </div>
          {resError && <p className="text-xs text-[var(--semantic-danger)]">{resError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResModalOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'save_resource')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteNoteId)}
        title={t(lang, 'delete_note_title')}
        description={t(lang, 'delete_note_desc')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteNoteId(null)}
        onConfirm={() => {
          if (!deleteNoteId) return;
          onUpdate((prev) => ({
            ...prev,
            notes: prev.notes.filter((n) => n.id !== deleteNoteId),
          }));
          setDeleteNoteId(null);
        }}
      />
    </div>
  );
}
