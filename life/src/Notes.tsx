import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
ErrorNote,
FIELDS,
PrimaryButton,
Sheet,
inputCls,
labelCls,
pad,
timeLabel,
} from "./lib";
import type { NoteKind } from "./Home";

type Note = ApiResponse<typeof api, "listNotes">["notes"][number];

export const NOTE_META: Record<
  NoteKind,
  { title: string; addLabel: string; titlePlaceholder: string }
> = {
  list: {
    title: "リスト",
    addLabel: "リストに追加",
    titlePlaceholder: "例：買いたいもの",
  },
  review: {
    title: "作品感想ノート",
    addLabel: "感想を追加",
    titlePlaceholder: "例：作品名",
  },
  travel: {
    title: "旅行メモ",
    addLabel: "メモを追加",
    titlePlaceholder: "例：行き先や日程",
  },
  attendance: {
    title: "勤怠",
    addLabel: "打刻を追加",
    titlePlaceholder: "例：出勤",
  },
};

export function NotesView({
  kind,
  accent,
}: {
  kind: NoteKind;
  accent: string;
}) {
  const meta = NOTE_META[kind];
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);

  const notesQ = useQuery({
    queryKey: ["notes", kind],
    queryFn: () => api.listNotes({ kind }),
  });

  const del = useMutation({
    mutationFn: (id: number) => api.deleteNote({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notes", kind] }),
    onError: () => {},
  });

  const stamp = useMutation({
    mutationFn: (title: string) => api.addNote({ kind, title, body: "" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notes", kind] }),
    onError: () => {},
  });

  const notes = notesQ.data?.notes ?? [];

  return (
    <div>
      {kind === "attendance" && (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            onClick={() => stamp.mutate("出勤")}
            className="hub-card p-4 flex items-center justify-center gap-2 font-bold text-[var(--text-strong)] active:scale-[0.98] transition-transform"
          >
            <LogIn size={19} style={{ color: accent }} /> 出勤打刻
          </button>
          <button
            type="button"
            onClick={() => stamp.mutate("退勤")}
            className="hub-card p-4 flex items-center justify-center gap-2 font-bold text-[var(--text-strong)] active:scale-[0.98] transition-transform"
          >
            <LogOut size={19} style={{ color: accent }} /> 退勤打刻
          </button>
        </div>
      )}

      <div className="flex items-center justify-between mb-3 px-1">
        <p className="text-sm font-bold text-[var(--text-strong)]">
          {notes.length}件
        </p>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold text-white"
          style={{ background: accent }}
        >
          <Plus size={14} /> {meta.addLabel}
        </button>
      </div>

      <div className="space-y-3">
        {notesQ.isPending ? (
          <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>
        ) : notes.length === 0 ? (
          <div className="hub-card p-6 text-center">
            <p className="text-sm text-[var(--dim)]">まだ何もありません。</p>
          </div>
        ) : (
          notes.map((n) => (
            <article key={n.id} className="hub-card p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[var(--text-strong)] break-words">
                    {n.title}
                  </p>
                  <p className="text-[11px] text-[var(--dim)] mt-0.5">
                    {kind === "attendance"
                      ? `${new Date(n.createdAt).getMonth() + 1}/${new Date(n.createdAt).getDate()} ${pad(new Date(n.createdAt).getHours())}:${pad(new Date(n.createdAt).getMinutes())}`
                      : timeLabel(n.createdAt)}
                  </p>
                  {n.body && (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap break-words">
                      {n.body}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="メモを編集"
                  onClick={() => setEditing(n)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label="メモを削除"
                  onClick={() => del.mutate(n.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      {adding && (
        <NoteForm kind={kind} accent={accent} onClose={() => setAdding(false)} />
      )}
      {editing && (
        <NoteForm
          kind={kind}
          accent={accent}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function NoteForm({
  kind,
  accent,
  initial,
  onClose,
}: {
  kind: NoteKind;
  accent: string;
  initial?: Note;
  onClose: () => void;
}) {
  const meta = NOTE_META[kind];
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateNote({
            id: initial.id,
            title: title.trim(),
            body: body.trim(),
          })
        : await api.addNote({ kind, title: title.trim(), body: body.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes", kind] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <Sheet title={initial ? "メモを編集" : meta.addLabel} onClose={onClose}>
      <label className={labelCls} htmlFor="note-title">
        タイトル
      </label>
      <input
        id="note-title"
        className={inputCls}
        {...FIELDS.addNote.title} {...FIELDS.updateNote.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={meta.titlePlaceholder}
      />
      <label className={labelCls} htmlFor="note-body">
        メモ
      </label>
      <textarea
        id="note-body"
        className={`${inputCls} min-h-28`}
        {...FIELDS.addNote.body} {...FIELDS.updateNote.body}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <ErrorNote message={error} />
      <PrimaryButton
        color={accent}
        disabled={save.isPending}
        onClick={() => {
          if (!title.trim()) {
            setError("タイトルを入力してください");
            return;
          }
          save.mutate();
        }}
      >
        保存する
      </PrimaryButton>
    </Sheet>
  );
}
