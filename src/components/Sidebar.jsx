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
import { BrandMark } from "./BrandMark.jsx";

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
  const query = search.trim().toLocaleLowerCase("fr");
  const chats = allChats.filter(
    (chat) =>
      (activeFilter === "all" ||
        (activeFilter === "loose"
          ? !chat.folder
          : chat.folder === activeFilter)) &&
      chat.title.toLocaleLowerCase("fr").includes(query),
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
          aria-label={`Options pour ${chat.title}`}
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
        <a
          href="/"
          className="brand"
          aria-label="NOMA, accueil"
          onClick={(e) => {
            e.preventDefault();
            newChat();
          }}
        >
          <BrandMark />
          <span>NOMA</span>
        </a>
        <button
          className="collapse-button icon-button"
          aria-label={
            collapsed
              ? "Déplier la barre latérale"
              : "Réduire la barre latérale"
          }
          title={collapsed ? "Déplier" : "Réduire"}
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
        aria-label="Nouvelle discussion"
        title="Nouvelle discussion"
      >
        <Plus size={21} />
        <span>Nouvelle discussion</span>
      </button>
      <nav className="workspace-links" aria-label="Espaces NOMA">
        <button
          className="text-button"
          aria-label="Rédaction de documents"
          aria-current={panel === "documents" ? "page" : undefined}
          title="Rédaction de documents"
          onClick={() => setPanel("documents")}
        >
          <FileDoc size={19} />
          <span>Rédaction</span>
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
        <button
          className="text-button"
          aria-label="Studio de développement"
          title="Studio de développement"
          onClick={() => setPanel("studio")}
        >
          <Code size={19} />
          <span>Studio</span>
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
            aria-label="Rechercher une discussion"
            placeholder="Rechercher"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="library-heading">
          <h2>Bibliothèque</h2>
          <button
            className="icon-button"
            onClick={() => onFolder(null)}
            aria-label="Nouveau dossier"
            title="Nouveau dossier"
          >
            <FolderPlus size={17} />
          </button>
        </div>
        <nav className="folder-nav" aria-label="Bibliothèque des discussions">
          <button
            className={activeFilter === "all" ? "active" : ""}
            aria-current={activeFilter === "all" ? "page" : undefined}
            onClick={() => setFilter("all")}
          >
            <ChatsCircle size={16} />
            <span>Toutes les discussions</span>
            <small className="folder-count">{allChats.length}</small>
          </button>
          <button
            className={activeFilter === "loose" ? "active" : ""}
            aria-current={activeFilter === "loose" ? "page" : undefined}
            onClick={() => setFilter("loose")}
          >
            <Folder size={16} />
            <span>Sans dossier</span>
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
                aria-label={`Modifier le dossier ${folder.name}`}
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
              ? "Discussions récentes"
              : activeFilter === "loose"
                ? "Sans dossier"
                : folders.find((f) => f.id === activeFilter)?.name}
          </h2>
          <button
            className="icon-button organize-button"
            aria-label="Organiser les discussions avec NOMA"
            title="Proposer un classement"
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
              {search ? "Aucune discussion trouvée." : "Aucune discussion ici."}
            </p>
          )}
        </div>
      </div>
      <button
        className="machine-shortcut"
        onClick={() => setPanel("machine")}
        title="Calibrage de cet ordinateur"
      >
        <Monitor size={29} />
        <span>
          <strong>Cet ordinateur</strong>
          <small>
            {status?.job?.active
              ? "Préparation en cours…"
              : status?.profile
                ? "Profil calibré"
                : "À préparer"}
          </small>
        </span>
      </button>
      <button
        className="settings-link"
        onClick={() => setPanel("settings")}
        title="Réglages"
      >
        <GearSix size={24} />
        <span>Réglages</span>
      </button>
    </aside>
  );
}
