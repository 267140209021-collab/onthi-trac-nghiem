import type { BackupPayload, CloudSyncConfig, QuizProgress } from '../types';
import {
  createBackupPayload,
  DEFAULT_SETTINGS,
  saveAllQuizProgress,
  saveSettings,
} from './storage';

const SYNC_CONFIG_KEY = 'onthi_v1_cloud_sync';
export const SYNC_FILENAME = 'onthi-trac-nghiem-sync.json';
const SYNC_DESCRIPTION = 'Ôn Thi Trắc Nghiệm — Cloud Sync (Private)';
export const GITHUB_TOKEN_CREATE_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=OnThiTracNghiem-Sync';

interface GitHubGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistResponse {
  id: string;
  html_url?: string;
  files?: Record<string, GitHubGistFile | undefined>;
}

export function loadCloudSyncConfig(): CloudSyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    if (!parsed.token || !parsed.gistId) return null;
    return {
      token: parsed.token,
      gistId: parsed.gistId,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      autoSync: typeof parsed.autoSync === 'boolean' ? parsed.autoSync : true,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCloudSyncConfig(config: CloudSyncConfig): void {
  try {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCloudSyncConfig(): void {
  try {
    localStorage.removeItem(SYNC_CONFIG_KEY);
  } catch {
    // Ignore
  }
}

function normalizeQuizProgress(raw: Partial<QuizProgress> | undefined): QuizProgress {
  return {
    answers: raw?.answers && typeof raw.answers === 'object' ? raw.answers : {},
    correctMap: raw?.correctMap && typeof raw.correctMap === 'object' ? raw.correctMap : {},
    starred: Array.isArray(raw?.starred) ? raw.starred : [],
    hard: Array.isArray(raw?.hard) ? raw.hard : [],
    notes: raw?.notes && typeof raw.notes === 'object' ? raw.notes : {},
    reviewMastered: Array.isArray(raw?.reviewMastered) ? raw.reviewMastered : [],
    repeatWrong:
      raw?.repeatWrong && typeof raw.repeatWrong === 'object' ? raw.repeatWrong : {},
    currentQuestionId:
      typeof raw?.currentQuestionId === 'number' ? raw.currentQuestionId : null,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

function quizDataScore(p: QuizProgress): number {
  return (
    Object.keys(p.answers).length * 2 +
    p.starred.length +
    p.hard.length +
    (p.reviewMastered?.length ?? 0) +
    Object.keys(p.repeatWrong ?? {}).length
  );
}

function progressEquals(a: QuizProgress | undefined, b: QuizProgress | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.updatedAt !== b.updatedAt || a.currentQuestionId !== b.currentQuestionId) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function mergePayloads(
  local: BackupPayload,
  remote: Partial<BackupPayload> | null
): {
  merged: BackupPayload;
  localChanged: boolean;
  remoteNeedsPush: boolean;
} {
  if (!remote || typeof remote !== 'object' || !remote.progress || typeof remote.progress !== 'object') {
    return { merged: local, localChanged: false, remoteNeedsPush: true };
  }

  const allQuizIds = new Set<string>([
    ...Object.keys(local.progress),
    ...Object.keys(remote.progress),
  ]);

  const mergedProgress: Record<string, QuizProgress> = {};
  let localChanged = false;
  let remoteNeedsPush = false;

  for (const quizId of allQuizIds) {
    const loc = local.progress[quizId] ? normalizeQuizProgress(local.progress[quizId]) : undefined;
    const rem = remote.progress[quizId]
      ? normalizeQuizProgress(remote.progress[quizId])
      : undefined;

    if (loc && !rem) {
      mergedProgress[quizId] = loc;
      remoteNeedsPush = true;
    } else if (!loc && rem) {
      mergedProgress[quizId] = rem;
      localChanged = true;
    } else if (loc && rem) {
      if (progressEquals(loc, rem)) {
        mergedProgress[quizId] = loc;
      } else if (rem.updatedAt > loc.updatedAt) {
        mergedProgress[quizId] = rem;
        localChanged = true;
      } else if (loc.updatedAt > rem.updatedAt) {
        mergedProgress[quizId] = loc;
        remoteNeedsPush = true;
      } else {
        // Same timestamp tie-breaker: keep the one with more recorded items
        if (quizDataScore(rem) > quizDataScore(loc)) {
          mergedProgress[quizId] = rem;
          localChanged = true;
        } else {
          mergedProgress[quizId] = loc;
          if (!progressEquals(loc, rem)) remoteNeedsPush = true;
        }
      }
    }
  }

  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...(remote.settings && typeof remote.settings === 'object' ? remote.settings : {}),
    ...local.settings,
  };

  // Preserve remote lastQuiz if local doesn't have one yet
  if (!mergedSettings.lastQuiz && remote.settings?.lastQuiz) {
    mergedSettings.lastQuiz = remote.settings.lastQuiz;
    localChanged = true;
  }

  const merged: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: mergedSettings,
    progress: mergedProgress,
  };

  return { merged, localChanged, remoteNeedsPush };
}

export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

async function githubRequest<T>(
  path: string,
  token: string,
  init?: RequestInit
): Promise<{ status: number; data: T }> {
  let res: Response;
  try {
    res = await fetch(`https://api.github.com${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error('Không thể kết nối tới GitHub. Vui lòng kiểm tra mạng Internet.');
  }

  if (res.status === 401) {
    throw new Error('Token GitHub không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại.');
  }
  if (res.status === 403 || res.status === 429) {
    let apiMsg = '';
    try {
      const errBody = (await res.json()) as { message?: string };
      apiMsg = typeof errBody?.message === 'string' ? errBody.message : '';
    } catch {
      // Ignore body parse errors
    }

    const retryAfterHeader = res.headers.get('Retry-After');
    const remainingHeader = res.headers.get('X-RateLimit-Remaining');
    const resetHeader = res.headers.get('X-RateLimit-Reset');
    const isRateLimit =
      res.status === 429 ||
      retryAfterHeader !== null ||
      remainingHeader === '0' ||
      /rate limit|secondary|abuse|too many|slow down/i.test(apiMsg);

    if (isRateLimit) {
      let retryAfterMs = 60_000;
      const retrySec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      if (Number.isFinite(retrySec) && retrySec > 0) {
        retryAfterMs = retrySec * 1000;
      } else if (remainingHeader === '0' && resetHeader) {
        const resetSec = Number(resetHeader);
        if (Number.isFinite(resetSec) && resetSec > 0) {
          retryAfterMs = Math.max(30_000, resetSec * 1000 - Date.now());
        }
      }
      retryAfterMs = Math.min(Math.max(retryAfterMs, 30_000), 300_000);
      const waitSec = Math.ceil(retryAfterMs / 1000);
      throw new RateLimitError(
        `GitHub tạm giới hạn tốc độ do đồng bộ liên tục. Bài làm vẫn lưu an toàn trên máy và sẽ tự đồng bộ lại sau ${waitSec} giây (không cần tạo lại Token).`,
        retryAfterMs
      );
    }

    throw new Error(
      'Token không có quyền "gist" (403). Hãy kiểm tra lại quyền gist của Token.'
    );
  }
  if (res.status === 404) {
    return { status: 404, data: null as T };
  }
  if (!res.ok) {
    throw new Error(`GitHub API trả về lỗi (${res.status}). Vui lòng thử lại sau.`);
  }

  const data = (await res.json()) as T;
  return { status: res.status, data };
}

async function createSyncGist(token: string, payload: BackupPayload): Promise<string> {
  const { data } = await githubRequest<GitHubGistResponse>('/gists', token, {
    method: 'POST',
    body: JSON.stringify({
      description: SYNC_DESCRIPTION,
      public: false,
      files: {
        [SYNC_FILENAME]: {
          content: JSON.stringify(payload),
        },
      },
    }),
  });
  if (!data?.id) {
    throw new Error('Không thể tạo kho Gist đồng bộ trên GitHub.');
  }
  return data.id;
}

async function updateSyncGist(
  token: string,
  gistId: string,
  payload: BackupPayload
): Promise<void> {
  const { status } = await githubRequest<GitHubGistResponse>(`/gists/${gistId}`, token, {
    method: 'PATCH',
    body: JSON.stringify({
      description: SYNC_DESCRIPTION,
      files: {
        [SYNC_FILENAME]: {
          content: JSON.stringify(payload),
        },
      },
    }),
  });
  if (status === 404) {
    throw new Error('Kho Gist đồng bộ không còn tồn tại trên GitHub.');
  }
}

async function fetchRemotePayload(
  token: string,
  gistId: string
): Promise<{ exists: boolean; payload: Partial<BackupPayload> | null }> {
  const { status, data } = await githubRequest<GitHubGistResponse>(`/gists/${gistId}`, token);
  if (status === 404 || !data) {
    return { exists: false, payload: null };
  }
  const file = data.files?.[SYNC_FILENAME];
  if (!file) {
    return { exists: true, payload: null };
  }

  let content = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, { cache: 'no-store' });
    if (rawRes.ok) {
      content = await rawRes.text();
    }
  }

  if (!content.trim()) {
    return { exists: true, payload: null };
  }

  try {
    return { exists: true, payload: JSON.parse(content) as Partial<BackupPayload> };
  } catch {
    return { exists: true, payload: null };
  }
}

export interface SyncResult {
  config: CloudSyncConfig;
  localChanged: boolean;
  pushed: boolean;
  quizCount: number;
  mode?: 'connected-existing' | 'created-new';
}

export async function connectWithToken(rawToken: string): Promise<SyncResult> {
  const token = rawToken.trim();
  if (!token) {
    throw new Error('Vui lòng dán mã GitHub Personal Access Token.');
  }

  // Fetch GitHub username (gracefully skip if fine-grained token doesn't grant profile read)
  let username: string | undefined;
  try {
    const userRes = await githubRequest<{ login?: string }>('/user', token);
    username = userRes.data?.login;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('không hợp lệ') || msg.includes('hết hạn') || msg.includes('Internet')) {
      throw err;
    }
  }

  // Search existing secret gists for SYNC_FILENAME so PC & Phone auto-pair with the same Token!
  const listRes = await githubRequest<GitHubGistResponse[]>('/gists?per_page=100', token);
  const existingGist = Array.isArray(listRes.data)
    ? listRes.data.find((g) => Boolean(g.files && g.files[SYNC_FILENAME]))
    : undefined;

  if (existingGist) {
    const initialConfig: CloudSyncConfig = {
      token,
      gistId: existingGist.id,
      username,
      autoSync: true,
    };
    const synced = await syncWithGist(initialConfig);
    return { ...synced, mode: 'connected-existing' };
  }

  // Otherwise create a brand new private Gist with current local data
  const localPayload = createBackupPayload();
  const newGistId = await createSyncGist(token, localPayload);
  const nextConfig: CloudSyncConfig = {
    token,
    gistId: newGistId,
    username,
    autoSync: true,
    lastSyncedAt: Date.now(),
  };
  saveCloudSyncConfig(nextConfig);

  return {
    config: nextConfig,
    localChanged: false,
    pushed: true,
    quizCount: Object.keys(localPayload.progress).length,
    mode: 'created-new',
  };
}

export async function syncWithGist(config: CloudSyncConfig): Promise<SyncResult> {
  const localPayload = createBackupPayload();
  const remoteRes = await fetchRemotePayload(config.token, config.gistId);

  // If the user deleted the gist on GitHub, recreate it automatically
  if (!remoteRes.exists) {
    const newGistId = await createSyncGist(config.token, localPayload);
    const nextConfig: CloudSyncConfig = {
      ...config,
      gistId: newGistId,
      lastSyncedAt: Date.now(),
    };
    saveCloudSyncConfig(nextConfig);
    return {
      config: nextConfig,
      localChanged: false,
      pushed: true,
      quizCount: Object.keys(localPayload.progress).length,
    };
  }

  const { merged, localChanged, remoteNeedsPush } = mergePayloads(
    localPayload,
    remoteRes.payload
  );

  if (localChanged) {
    saveAllQuizProgress(merged.progress, { preserveTimestamp: true });
    saveSettings(merged.settings);
  }

  if (remoteNeedsPush) {
    await updateSyncGist(config.token, config.gistId, merged);
  }

  const nextConfig: CloudSyncConfig = {
    ...config,
    lastSyncedAt: Date.now(),
  };
  saveCloudSyncConfig(nextConfig);

  return {
    config: nextConfig,
    localChanged,
    pushed: remoteNeedsPush,
    quizCount: Object.keys(merged.progress).length,
  };
}
