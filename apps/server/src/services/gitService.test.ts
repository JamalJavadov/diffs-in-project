import { describe, it, expect, vi } from 'vitest';
import { GitService } from './gitService.js';
import { simpleGit } from 'simple-git';
import fs from 'fs/promises';

vi.mock('simple-git', () => ({
  simpleGit: vi.fn()
}));

vi.mock('fs/promises', () => ({
  default: {
    readFile: vi.fn(),
    open: vi.fn()
  }
}));

describe('GitService', () => {
  it('should return false if not a repo', async () => {
    const mockGit = {
      checkIsRepo: vi.fn().mockResolvedValue(false)
    };
    (simpleGit as any).mockReturnValue(mockGit);

    const service = new GitService();
    const result = await service.isRepo('/fake/path');
    expect(result).toBe(false);
  });

  it('should return changes with correct status', async () => {
    const mockStatus = {
      staged: ['staged-file.txt'],
      files: [
        { path: 'staged-file.txt', index: 'A', working_dir: ' ' },
        { path: 'unstaged-file.txt', index: ' ', working_dir: 'M' },
        { path: 'untracked-file.txt', index: '?', working_dir: '?' },
        { path: 'deleted-file.txt', index: ' ', working_dir: 'D' }
      ]
    };
    const mockGit = {
      status: vi.fn().mockResolvedValue(mockStatus)
    };
    (simpleGit as any).mockReturnValue(mockGit);

    const service = new GitService();
    const result = await service.getChanges('/fake/path');

    expect(result).toContainEqual({ path: 'staged-file.txt', status: 'staged' });
    expect(result).toContainEqual({ path: 'unstaged-file.txt', status: 'unstaged' });
    expect(result).toContainEqual({ path: 'untracked-file.txt', status: 'untracked' });
    expect(result).toContainEqual({ path: 'deleted-file.txt', status: 'deleted' });
  });

  it('should handle staged diff', async () => {
    const mockGit = {
      show: vi.fn()
        .mockResolvedValueOnce('old content')
        .mockResolvedValueOnce('staged content')
    };
    (simpleGit as any).mockReturnValue(mockGit);

    const service = new GitService();
    (service as any).checkBinary = vi.fn().mockResolvedValue(undefined);
    
    const result = await service.getDiff('/repo', 'file.txt', 'staged');
    expect(result).toEqual({ left: 'old content', right: 'staged content' });
  });

  it('should handle unstaged diff', async () => {
    const mockGit = {
      show: vi.fn().mockResolvedValue('staged content')
    };
    (simpleGit as any).mockReturnValue(mockGit);
    (fs.readFile as any).mockResolvedValue('working content');

    const service = new GitService();
    (service as any).checkBinary = vi.fn().mockResolvedValue(undefined);

    const result = await service.getDiff('/repo', 'file.txt', 'unstaged');
    expect(result).toEqual({ left: 'staged content', right: 'working content' });
  });

  it('should handle untracked diff', async () => {
    (fs.readFile as any).mockResolvedValue('new file content');
    const service = new GitService();
    (service as any).checkBinary = vi.fn().mockResolvedValue(undefined);

    const result = await service.getDiff('/repo', 'new.txt', 'untracked');
    expect(result).toEqual({ left: '', right: 'new file content' });
  });

  it('should handle deleted diff', async () => {
    const mockGit = {
      show: vi.fn().mockResolvedValue('old content')
    };
    (simpleGit as any).mockReturnValue(mockGit);
    const service = new GitService();

    const result = await service.getDiff('/repo', 'deleted.txt', 'deleted');
    expect(result).toEqual({ left: 'old content', right: '' });
  });

  it('should throw error for binary files', async () => {
    const service = new GitService();
    const mockFd = {
      read: vi.fn().mockResolvedValue({ bytesRead: 1 }),
      close: vi.fn()
    };
    (fs.open as any).mockResolvedValue(mockFd);
    (global as any).Buffer = {
      alloc: vi.fn().mockReturnValue(new Uint8Array([0]))
    };

    await expect(service.getDiff('/repo', 'file.png', 'unstaged'))
      .rejects.toThrow('Binary files are not supported');
  });
});
