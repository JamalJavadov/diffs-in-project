export type ChangeStatus = 'staged' | 'unstaged' | 'untracked' | 'deleted';

export interface FileChange {
  path: string;
  status: ChangeStatus;
}

export interface InspectResponse {
  isRepo: boolean;
  changes: FileChange[];
}

export interface FileDiff {
  left: string;
  right: string;
}

const API_BASE = 'http://localhost:5005/api';

export const api = {
  async inspect(path: string): Promise<InspectResponse> {
    const res = await fetch(`${API_BASE}/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.error || 'Failed to inspect repository');
    }
    return res.json();
  },

  async getDiff(path: string, filePath: string, status: ChangeStatus): Promise<FileDiff> {
    const res = await fetch(`${API_BASE}/diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, filePath, status })
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.error || 'Failed to fetch diff');
    }
    return res.json();
  },

  async selectFolder(): Promise<string | null> {
    const res = await fetch(`${API_BASE}/select-folder`, {
      method: 'POST'
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.error || 'Failed to open folder picker');
    }
    const data = await res.json();
    return data.path;
  }
};
