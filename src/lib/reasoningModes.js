import { tr } from "./i18n.js";
import {
  Brain,
  Lightning,
  Scales,
  Sparkle,
  Stack,
} from "@phosphor-icons/react";

export const MODES = [
  {
    id: "auto",
    get name() {
      return tr("Automatique", "Automatic");
    },
    get detail() {
      return tr(
        "NOMA adapte l’effort à votre demande",
        "NOMA adjusts the level to your request",
      );
    },
    icon: Sparkle,
  },
  {
    id: "instant",
    get name() {
      return tr("Instantané", "Instant");
    },
    get detail() {
      return tr(
        "Réponses rapides aux questions simples",
        "Fast replies to simple questions",
      );
    },
    icon: Lightning,
  },
  {
    id: "comfort",
    get name() {
      return tr("Confort", "Comfort");
    },
    get detail() {
      return tr(
        "Rédaction, résumés et échanges courants",
        "Writing, summaries and everyday chat",
      );
    },
    icon: Scales,
  },
  {
    id: "reflect",
    get name() {
      return tr("Réfléchi", "Reasoned");
    },
    get detail() {
      return tr(
        "Calculs et raisonnements par étapes",
        "Calculations and step-by-step reasoning",
      );
    },
    icon: Brain,
  },
  {
    id: "deep",
    get name() {
      return tr("Approfondi", "Deep");
    },
    get detail() {
      return tr(
        "Analyse détaillée de problèmes complexes",
        "In-depth analysis of complex problems",
      );
    },
    icon: Stack,
  },
];
