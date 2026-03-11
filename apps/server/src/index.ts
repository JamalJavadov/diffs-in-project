import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import { GitService } from './services/gitService.js';

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = 5005;
const gitService = new GitService();

app.use(cors());
app.use(express.json());

app.post('/api/select-folder', async (req, res) => {
  try {
    let command = '';
    if (process.platform === 'darwin') {
      command = 'osascript -e "POSIX path of (choose folder)"';
    } else if (process.platform === 'win32') {
      command = 'powershell -command "[System.Reflection.Assembly]::LoadWithPartialName(\'System.windows.forms\') | Out-Null; $objForm = New-Object System.Windows.Forms.FolderBrowserDialog; if($objForm.ShowDialog() -eq \'OK\') { $objForm.SelectedPath }"';
    } else {
      return res.status(400).json({ error: 'Unsupported platform for native folder picker' });
    }

    const { stdout } = await execAsync(command);
    const selectedPath = stdout.trim();
    if (!selectedPath) {
      return res.json({ path: null });
    }
    res.json({ path: selectedPath });
  } catch (err) {
    // Check if user cancelled
    if ((err as any).code === 1) {
      return res.json({ path: null });
    }
    res.status(500).json({ error: (err as Error).message });
  }
});

const InspectSchema = z.object({
  path: z.string()
});

const DiffSchema = z.object({
  path: z.string(),
  filePath: z.string(),
  status: z.enum(['staged', 'unstaged', 'untracked', 'deleted'])
});

app.post('/api/inspect', async (req, res) => {
  const { path: repoPath } = InspectSchema.parse(req.body);
  console.log(`POST /api/inspect: "${repoPath}"`);
  try {
    const isRepo = await gitService.isRepo(repoPath);

    if (!isRepo) {
      console.warn(`Path is not a git repo: "${repoPath}"`);
      return res.status(400).json({ error: `Not a git repository at: ${repoPath}. Please ensure you provide the full absolute path and that it contains a .git folder.` });
    }

    const changes = await gitService.getChanges(repoPath);
    console.log(`Found ${changes.length} changes for: "${repoPath}"`);
    res.json({ isRepo, changes });
  } catch (err) {
    console.error(`Error inspecting repo at "${repoPath}":`, err);
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/diff', async (req, res) => {
  try {
    const { path: repoPath, filePath, status } = DiffSchema.parse(req.body);
    const diff = await gitService.getDiff(repoPath, filePath, status as any);
    res.json(diff);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

const clientDist = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDist));

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) {
      res.status(404).send('Not Found');
    }
  });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
