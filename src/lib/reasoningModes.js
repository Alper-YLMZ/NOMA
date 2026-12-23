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
    name: "Automatique",
    detail: "NOMA adapte l’effort à votre demande",
    icon: Sparkle,
  },
  {
    id: "instant",
    name: "Instantané",
    detail: "Réponses rapides aux questions simples",
    icon: Lightning,
  },
  {
    id: "comfort",
    name: "Confort",
    detail: "Rédaction, résumés et échanges courants",
    icon: Scales,
  },
  {
    id: "reflect",
    name: "Réfléchi",
    detail: "Calculs et raisonnements par étapes",
    icon: Brain,
  },
  {
    id: "deep",
    name: "Approfondi",
    detail: "Analyse détaillée de problèmes complexes",
    icon: Stack,
  },
];
