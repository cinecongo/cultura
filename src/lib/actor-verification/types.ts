/** Formes publiques de la vérification P5.2, partagées entre serveur et client. */

export type ActorForVerification = {
  readonly id: string;
  readonly nom: string;
  readonly type: string;
  readonly ville: string;
  readonly verified: boolean;
  readonly verifiedAt: string | null;
  readonly createdAt: string;
};

export type ActorVerificationData = {
  readonly acteurs: readonly ActorForVerification[];
};

export type OwnVerification = {
  readonly nom: string;
  readonly verified: boolean;
  readonly verifiedAt: string | null;
};
