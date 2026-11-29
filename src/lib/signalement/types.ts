/** Formes publiques de la file de signalements P5.3, partagées serveur/client. */

export type SignalementItem = {
  readonly id: string;
  readonly contentType: 'annonce' | 'event';
  readonly cibleTitre: string;
  readonly motif: string;
  readonly createdAt: string;
};

export type SignalementData = {
  readonly signalements: readonly SignalementItem[];
};
