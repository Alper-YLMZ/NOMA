import { tr, locale } from "../lib/i18n.js";
import { useState } from "react";
import {
  Plus,
  GearSix,
  Monitor,
  SidebarSimple,
  DotsThree,
  MagnifyingGlass,
  Folder,
  FolderPlus,
  PushPin,
  Sparkle,
  ChatsCircle,
  FileDoc,
  ImageSquare,
  Code,
} from "@phosphor-icons/react";
import { SpaceSwitcher } from "./SpaceSwitcher.jsx";

export function Sidebar({
  status,
  chatId,
  busy,
  visible,
  panel,
  newChat,
  openChat,
  setPanel,
  onEdit,
  onFolder,
  onOrganize,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const allChats = status?.chats || [];
  const folders = status?.folders || [];
  const activeFilter =
    filter === "all" ||
    filter === "loose" ||
    folders.some((folder) => folder.id === filter)
      ? filter
      : "all";
  const query = search.trim().toLocaleLowerCase(locale());
  const chats = allChats.filter(
    (chat) =>
      (activeFilter === "all" ||
        (activeFilter === "loose"
          ? !chat.folder
          : chat.folder === activeFilter)) &&
      chat.title.toLocaleLowerCase(locale()).includes(query),
  );
  function row(chat) {
    return (
      <div
        className={chatId === chat.id ? "chat-row selected" : "chat-row"}
        key={chat.id}
      >
        <button
          className="history-item"
          onClick={() => openChat(chat.id)}
          disabled={busy}
          title={chat.title}
          aria-current={chatId === chat.id ? "page" : undefined}
        >
          {!!chat.pinned && <PushPin size={12} weight="fill" />}
          <span>{chat.title}</span>
        </button>
        <button
          className="chat-menu icon-button"
          aria-label={`${tr("Options pour", "Options for")} ${chat.title}`}
          disabled={busy}
          onClick={() => onEdit(chat)}
        >
          <DotsThree size={21} />
        </button>
      </div>
    );
  }
  return (
    <aside
      className={`sidebar ${visible ? "visible" : ""} ${collapsed ? "collapsed" : ""}`}
    >
      <div className="brand-row">
        <SpaceSwitcher
          onSelect={(space) => setPanel(space === "studio" ? "studio" : null)}
        />
        <button
          className="collapse-button icon-button"
          aria-label={
            collapsed
              ? tr("Déplier la barre latérale", "Expand sidebar")
              : tr("Réduire la barre latérale", "Collapse sidebar")
          }
          title={
            collapsed ? tr("Déplier", "Expand") : tr("Réduire", "Collapse")
          }
          aria-expanded={!collapsed}
          aria-controls="sidebar-library"
          onClick={() => setCollapsed(!collapsed)}
        >
          <SidebarSimple size={21} />
        </button>
      </div>
      <button
        className="new-chat"
        onClick={newChat}
        disabled={busy}
        aria-label={tr("Nouvelle discussion", "New chat")}
        title={tr("Nouvelle discussion", "New chat")}
      >
        <Plus size={21} />
        <span>{tr("Nouvelle discussion", "New chat")}</span>
      </button>
      <nav
        className="workspace-links"
        aria-label={tr("Espaces NOMA", "NOMA workspaces")}
      >
        <button
          className="text-button"
          aria-label={tr("Rédaction de documents", "Document editor")}
          aria-current={panel === "documents" ? "page" : undefined}
          title={tr("Rédaction de documents", "Document editor")}
          onClick={() => setPanel("documents")}
        >
          <FileDoc size={19} />
          <span>{tr("Rédaction", "Writing")}</span>
        </button>
        <button
          className="text-button"
          aria-label="Images"
          aria-current={panel === "images" ? "page" : undefined}
          title="Images"
          onClick={() => setPanel("images")}
        >
          <ImageSquare size={19} />
          <span>Images</span>
        </button>
      </nav>
      <div
        id="sidebar-library"
        className="sidebar-details"
        inert={collapsed || undefined}
      >
        <label className="history-search">
          <MagnifyingGlass size={16} />
          <input
            aria-label={tr("Rechercher une discussion", "Search chats")}
            placeholder={tr("Rechercher", "Search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="library-heading">
          <h2>{tr("Bibliothèque", "Library")}</h2>
          <button
            className="icon-button"
            onClick={() => onFolder(null)}
            aria-label={tr("Nouveau dossier", "New folder")}
            title={tr("Nouveau dossier", "New folder")}
          >
            <FolderPlus size={17} />
          </button>
        </div>
        <nav
          className="folder-nav"
          aria-label={tr("Bibliothèque des discussions", "Chat library")}
        >
          <button
            className={activeFilter === "all" ? "active" : ""}
            aria-current={activeFilter === "all" ? "page" : undefined}
            onClick={() => setFilter("all")}
          >
            <ChatsCircle size={16} />
            <span>{tr("Toutes les discussions", "All chats")}</span>
            <small className="folder-count">{allChats.length}</small>
          </button>
          <button
            className={activeFilter === "loose" ? "active" : ""}
            aria-current={activeFilter === "loose" ? "page" : undefined}
            onClick={() => setFilter("loose")}
          >
            <Folder size={16} />
            <span>{tr("Sans dossier", "No folder")}</span>
            <small className="folder-count">
              {allChats.filter((c) => !c.folder).length}
            </small>
          </button>
          {folders.map((folder) => (
            <div className="folder-row" key={folder.id}>
              <button
                className={activeFilter === folder.id ? "active" : ""}
                aria-current={activeFilter === folder.id ? "page" : undefined}
                onClick={() => setFilter(folder.id)}
              >
                <Folder size={16} />
                <span>{folder.name}</span>
              </button>
              <button
                className="icon-button"
                aria-label={`${tr("Modifier le dossier", "Edit folder")} ${folder.name}`}
                onClick={() => onFolder(folder)}
              >
                <DotsThree size={18} />
              </button>
            </div>
          ))}
        </nav>
        <div className="history-heading">
          <h2>
            {activeFilter === "all"
              ? tr("Discussions récentes", "Recent chats")
              : activeFilter === "loose"
                ? tr("Sans dossier", "No folder")
                : folders.find((f) => f.id === activeFilter)?.name}
          </h2>
          <button
            className="icon-button organize-button"
            aria-label={tr(
              "Organiser les discussions avec NOMA",
              "Organize chats with NOMA",
            )}
            title={tr("Proposer un classement", "Suggest folders")}
            disabled={busy || !status?.profile || !allChats.length}
            onClick={onOrganize}
          >
            <Sparkle size={17} />
          </button>
        </div>
        <div className="history">
          {chats.length ? (
            <>
              {chats.filter((c) => c.pinned).map(row)}
              {chats.some((c) => c.pinned) && chats.some((c) => !c.pinned) && (
                <div className="history-divider" />
              )}
              {chats.filter((c) => !c.pinned).map(row)}
            </>
          ) : (
            <p className="empty-history">
              {search
                ? tr("Aucune discussion trouvée.", "No matching chats.")
                : tr("Aucune discussion ici.", "No chats here yet.")}
            </p>
          )}
        </div>
      </div>
      <button
        className="machine-shortcut"
        onClick={() => setPanel("machine")}
        title={tr("Calibrage de cet ordinateur", "Calibrate this computer")}
      >
        <Monitor size={29} />
        <span>
          <strong>{tr("Cet ordinateur", "This computer")}</strong>
          <small>
            {status?.job?.active
              ? tr("Préparation en cours…", "Preparing…")
              : status?.profile
                ? tr("Profil calibré", "Calibrated")
                : tr("À préparer", "Setup needed")}
          </small>
        </span>
      </button>
      <button
        className="settings-link"
        onClick={() => setPanel("settings")}
        title={tr("Réglages", "Settings")}
      >
        <GearSix size={24} />
        <span>{tr("Réglages", "Settings")}</span>
      </button>
    </aside>
  );
}
