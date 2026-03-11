import { simpleGit } from 'simple-git';
import path from 'path';
import fs from 'fs/promises';
import { FileChange, FileDiff, ChangeStatus } from '../types.js';

export class GitService {
  async isRepo(repoPath: string): Promise<boolean> {
    try {
      const normalizedPath = path.resolve(repoPath);
      const git = simpleGit(normalizedPath);
      const isRepo = await git.checkIsRepo();
      console.log(`Checking isRepo for: "${normalizedPath}" -> ${isRepo}`);
      return isRepo;
    } catch (err) {
      console.error(`Error checking isRepo for ${repoPath}:`, err);
      return false;
    }
  }

  async getChanges(repoPath: string): Promise<FileChange[]> {
    const normalizedPath = path.resolve(repoPath);
    const git = simpleGit(normalizedPath);
    const status = await git.status();
    const changes: FileChange[] = [];

    status.staged.forEach((p) => {
      changes.push({ path: p, status: 'staged' });
    });

    status.files.forEach((file) => {
      if (status.staged.includes(file.path)) return;
      
      let statusChar: ChangeStatus = 'unstaged';
      if (file.index === '?') {
        statusChar = 'untracked';
      } else if (file.working_dir === 'D') {
        statusChar = 'deleted';
      }
      
      changes.push({ path: file.path, status: statusChar });
    });

    return changes;
  }

  async getDiff(repoPath: string, filePath: string, status: ChangeStatus): Promise<FileDiff> {
    const normalizedPath = path.resolve(repoPath);
    const git = simpleGit(normalizedPath);
    const fullPath = path.resolve(normalizedPath, filePath);

    if (status !== 'deleted') {
      await this.checkBinary(fullPath);
    }

    let left = '';
    let right = '';

    try {
      switch (status) {
        case 'staged':
          left = await git.show([`HEAD:${filePath}`]);
          right = await git.show([`:${filePath}`]);
          break;
        case 'unstaged':
          left = await git.show([`:${filePath}`]);
          right = await fs.readFile(fullPath, 'utf-8');
          break;
        case 'untracked':
          left = '';
          right = await fs.readFile(fullPath, 'utf-8');
          break;
        case 'deleted':
          left = await git.show([`HEAD:${filePath}`]);
          right = '';
          break;
      }
    } catch (err) {
      // If HEAD:file fails (new file), assume empty
    }

    return { left, right };
  }

  private async checkBinary(fullPath: string): Promise<void> {
    let fd;
    try {
      const buffer = Buffer.alloc(1024);
      fd = await fs.open(fullPath, 'r');
      const { bytesRead } = await fd.read(buffer, 0, 1024, 0);

      for (let i = 0; i < bytesRead; i++) {
        if (buffer[i] === 0) {
          throw new Error('Binary files are not supported for diffing');
        }
      }
    } catch (err) {
      if ((err as any).code === 'ENOENT') return;
      throw err;
    } finally {
      if (fd) await fd.close();
    }
  }
}
