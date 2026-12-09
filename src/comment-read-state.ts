export interface CommentReadStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ReadableComment {
  id: string;
  authorId: string;
}

export function createCommentReadState(
  storage: CommentReadStorage | null,
  boardId: string,
  userId: string,
) {
  const prefix = `infinite-canvas-read-v1:${encodeURIComponent(boardId)}:${encodeURIComponent(userId)}:`;
  const memory = new Set<string>();

  function has(key: string) {
    if (memory.has(key)) return true;
    try {
      return storage?.getItem(prefix + key) === '1';
    } catch {
      return false;
    }
  }

  function remember(key: string) {
    memory.add(key);
    try {
      storage?.setItem(prefix + key, '1');
    } catch {
      return;
    }
  }

  return {
    initialize(comments: readonly ReadableComment[]) {
      if (has('initialized')) return;
      for (const comment of comments) remember(`comment:${comment.id}`);
      remember('initialized');
    },
    isUnread(comment: ReadableComment) {
      return comment.authorId !== userId && !has(`comment:${comment.id}`);
    },
    markRead(commentIds: readonly string[]) {
      for (const id of commentIds) remember(`comment:${id}`);
    },
    storagePrefix: prefix,
  };
}
