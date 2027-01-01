import { tr } from "../lib/i18n.js";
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
        {tr("Nom de la discussion", "Chat title")}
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
        {tr("Dossier", "Folder")}
      </label>
      <select
        className="api-input"
        id="chat-folder"
        value={folder}
        onChange={(e) => setFolder(e.target.value)}
      >
        <option value="">{tr("Sans dossier", "No folder")}</option>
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
        {tr("Épingler cette discussion", "Pin this chat")}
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
          {tr("Suggérer un titre", "Suggest a title")}
        </button>
        <button type="button" className="text-button danger" onClick={onDelete}>
          {tr("Supprimer", "Delete")}
        </button>
        <button type="button" className="secondary" onClick={onClose}>
          {tr("Annuler", "Cancel")}
        </button>
        <button className="primary" type="submit">
          {tr("Enregistrer", "Save")}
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
        {tr("Nom du dossier", "Folder name")}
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
        {tr(
          "Supprimer un dossier laisse ses discussions dans « Sans dossier ».",
          "Chats in a deleted folder move to “No folder”.",
        )}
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
            {tr("Retirer le dossier", "Remove folder")}
          </button>
        )}
        <button type="button" className="secondary" onClick={onClose}>
          {tr("Annuler", "Cancel")}
        </button>
        <button className="primary" type="submit">
          {tr("Enregistrer", "Save")}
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
        {tr("NOMA a analysé localement ", "NOMA reviewed ")}
        {plan.count}
        {tr(" discussion", " chat")}
        {plan.count > 1 ? "s" : ""}
        {tr(
          ". Vous pouvez modifier sa proposition avant tout déplacement.",
          ". You can edit the suggestions before moving any chats.",
        )}
        {plan.unassigned > 0 &&
          tr(" Hors classement · ", " Not grouped · ") + plan.unassigned + "."}
        {plan.limited
          ? tr(
              " Seules les 40 discussions les plus récentes hors dossiers manuels ont été examinées.",
              " Only the 40 most recent chats outside manually created folders were reviewed.",
            )
          : ""}
      </p>
      <div className="organization-groups">
        {groups.map((group, index) => (
          <section key={index}>
            <label className="field-label">
              {tr("Nom du dossier", "Folder name")}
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
                  {status.chats.find((c) => c.id === id)?.title ||
                    tr("Discussion", "Chat")}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => exclude(index, id)}
                    aria-label={tr(
                      "Retirer cette discussion de la proposition",
                      "Remove this chat from the suggestion",
                    )}
                  >
                    {tr("Retirer", "Remove")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          {tr("Conserver mon rangement", "Keep current folders")}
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
          {tr("Appliquer ce classement", "Apply suggestions")}
        </button>
      </div>
      <p className="safety-note">
        {tr(
          "Vous pourrez annuler cette organisation depuis Réglages.",
          "You can undo this in Settings.",
        )}
      </p>
    </>
  );
}
