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
} from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark.jsx";

export function Sidebar({
  status,
  chatId,
  busy,
  visible,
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
  const chats = (status?.chats || []).filter(
    (chat) =>
      (filter === "all" ||
        (filter === "loose" ? !chat.folder : chat.folder === filter)) &&
      chat.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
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
      <div className="sidebar-details">
        <label className="history-search">
          <MagnifyingGlass size={16} />
          <input
            aria-label="Rechercher une discussion"
            placeholder="Rechercher"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <nav className="folder-nav" aria-label="Bibliothèque des discussions">
          <button
            className={filter === "all" ? "active" : ""}
            aria-current={filter === "all" ? "page" : undefined}
            onClick={() => setFilter("all")}
          >
            <ChatsCircle size={16} />
            Toutes les discussions
            <small className="folder-count">{status?.chats?.length || 0}</small>
          </button>
          <button
            className={filter === "loose" ? "active" : ""}
            aria-current={filter === "loose" ? "page" : undefined}
            onClick={() => setFilter("loose")}
          >
            <Folder size={16} />
            Sans dossier
            <small className="folder-count">
              {status?.chats?.filter((c) => !c.folder).length || 0}
            </small>
          </button>
          {(status?.folders || []).map((folder) => (
            <div className="folder-row" key={folder.id}>
              <button
                className={filter === folder.id ? "active" : ""}
                aria-current={filter === folder.id ? "page" : undefined}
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
          <button className="new-folder" onClick={() => onFolder(null)}>
            <FolderPlus size={16} />
            Nouveau dossier
          </button>
        </nav>
        <div className="history-heading">
          <h2>
            {filter === "all"
              ? "Discussions récentes"
              : filter === "loose"
                ? "Sans dossier"
                : status?.folders?.find((f) => f.id === filter)?.name}
          </h2>
          <button
            className="icon-button organize-button"
            aria-label="Organiser les discussions avec NOMA"
            title="Proposer un classement"
            disabled={busy || !status?.profile || !status?.chats.length}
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
                ? "Aucune discussion trouvée."
                : "Vos premières idées trouveront leur place ici."}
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
          <u>{status?.profile ? "Voir le calibrage" : "Préparer NOMA"}</u>
        </span>
      </button>
      <button
        className="settings-link"
        onClick={() => setPanel("settings")}
        title="Réglages"
      >
        <GearSix size={24} />
        <span>Réglages</span>
        <small>V1</small>
      </button>
    </aside>
  );
}
