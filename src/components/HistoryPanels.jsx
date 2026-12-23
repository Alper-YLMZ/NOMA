import { useState } from "react";
import { api } from "../lib/api";

export function ChatEditor({ chat, folders, act, onClose, onDelete }) {
  const [title, setTitle] = useState(chat.title);
  const [folder, setFolder] = useState(chat.folder || "");
  const [pinned, setPinned] = useState(!!chat.pinned);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        act(async () => {
          await api("edit-chat", {
            id: chat.id,
            title,
            folder: folder || null,
            pinned,
          });
          onClose();
        });
      }}
    >
      <label className="field-label" htmlFor="chat-title">
        Nom de la discussion
      </label>
      <input
        id="chat-title"
        className="api-input"
        maxLength={100}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        autoFocus
      />
      <label className="field-label" htmlFor="chat-folder">
        Dossier
      </label>
      <select
        className="api-input"
        id="chat-folder"
        value={folder}
        onChange={(e) => setFolder(e.target.value)}
      >
        <option value="">Sans dossier</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      <label className="check-label">
        <input
          type="checkbox"
          checked={pinned}
          onChange={(e) => setPinned(e.target.checked)}
        />
        Épingler cette discussion
      </label>
      <div className="dialog-actions">
        <button
          type="button"
          className="secondary"
          onClick={() =>
            act(async () => {
              await api("generate-title", { id: chat.id, force: true });
              onClose();
            })
          }
        >
          Suggérer un titre
        </button>
        <button type="button" className="text-button danger" onClick={onDelete}>
          Supprimer
        </button>
        <button type="button" className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button className="primary" type="submit">
          Enregistrer
        </button>
      </div>
    </form>
  );
}

export function FolderEditor({ folder, act, onClose }) {
  const [name, setName] = useState(folder?.name || "");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        act(async () => {
          await api("folders", { id: folder?.id, name });
          onClose();
        });
      }}
    >
      <label className="field-label" htmlFor="folder-name">
        Nom du dossier
      </label>
      <input
        id="folder-name"
        className="api-input"
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        autoFocus
      />
      <p className="safety-note">
        Supprimer un dossier laisse ses discussions dans « Sans dossier ».
      </p>
      <div className="dialog-actions">
        {folder && (
          <button
            type="button"
            className="text-button danger"
            onClick={() =>
              act(async () => {
                await api("folders", { id: folder.id, delete: true });
                onClose();
              })
            }
          >
            Retirer le dossier
          </button>
        )}
        <button type="button" className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button className="primary" type="submit">
          Enregistrer
        </button>
      </div>
    </form>
  );
}

export function OrganizationPanel({ plan, status, act, onClose }) {
  const [groups, setGroups] = useState(plan.groups);
  function rename(index, name) {
    setGroups((current) =>
      current.map((group, i) => (i === index ? { ...group, name } : group)),
    );
  }
  function exclude(index, id) {
    setGroups((current) =>
      current.map((group, i) =>
        i === index
          ? { ...group, chats: group.chats.filter((chatId) => chatId !== id) }
          : group,
      ),
    );
  }
  return (
    <>
      <p className="dialog-intro">
        NOMA a analysé localement {plan.count} discussion
        {plan.count > 1 ? "s" : ""}. Vous pouvez modifier sa proposition avant
        tout déplacement.
        {plan.unassigned > 0 && " Hors classement · " + plan.unassigned + "."}
        {plan.limited
          ? " Seules les 40 discussions les plus récentes hors dossiers manuels ont été examinées."
          : ""}
      </p>
      <div className="organization-groups">
        {groups.map((group, index) => (
          <section key={index}>
            <label className="field-label">
              Nom du dossier
              <input
                className="api-input"
                maxLength={60}
                value={group.name}
                onChange={(e) => rename(index, e.target.value)}
              />
            </label>
            <ul>
              {group.chats.map((id) => (
                <li key={id}>
                  {status.chats.find((c) => c.id === id)?.title || "Discussion"}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => exclude(index, id)}
                    aria-label="Retirer cette discussion de la proposition"
                  >
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Conserver mon rangement
        </button>
        <button
          className="primary"
          disabled={
            !groups.some((group) => group.name.trim() && group.chats.length)
          }
          onClick={() =>
            act(async () => {
              await api("apply-organization", {
                groups: groups.filter(
                  (group) => group.name.trim() && group.chats.length,
                ),
              });
              onClose();
            })
          }
        >
          Appliquer ce classement
        </button>
      </div>
      <p className="safety-note">
        Vous pourrez annuler cette organisation depuis Réglages.
      </p>
    </>
  );
}
