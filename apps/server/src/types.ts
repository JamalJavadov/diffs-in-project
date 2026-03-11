export type ChangeStatus = 'staged' | 'unstaged' | 'untracked' | 'deleted';

export interface FileChange {
  path: string;
  status: ChangeStatus;
}

export interface FileDiff {
  left: string;
  right: string;
}

export interface InspectResponse {
  isRepo: boolean;
  changes: FileChange[];
}
