import React, { useState, useMemo, useEffect } from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { api, FileChange, ChangeStatus, FileDiff } from './api';
import './App.css';

type Mode = 'all' | ChangeStatus;

const getLanguage = (fileName: string) => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  const map: Record<string, string> = {
    'js': 'javascript', 'jsx': 'javascript', 'mjs': 'javascript',
    'ts': 'typescript', 'tsx': 'typescript',
    'html': 'html', 'css': 'css', 'scss': 'scss', 'less': 'less',
    'json': 'json', 'yml': 'yaml', 'yaml': 'yaml',
    'md': 'markdown', 'py': 'python', 'rb': 'ruby',
    'go': 'go', 'rs': 'rust', 'php': 'php',
    'java': 'java', 'c': 'c', 'cpp': 'cpp', 'cs': 'csharp',
    'sh': 'shell', 'bash': 'shell', 'zsh': 'shell',
    'sql': 'sql', 'xml': 'xml', 'svg': 'xml'
  };
  return map[ext || ''] || 'plaintext';
};

export const App = () => {
  const [repoPath, setRepoPath] = useState('');
  const [changes, setChanges] = useState<FileChange[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileChange | null>(null);
  const [diffData, setDiffData] = useState<FileDiff | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [mode, setMode] = useState<Mode>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [isResizing, setIsResizing] = useState(false);

  const handleMouseMove = (e: MouseEvent) => {
    if (!isResizing) return;
    const newWidth = e.clientX;
    if (newWidth > 200 && newWidth < 600) {
      setSidebarWidth(newWidth);
    }
  };

  const handleMouseUp = () => {
    setIsResizing(false);
  };

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    } else {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const handleInspect = async (targetPath = repoPath) => {
    if (!targetPath) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.inspect(targetPath);
      setChanges(data.changes);
      setSelectedFile(null);
      setDiffData(null);
    } catch (err) {
      setError((err as Error).message);
      setChanges([]);
    } finally {
      setLoading(false);
    }
  };

  const onFolderSelect = async () => {
    try {
      const selectedPath = await api.selectFolder();
      if (selectedPath) {
        setRepoPath(selectedPath);
        handleInspect(selectedPath);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    const fetchDiff = async () => {
      if (!selectedFile || !repoPath) return;
      setDiffLoading(true);
      setDiffData(null);
      setError(null);
      try {
        const data = await api.getDiff(repoPath, selectedFile.path, selectedFile.status);
        setDiffData(data);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setDiffLoading(false);
      }
    };
    fetchDiff();
  }, [selectedFile, repoPath]);

  const filteredChanges = useMemo(() => {
    if (mode === 'all') return changes;
    return changes.filter(c => c.status === mode);
  }, [changes, mode]);

  return (
    <div className="app-container">
      <header className="top-bar">
        <button 
          className="select-btn" 
          onClick={onFolderSelect}
        >
          Select Folder
        </button>
        <input
          type="text"
          className="repo-input"
          placeholder="Paste absolute repository path..."
          value={repoPath}
          onChange={(e) => setRepoPath(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleInspect()}
        />
        <button onClick={() => handleInspect()} disabled={loading} className="inspect-btn">
          {loading ? 'Inspecting...' : 'Inspect'}
        </button>
      </header>

      {!repoPath && (
        <div className="path-tip">
          Tip: On macOS, select a folder in Finder and press <strong>Command+Option+C</strong> to copy its full absolute path.
        </div>
      )}

      <main className="main-layout">
        <aside className="sidebar" style={{ width: sidebarWidth }}>
          <div className="mode-selector">
            {(['all', 'staged', 'unstaged', 'untracked'] as Mode[]).map(m => (
              <button
                key={m}
                className={`mode-btn ${mode === m ? 'active' : ''}`}
                onClick={() => setMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <ul className="file-list">
            {filteredChanges.map(file => (
              <li
                key={file.path}
                className={`file-item ${selectedFile?.path === file.path ? 'selected' : ''}`}
                onClick={() => setSelectedFile(file)}
              >
                <span className="file-path">{file.path}</span>
                <span className={`status-badge status-${file.status}`}>{file.status[0]}</span>
              </li>
            ))}
            {filteredChanges.length === 0 && !loading && (
              <div className="empty-state">No changes found.</div>
            )}
          </ul>
        </aside>

        <div 
          className={`resize-handle ${isResizing ? 'resizing' : ''}`} 
          onMouseDown={() => setIsResizing(true)}
        />

        <section className="content-area">
          {error && <div className="error-banner">{error}</div>}
          {!selectedFile && <div className="empty-state">Select a file to view diff.</div>}
          {selectedFile && diffLoading && <div className="empty-state">Loading diff...</div>}
          {selectedFile && diffData && !diffLoading && (
            <div className="editor-container">
              <div className="editor-header">
                <span>{selectedFile.path} ({selectedFile.status})</span>
              </div>
              <div className="editor-wrapper">
                <DiffEditor
                  original={diffData.left}
                  modified={diffData.right}
                  language={getLanguage(selectedFile.path)}
                  options={{
                    readOnly: true,
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    renderSideBySide: true,
                    automaticLayout: true
                  }}
                />
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
