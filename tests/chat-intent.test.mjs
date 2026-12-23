import test from "node:test";
import assert from "node:assert/strict";
import { organizationRequest } from "../src/lib/chatIntent.js";

test("routing changes the library only on an explicit affirmative request", () => {
  for (const prompt of [
    "Des classeurs de documentation. Garde les références de notre discussion. Réponds OK.",
    "Parle du classement des discussions",
    "Ne range pas mes conversations !",
    "Comment classer mes discussions par ordre alphabétique ?",
    "Dans cette discussion, classe ces arguments.",
    "Range mes discussions puis réponds OK",
  ]) assert.equal(organizationRequest(prompt), false, prompt);
  for (const prompt of [
    "Peux-tu ranger mes discussions récentes dans des dossiers ?",
    "Organise mes conversations par thème.",
    "Classe mon historique",
    "Est-ce que tu peux trier toutes mes discussions, stp ?",
  ]) assert.equal(organizationRequest(prompt), true, prompt);
});
