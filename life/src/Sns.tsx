import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ImageOff,
Link2,
Pencil,
Plus,
Search,
Star,
Trash2,
} from "lucide-react";
import { SiteMemoSection } from "./SiteMemo";
import { api, type ApiResponse } from "./api";
import {
Avatar,
ErrorNote,
FIELDS,
PrimaryButton,
Sheet,
fileToUpload,
inputCls,
labelCls,
relativeLabel,
timeLabel,
} from "./lib";

type Settings = ApiResponse<typeof api, "getSettings">;
type Post = ApiResponse<typeof api, "listPosts">["posts"][number];
type BookmarkItem = ApiResponse<typeof api, "listBookmarks">["bookmarks"][number];

type SnsTab = "profile" | "timeline" | "images" | "bookmarks";

const GENRE_PRESETS = ["スポット", "レシピ", "趣味", "期間限定", "商品", "その他"];

export function SnsView({ settings, openTool }: { settings: Settings; openTool: (id: string) => void }) {
  const [tab, setTab] = useState<SnsTab>("timeline");
  const accent = settings.colorSns;

  const tabs: { key: SnsTab; label: string }[] = [
    { key: "profile", label: "プロフィール" },
    { key: "timeline", label: "タイムライン" },
    { key: "images", label: "画像" },
    { key: "bookmarks", label: "ブックマーク" },
  ];

  return (
    <div>
      <div
        className="flex rounded-full bg-[var(--surface)] border border-[var(--border)] p-1 mb-4"
        role="tablist"
        aria-label="SNSタブ"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className="flex-1 rounded-full py-1.5 text-xs font-bold transition-colors"
            style={
              tab === t.key
                ? { background: accent, color: "#fff" }
                : { color: "var(--dim)" }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "timeline" && <Timeline settings={settings} />}
      {tab === "images" && (
        <>
          <div className="flex gap-1.5 mb-3 overflow-x-auto">
            {[
              { to: "files/upscale", label: "画像サイズ拡大" },
              { to: "files/png", label: "PNG・ZIP変換" },
              { to: "files/pdf", label: "PDF結合" },
            ].map((f) => (
              <button key={f.to} type="button" onClick={() => openTool(f.to)}
                className="shrink-0 rounded-full px-3 py-1.5 text-xs font-bold bg-[var(--surface)] border border-[var(--border)] text-[var(--dim)]">
                {f.label}
              </button>
            ))}
          </div>
          <ImageGrid accent={accent} />
        </>
      )}
      {tab === "bookmarks" && <Bookmarks accent={accent} openTool={openTool} />}
      {tab === "profile" && <Profile settings={settings} />}
    </div>
  );
}

// ---------- timeline ----------

function Timeline({ settings }: { settings: Settings }) {
  const accent = settings.colorSns;
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<Post | null>(null);
  const queryClient = useQueryClient();

  const postsQ = useQuery({
    queryKey: ["posts"],
    queryFn: () => api.listPosts({ limit: 50 }),
  });

  const star = useMutation({
    mutationFn: (id: number) => api.togglePostStar({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts"] }),
    onError: () => {},
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deletePost({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts"] }),
    onError: () => {},
  });

  return (
    <div className="space-y-3">
      {postsQ.isPending ? (
        <p className="text-sm text-[var(--dim)] text-center py-8">読み込み中…</p>
      ) : (postsQ.data?.posts.length ?? 0) === 0 ? (
        <div className="hub-card p-6 text-center">
          <p className="text-sm text-[var(--dim)]">
            まだ投稿がありません。
            <br />
            右下のペンボタンから、メモや感想を書いてみよう。
          </p>
        </div>
      ) : (
        postsQ.data?.posts.map((post) => (
          <article key={post.id} className="hub-card p-4">
            <div className="flex items-center gap-2.5">
              <Avatar name={settings.charName} size={36} variant={settings.birdColor} />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-strong)] truncate">
                  {settings.charName}
                </p>
                <p className="text-[11px] text-[var(--dim)]">
                  {timeLabel(post.createdAt)}
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-strong)] whitespace-pre-wrap break-words">
              {post.body}
            </p>
            {post.imageUrl && (
              <img
                src={post.imageUrl}
                alt="投稿画像"
                className="mt-3 w-full rounded-2xl object-cover max-h-72"
                loading="lazy"
              />
            )}
            <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex items-center gap-1">
              <button
                type="button"
                aria-label={post.starred ? "スターを外す" : "スターをつける"}
                onClick={() => star.mutate(post.id)}
                className="w-9 h-9 flex items-center justify-center rounded-full"
                style={{ color: post.starred ? "#e8a33d" : "var(--dim)" }}
              >
                <Star size={18} fill={post.starred ? "#e8a33d" : "none"} />
              </button>
              <button
                type="button"
                aria-label="投稿を編集"
                onClick={() => setEditing(post)}
                className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--dim)]"
              >
                <Pencil size={17} />
              </button>
              <button
                type="button"
                aria-label="投稿を削除"
                onClick={() => del.mutate(post.id)}
                className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--dim)]"
              >
                <Trash2 size={17} />
              </button>
            </div>
          </article>
        ))
      )}

      <button
        type="button"
        aria-label="新規投稿"
        onClick={() => setComposing(true)}
        className="fixed right-4 bottom-safe-offset-24 z-40 w-14 h-14 rounded-full shadow-lg flex items-center justify-center text-white active:scale-95 transition-transform"
        style={{ background: accent }}
      >
        <Pencil size={24} />
      </button>

      {composing && (
        <PostComposer accent={accent} onClose={() => setComposing(false)} />
      )}
      {editing && (
        <PostEditor
          post={editing}
          accent={accent}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function useImageUpload() {
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const up = await fileToUpload(file);
      const res = await api.uploadImage(up);
      setImageKey(res.key);
      setPreview(res.url);
    } catch {
      setError("画像を読み込めませんでした");
    } finally {
      setUploading(false);
    }
  };

  return { imageKey, preview, uploading, error, fileRef, pick, setPreview };
}

function PostComposer({
  accent,
  onClose,
}: {
  accent: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const up = useImageUpload();

  const add = useMutation({
    mutationFn: () =>
      api.addPost({
        body: body.trim(),
        imageKey: up.imageKey,
        imageUrl: imageUrl.trim() ? imageUrl.trim() : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      queryClient.invalidateQueries({ queryKey: ["postImages"] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "投稿できませんでした"),
  });

  const submit = () => {
    if (!body.trim()) {
      setError("本文を入力してください");
      return;
    }
    add.mutate();
  };

  return (
    <Sheet title="投稿する" onClose={onClose}>
      <label className={labelCls} htmlFor="post-body">
        本文（#ハッシュタグも書けます）
      </label>
      <textarea
        id="post-body"
        className={`${inputCls} min-h-28`}
        {...FIELDS.addPost.body}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="メモや感想を書こう"
      />
      <label className={labelCls} htmlFor="post-image-url">
        画像URL（任意）
      </label>
      <input
        id="post-image-url"
        className={inputCls}
        {...FIELDS.addPost.imageUrl}
        value={imageUrl}
        onChange={(e) => setImageUrl(e.target.value)}
        placeholder="https://…"
        inputMode="url"
      />
      <div className="mt-3">
        <input
          ref={up.fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="画像をアップロード"
          onChange={(e) => void up.pick(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => up.fileRef.current?.click()}
          className="rounded-full bg-[var(--pill)] px-4 py-2 text-xs font-bold text-[var(--text-strong)]"
        >
          {up.uploading ? "読み込み中…" : "画像をアップロード"}
        </button>
        {up.preview && (
          <img
            src={up.preview}
            alt="添付画像プレビュー"
            className="mt-3 w-full rounded-2xl object-cover max-h-52"
          />
        )}
      </div>
      <ErrorNote message={error ?? up.error} />
      <PrimaryButton color={accent} disabled={add.isPending} onClick={submit}>
        投稿
      </PrimaryButton>
    </Sheet>
  );
}

function PostEditor({
  post,
  accent,
  onClose,
}: {
  post: Post;
  accent: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState(post.body);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => api.updatePost({ id: post.id, body: body.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <Sheet title="投稿を編集" onClose={onClose}>
      <label className={labelCls} htmlFor="post-edit-body">
        本文
      </label>
      <textarea
        id="post-edit-body"
        className={`${inputCls} min-h-28`}
        {...FIELDS.updatePost.body}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <ErrorNote message={error} />
      <PrimaryButton
        color={accent}
        disabled={save.isPending}
        onClick={() => {
          if (!body.trim()) {
            setError("本文を入力してください");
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

// ---------- image grid ----------

function ImageGrid({ accent }: { accent: string }) {
  const imagesQ = useQuery({
    queryKey: ["postImages"],
    queryFn: () => api.listPostImages({ limit: 120 }),
  });
  const images = imagesQ.data?.images ?? [];

  if (imagesQ.isPending) {
    return <p className="text-sm text-[var(--dim)] text-center py-8">読み込み中…</p>;
  }
  if (images.length === 0) {
    return (
      <div className="hub-card p-8 text-center">
        <ImageOff size={32} className="mx-auto text-[var(--dim)]" aria-hidden />
        <p className="text-sm text-[var(--dim)] mt-3">
          まだ画像がありません。
          <br />
          投稿に画像をつけると、ここに並びます。
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-xs font-bold mb-2 px-1" style={{ color: accent }}>
        画像 {images.length}枚
      </p>
      <div className="grid grid-cols-3 gap-1.5">
        {images.map((img) => (
          <img
            key={img.postId}
            src={img.imageUrl}
            alt={`投稿画像 ${timeLabel(img.createdAt)}`}
            className="w-full aspect-square object-cover rounded-xl"
            loading="lazy"
          />
        ))}
      </div>
    </div>
  );
}

// ---------- bookmarks ----------

function Bookmarks({ accent, openTool }: { accent: string; openTool: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<BookmarkItem | null>(null);
  const queryClient = useQueryClient();

  const allQ = useQuery({
    queryKey: ["bookmarks", "", ""],
    queryFn: () => api.listBookmarks({ query: "", genre: "" }),
  });
  const listQ = useQuery({
    queryKey: ["bookmarks", query, genre],
    queryFn: () => api.listBookmarks({ query, genre }),
  });

  const genreCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of allQ.data?.bookmarks ?? []) {
      map.set(b.genre, (map.get(b.genre) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [allQ.data]);

  const del = useMutation({
    mutationFn: (id: number) => api.deleteBookmark({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
    onError: () => {},
  });

  const items = listQ.data?.bookmarks ?? [];
  const total = allQ.data?.bookmarks.length ?? 0;

  return (
    <div>
      <div className="relative mb-3">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
          aria-hidden
        />
        <input
          aria-label="キーワードで検索"
          className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 py-2.5 text-sm outline-none"
          {...FIELDS.listBookmarks.query}
          placeholder="キーワードで検索"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="flex items-center justify-between mb-3 px-1">
        <p className="text-sm font-bold text-[var(--text-strong)]">
          ブックマーク {total}件
        </p>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-full bg-[var(--text-strong)] text-white text-xs font-bold px-3.5 py-2"
        >
          <Plus size={14} /> 追加する
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        <span className="text-[11px] font-bold text-[var(--dim)] mr-1">ジャンル</span>
        <button
          type="button"
          onClick={() => setGenre("")}
          className="rounded-full px-3 py-1.5 text-xs font-bold"
          style={
            genre === ""
              ? { background: "#2f3338", color: "#fff" }
              : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }
          }
        >
          すべて {total}
        </button>
        {genreCounts.map(([g, count]) => (
          <button
            key={g}
            type="button"
            onClick={() => setGenre(genre === g ? "" : g)}
            className="rounded-full px-3 py-1.5 text-xs font-bold"
            style={
              genre === g
                ? { background: "#2f3338", color: "#fff" }
                : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }
            }
          >
            {g} {count}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {listQ.isPending ? (
          <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>
        ) : items.length === 0 ? (
          <div className="hub-card p-6 text-center">
            <p className="text-sm text-[var(--dim)]">
              ブックマークがありません。
              <br />
              気になるリンクを貼ってまとめよう。
            </p>
          </div>
        ) : (
          items.map((b) => (
            <article key={b.id} className="hub-card overflow-hidden">
              {b.imageUrl && (
                <img
                  src={b.imageUrl}
                  alt={b.title}
                  className="w-full h-36 object-cover"
                  loading="lazy"
                />
              )}
              <div className="p-4">
                <a
                  href={b.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-2"
                >
                  <Link2 size={15} className="mt-0.5 shrink-0" style={{ color: accent }} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--text-strong)] break-words">
                      {b.title}
                    </span>
                    <span className="block text-xs text-[var(--dim)] truncate">
                      {b.url}
                    </span>
                  </span>
                </a>
                <div className="mt-3 flex items-center gap-2">
                  <span
                    className="text-[11px] font-bold text-white rounded-full px-2.5 py-0.5"
                    style={{ background: accent }}
                  >
                    {b.genre}
                  </span>
                  <span className="text-[11px] text-[var(--dim)]">
                    {relativeLabel(b.createdAt)}
                  </span>
                  <span className="flex-1" />
                  <button
                    type="button"
                    aria-label="ブックマークを編集"
                    onClick={() => setEditing(b)}
                    className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--dim)]"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="ブックマークを削除"
                    onClick={() => del.mutate(b.id)}
                    className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--dim)]"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <SiteMemoSection query={query} accent={accent} openTool={openTool} />

      {adding && (
        <BookmarkForm accent={accent} onClose={() => setAdding(false)} />
      )}
      {editing && (
        <BookmarkForm
          accent={accent}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BookmarkForm({
  accent,
  initial,
  onClose,
}: {
  accent: string;
  initial?: BookmarkItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [genre, setGenre] = useState(initial?.genre ?? "趣味");
  const [error, setError] = useState<string | null>(null);
  const up = useImageUpload();

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateBookmark({
            id: initial.id,
            title: title.trim(),
            url: url.trim(),
            genre: genre.trim() || "その他",
          })
        : await api.addBookmark({
            title: title.trim(),
            url: url.trim(),
            genre: genre.trim() || "その他",
            imageKey: up.imageKey,
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const submit = () => {
    if (!title.trim()) {
      setError("タイトルを入力してください");
      return;
    }
    if (!url.trim()) {
      setError("URLを入力してください");
      return;
    }
    save.mutate();
  };

  return (
    <Sheet title={initial ? "ブックマークを編集" : "ブックマークを追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="bm-title">
        タイトル
      </label>
      <input
        id="bm-title"
        className={inputCls}
        {...FIELDS.addBookmark.title} {...FIELDS.updateBookmark.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例：気になるイベントの投稿"
      />
      <label className={labelCls} htmlFor="bm-url">
        URL
      </label>
      <input
        id="bm-url"
        className={inputCls}
        {...FIELDS.addBookmark.url} {...FIELDS.updateBookmark.url}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://x.com/…"
        inputMode="url"
      />
      <label className={labelCls} htmlFor="bm-genre">
        ジャンル
      </label>
      <input
        id="bm-genre"
        className={inputCls}
        {...FIELDS.addBookmark.genre} {...FIELDS.updateBookmark.genre}
        value={genre}
        onChange={(e) => setGenre(e.target.value)}
      />
      <div className="flex flex-wrap gap-1.5 mt-2">
        {GENRE_PRESETS.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGenre(g)}
            className="rounded-full px-3 py-1.5 text-xs font-bold"
            style={
              genre === g
                ? { background: accent, color: "#fff" }
                : { background: "var(--pill)", color: "var(--dim)" }
            }
          >
            {g}
          </button>
        ))}
      </div>
      {!initial && (
        <div className="mt-3">
          <input
            ref={up.fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="ブックマーク画像をアップロード"
            onChange={(e) => void up.pick(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => up.fileRef.current?.click()}
            className="rounded-full bg-[var(--pill)] px-4 py-2 text-xs font-bold text-[var(--text-strong)]"
          >
            {up.uploading ? "読み込み中…" : "画像をアップロード（任意）"}
          </button>
          {up.preview && (
            <img
              src={up.preview}
              alt="ブックマーク画像プレビュー"
              className="mt-3 w-full rounded-2xl object-cover max-h-44"
            />
          )}
        </div>
      )}
      <ErrorNote message={error ?? up.error} />
      <PrimaryButton color={accent} disabled={save.isPending} onClick={submit}>
        保存する
      </PrimaryButton>
    </Sheet>
  );
}

// ---------- profile ----------

function Profile({ settings }: { settings: Settings }) {
  const accent = settings.colorSns;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [intro, setIntro] = useState(settings.profileIntro);
  const [error, setError] = useState<string | null>(null);

  const postsQ = useQuery({
    queryKey: ["posts"],
    queryFn: () => api.listPosts({ limit: 100 }),
  });
  const bookmarksQ = useQuery({
    queryKey: ["bookmarks", "", ""],
    queryFn: () => api.listBookmarks({ query: "", genre: "" }),
  });

  const save = useMutation({
    mutationFn: () => api.updateSettings({ profileIntro: intro.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      setEditing(false);
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const postCount = postsQ.data?.posts.length ?? 0;
  const starCount = postsQ.data?.posts.filter((p) => p.starred).length ?? 0;
  const bmCount = bookmarksQ.data?.bookmarks.length ?? 0;

  return (
    <div className="hub-card p-5 text-center">
      <div className="flex justify-center">
        <Avatar name={settings.charName} size={84} variant={settings.birdColor} />
      </div>
      <p className="mt-3 text-lg font-bold text-[var(--text-strong)]">
        {settings.charName}
      </p>
      <p className="text-xs font-bold" style={{ color: accent }}>
        {settings.snsName}
      </p>
      {settings.profileIntro ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
          {settings.profileIntro}
        </p>
      ) : (
        <p className="mt-3 text-sm text-[var(--dim)]">自己紹介はまだありません。</p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: "投稿", value: postCount },
          { label: "スター", value: starCount },
          { label: "ブックマーク", value: bmCount },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl bg-[var(--surface-soft)] py-2.5">
            <p className="font-dot text-lg text-[var(--text-strong)]">{s.value}</p>
            <p className="text-[11px] text-[var(--dim)]">{s.label}</p>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setIntro(settings.profileIntro);
          setEditing(true);
        }}
        className="mt-4 inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-white"
        style={{ background: accent }}
      >
        <Pencil size={13} /> 自己紹介を編集
      </button>

      {editing && (
        <Sheet title="自己紹介を編集" onClose={() => setEditing(false)}>
          <div className="text-left">
            <label className={labelCls} htmlFor="profile-intro">
              自己紹介
            </label>
            <textarea
              id="profile-intro"
              className={`${inputCls} min-h-24`}
              {...FIELDS.updateSettings.profileIntro}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
            />
            <ErrorNote message={error} />
            <PrimaryButton
              color={accent}
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              保存する
            </PrimaryButton>
          </div>
        </Sheet>
      )}
    </div>
  );
}
