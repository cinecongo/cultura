/** Formes publiques de la file P5.1, partagées entre lecture serveur et aperçu client. */

export type PendingAnnonce = {
  readonly id: string;
  readonly titre: string;
  readonly contenu: string;
  readonly format: string;
  readonly langue: string;
  readonly acteurNom: string;
  readonly createdAt: string;
};

export type PendingEvent = {
  readonly id: string;
  readonly titre: string;
  readonly description: string;
  readonly dateEvent: string;
  readonly ville: string;
  readonly commune: string;
  readonly lieu: string;
  readonly acteurNom: string;
  readonly createdAt: string;
};

export type ModerationQueueData = {
  readonly annonces: readonly PendingAnnonce[];
  readonly events: readonly PendingEvent[];
};
