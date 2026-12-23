"use strict";

const form = document.querySelector("#booking");
const { begins, ends } = form.elements;
const duration = document.querySelector("#duration");
function refreshDuration() {
  const mins = (input) => input.valueAsNumber / 60000;
  const span = mins(ends) - mins(begins);
  const invalid = Number.isFinite(span) && span <= 0;
  ends.setCustomValidity(invalid ? "La fin doit être postérieure au début." : "");
  duration.classList.toggle("issue", invalid);
  duration.textContent = invalid ? ends.validationMessage :
    Number.isFinite(span) ? "Durée du créneau · " + span + " min" :
    "Les créneaux peuvent se suivre sans se chevaucher.";
}
form.addEventListener("input", refreshDuration);
refreshDuration();

const dialog = document.querySelector("dialog");
let pending = null;
for (const cancel of document.querySelectorAll("form.cancel")) {
  cancel.addEventListener("submit", (event) => {
    event.preventDefault();
    pending = cancel;
    dialog.returnValue = "";
    const slot = cancel.closest("article");
    dialog.querySelector("p").textContent =
      slot.querySelector("strong").textContent + " · " + slot.querySelector(".time").textContent;
    dialog.showModal();
  });
}
dialog.addEventListener("close", () => {
  if (pending && dialog.returnValue === "cancel") pending.submit();
  pending = null;
});
