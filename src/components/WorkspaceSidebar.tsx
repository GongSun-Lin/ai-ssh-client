import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileCode2,
  FileCog,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Home,
  Plus,
  Server,
  Settings,
  Upload,
} from "lucide-react";
import type { FileNode, ServerConfig } from "../types";
import { buildFileTree } from "../data";
import { uid } from "../lib/utils";

interface WorkspaceSidebarProps {
  server?: ServerConfig;
  onAddConnection: () => void;
  onOpenSettings: () => void;
}

interface TransferItem {
  id: string;
  name: string;
  direction: "upload" | "download";
  size: string;
  progress: number;
}

function initialTransfers(): TransferItem[] {
  return [
    {
      id: uid("xfer"),
      name: "app-2026-11-22.tar.gz",
      direction: "download",
      size: "128 MB",
      progress: 64,
    },
    {
      id: uid("xfer"),
      name: "config.yml",
      direction: "upload",
      size: "1.2 KB",
      progress: 100,
    },
  ];
}

function iconForFile(name: string) {
  if (/\.(tsx|ts|js|jsx)$/.test(name)) return FileCode2;
  if (/\.json$/.test(name)) return FileJson;
  if (/\.(conf|ya?ml|env.*)$/.test(name)) return FileCog;
  if (/\.(md|txt)$/.test(name)) return FileText;
  return File;
}

function countNodes(nodes: FileNode[]): number {
  return nodes.reduce(
    (count, node) => count + 1 + (node.children ? countNodes(node.children) : 0),
    0,
  );
}

export function WorkspaceSidebar({
  server,
  onAddConnection,
  onOpenSettings,
}: WorkspaceSidebarProps) {
  const [nodes, setNodes] = useState<FileNode[]>(() => buildFileTree(server));
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(["node-app", "node-src"]),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folderFormOpen, setFolderFormOpen] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [sftpOpen, setSftpOpen] = useState(false);
  const [transfers, setTransfers] = useState<TransferItem[]>(initialTransfers);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const serverId = server?.id;

  useEffect(() => {
    setNodes(buildFileTree(server));
    setExpanded(new Set(["node-app", "node-src"]));
    setSelectedId(null);
    setFolderFormOpen(false);
    setFolderName("");
    setSftpOpen(false);
    setTransfers(initialTransfers());
  }, [server, serverId]);

  useEffect(() => {
    if (!folderFormOpen) return;
    const frame = requestAnimationFrame(() => folderInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [folderFormOpen]);

  const hasPending = transfers.some((transfer) => transfer.progress < 100);

  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(() => {
      setTransfers((current) =>
        current.map((transfer) =>
          transfer.progress < 100
            ? { ...transfer, progress: Math.min(100, transfer.progress + 7) }
            : transfer,
        ),
      );
    }, 750);
    return () => window.clearInterval(timer);
  }, [hasPending]);

  const selectedFile = (() => {
    if (!selectedId) return undefined;
    const walk = (items: FileNode[]): FileNode | undefined => {
      for (const item of items) {
        if (item.id === selectedId) return item;
        if (item.children) {
          const found = walk(item.children);
          if (found) return found;
        }
      }
      return undefined;
    };
    return walk(nodes);
  })();

  const toggleFolder = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addFolder = () => {
    const name = folderName.trim();
    if (!name) return;
    const node: FileNode = {
      id: uid("folder"),
      name,
      type: "folder",
      children: [],
    };
    setNodes((current) => [...current, node]);
    setExpanded((current) => new Set([...current, node.id]));
    setFolderFormOpen(false);
    setFolderName("");
  };

  const addTransfer = (direction: "upload" | "download") => {
    const sourceName =
      direction === "download"
        ? selectedFile?.name ?? "access.log"
        : `bundle-${new Date().toISOString().slice(5, 10)}.tar.gz`;
    const transfer: TransferItem = {
      id: uid("xfer"),
      name: sourceName,
      direction,
      size: direction === "download" ? selectedFile?.size ?? "18.4 MB" : "42.6 MB",
      progress: 4,
    };
    setTransfers((current) => [transfer, ...current]);
    setSftpOpen(true);
  };

  const renderNodes = (items: FileNode[], depth = 0) =>
    items.map((node) => {
      const padding = { paddingLeft: `${8 + depth * 14}px` } satisfies CSSProperties;
      if (node.type === "folder") {
        const isOpen = expanded.has(node.id);
        const FolderIcon = isOpen ? FolderOpen : Folder;
        return (
          <div key={node.id}>
            <button
              type="button"
              className="file-row"
              style={padding}
              aria-expanded={isOpen}
              onClick={() => toggleFolder(node.id)}
            >
              {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <FolderIcon size={14} className="file-type-icon file-type-icon--folder" />
              <span className="file-name">{node.name}</span>
              <span className="file-trailing">{node.children?.length ?? 0}</span>
            </button>
            {isOpen && node.children && node.children.length > 0 && (
              <div>{renderNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const Icon = iconForFile(node.name);
      return (
        <button
          type="button"
          key={node.id}
          className={`file-row file-row--file${selectedId === node.id ? " is-selected" : ""}`}
          style={padding}
          aria-pressed={selectedId === node.id}
          onClick={() => setSelectedId(node.id)}
        >
          <span className="file-chevron-spacer" />
          <Icon size={14} className="file-type-icon" />
          <span className="file-name">{node.name}</span>
          {node.size && <span className="file-trailing">{node.size}</span>}
        </button>
      );
    });

  return (
    <aside className="workspace-sidebar" aria-label="工作区">
      <div className="ws-heading">
        <div>
          <h2>资源管理器</h2>
          <p>{server ? server.name : "未连接工作区"}</p>
        </div>
        <span className="ws-heading-badge">
          {server ? `${countNodes(nodes)} 项` : "离线"}
        </span>
      </div>

      <div className="ws-actions" role="group" aria-label="工作区操作">
        <button
          type="button"
          className={`workspace-action${folderFormOpen ? " is-active" : ""}`}
          title="新建目录"
          disabled={!server}
          onClick={() => {
            setFolderFormOpen((current) => !current);
            setFolderName("");
          }}
        >
          <FolderPlus size={16} />
          <span>新建目录</span>
        </button>
        <button
          type="button"
          className={`workspace-action${sftpOpen && server ? " is-active" : ""}`}
          title="SFTP 文件传输"
          disabled={!server}
          aria-pressed={Boolean(sftpOpen && server)}
          onClick={() => setSftpOpen((current) => !current)}
        >
          <ArrowUpDown size={16} />
          <span>SFTP 传输</span>
        </button>
        <button
          type="button"
          className="workspace-action"
          title="设置"
          onClick={onOpenSettings}
        >
          <Settings size={16} />
          <span>设置</span>
        </button>
      </div>

      {server ? (
        <div
          className="ws-context"
          style={{ "--server-accent": server.color } as CSSProperties}
        >
          <span className="ws-context-icon">
            <Server size={14} />
          </span>
          <div className="ws-context-meta">
            <strong>{server.name}</strong>
            <span>
              {server.username}@{server.host}
            </span>
          </div>
          <span className="ws-context-badge">SSH</span>
        </div>
      ) : (
        <div className="ws-context ws-context--empty">
          <span className="ws-context-icon">
            <Server size={14} />
          </span>
          <div className="ws-context-meta">
            <strong>未连接服务器</strong>
            <span>连接后浏览远程目录</span>
          </div>
        </div>
      )}

      {server && (
        <div className="ws-breadcrumb">
          <Home size={12} />
          <ChevronRight size={11} />
          <span>app</span>
          {selectedFile && (
            <>
              <ChevronRight size={11} />
              <span className="ws-breadcrumb-current">{selectedFile.name}</span>
            </>
          )}
        </div>
      )}

      {folderFormOpen && (
        <div className="new-folder-form">
          <FolderPlus size={13} />
          <input
            ref={folderInputRef}
            value={folderName}
            placeholder="输入文件夹名称"
            aria-label="新建文件夹名称"
            onChange={(event) => setFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") addFolder();
              if (event.key === "Escape") {
                setFolderFormOpen(false);
                setFolderName("");
              }
            }}
          />
          <button type="button" className="button button--compact button--primary" onClick={addFolder}>
            创建
          </button>
        </div>
      )}

      {sftpOpen && server && (
        <section className="sftp-section" aria-label="SFTP 传输">
          <div className="sftp-header">
            <span>
              <ArrowUpDown size={13} />
              SFTP 传输
            </span>
            <div className="sftp-header-actions">
              <button
                type="button"
                className="button button--compact button--secondary"
                onClick={() => addTransfer("upload")}
              >
                <Upload size={12} />
                上传
              </button>
              <button
                type="button"
                className="button button--compact button--secondary"
                onClick={() => addTransfer("download")}
              >
                <Download size={12} />
                下载
              </button>
            </div>
          </div>
          <div className="transfer-list">
            {transfers.length === 0 && (
              <div className="transfer-empty">暂无传输任务</div>
            )}
            {transfers.map((transfer) => (
              <div className="transfer-item" key={transfer.id}>
                <span
                  className={`transfer-icon transfer-icon--${transfer.direction}`}
                  aria-hidden="true"
                >
                  {transfer.direction === "upload" ? (
                    <Upload size={13} />
                  ) : (
                    <Download size={13} />
                  )}
                </span>
                <div className="transfer-meta">
                  <div className="transfer-name-row">
                    <span className="transfer-name">{transfer.name}</span>
                    <span className="transfer-size">{transfer.size}</span>
                  </div>
                  <div className="transfer-progress">
                    <span
                      className="transfer-progress-bar"
                      style={{ width: `${transfer.progress}%` }}
                    />
                  </div>
                  <div className="transfer-status-row">
                    <span>{transfer.direction === "upload" ? "上传" : "下载"}</span>
                    <span>{transfer.progress >= 100 ? "已完成" : `${transfer.progress}%`}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="file-tree" aria-label="远程文件">
        {server ? (
          renderNodes(nodes)
        ) : (
          <div className="workspace-empty">
            <span className="workspace-empty-icon">
              <Folder size={20} />
            </span>
            <strong>暂无远程文件</strong>
            <p>连接服务器后即可浏览目录、使用 SFTP 传输文件。</p>
            <button
              type="button"
              className="button button--primary button--compact"
              onClick={onAddConnection}
            >
              <Plus size={13} />
              添加 SSH 连接
            </button>
          </div>
        )}
      </div>

      <div className="ws-footer">
        <span className="ws-footer-item">
          <span className="status-dot is-connected" aria-hidden="true" />
          {server ? "SFTP 就绪" : "等待连接"}
        </span>
        <span className="ws-footer-item ws-footer-item--path">
          {selectedFile?.name ?? (server ? "~/app" : "—")}
        </span>
      </div>
    </aside>
  );
}

