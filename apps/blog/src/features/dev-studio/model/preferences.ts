import { DEFAULT_EXPORT_OPTIONS, type ExportOptions } from '@entities/publish-export';

const STORAGE_KEY = 'stv:dev-studio:options:v1';

export function loadStudioOptions(): ExportOptions {
  if (typeof window === 'undefined') return DEFAULT_EXPORT_OPTIONS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_EXPORT_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<ExportOptions>;
    return { ...DEFAULT_EXPORT_OPTIONS, ...parsed };
  } catch {
    return DEFAULT_EXPORT_OPTIONS;
  }
}

export function saveStudioOptions(options: ExportOptions): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Ignore storage quota errors in dev
  }
}
