/**
 * Catalogue français. Doit satisfaire exactement `Messages` (clés de `pt.ts`) :
 * une clé oubliée casse `npm run typecheck` (ADR-002 §1).
 */

import type { PluralMessage } from './types';
import type { Messages } from './pt';

export const fr = {
  'nav.label': 'Sections',
  'nav.mobile': 'Navigation principale',
  'nav.today': "Aujourd'hui",
  'nav.week': 'Cette semaine',

  'language.label': 'Langue',
  'language.choose': 'Choisir la langue',
  'language.pt': 'Português',
  'language.fr': 'Français',
  'language.en': 'English',

  'a11y.skip': 'Aller au contenu',

  'ruler.label': 'Programme du jour',

  'home.eyebrow': "Agenda culturel de l'Angola",
  'home.title': "Aujourd'hui",
  'home.lead': "Ce qui se passe aujourd'hui, au même endroit.",
  'home.empty.title': "Aucun événement aujourd'hui à {city}.",
  'home.empty.action': 'Voir la semaine complète',

  'week.eyebrow': "Agenda culturel de l'Angola",
  'week.title': 'Cette semaine',
  'week.lead': 'Les sept prochains jours, ville par ville.',
  'week.empty.title': 'Aucun événement dans les sept prochains jours.',
  'week.action': "Revenir à aujourd'hui",
  'week.count': {
    one: '{count} événement',
    other: '{count} événements',
  } satisfies PluralMessage,

  'notfound.title': 'Page introuvable',
  'notfound.lead': "Cette page n'existe pas ou a changé d'adresse.",

  'error.title': 'Un problème est survenu',
  'error.lead': "La page n'a pas pu être chargée. Réessayez.",
  'error.reload': 'Recharger la page',

  'meta.home.title': "Aujourd'hui — Cultura",
  'meta.home.description':
    "L'agenda culturel de l'Angola : ce qui se passe aujourd'hui, ville par ville.",
  'meta.week.title': 'Cette semaine — Cultura',
  'meta.week.description': 'Les événements culturels des sept prochains jours en Angola.',

  // --- P3.1 : authentification et rôles -------------------------------------
  'auth.field.name': 'Nom',
  'auth.field.email': 'Adresse email',
  'auth.field.password': 'Mot de passe',
  'auth.field.passwordNew': 'Nouveau mot de passe',
  'auth.field.passwordConfirm': 'Confirmer le mot de passe',
  'auth.form.requiredLegend': 'Les champs marqués d’un * sont obligatoires.',
  'validation.required': '{field} est obligatoire.',
  'validation.emailInvalid': 'Saisissez une adresse email valide.',
  'validation.passwordWeak': 'Le mot de passe est trop court. Utilisez au moins 12 caractères.',
  'validation.passwordMismatch':
    'Les mots de passe ne correspondent pas. Confirmez le nouveau mot de passe.',
  'validation.termsRequired': 'Acceptez les conditions pour créer le compte.',
  'auth.captcha.label': 'Vérification de sécurité',
  'auth.captcha.error': 'La vérification de sécurité n’a pas abouti. Réessayez.',
  'auth.error.generic': 'Impossible de terminer. Réessayez.',
  'auth.error.offline': 'Hors ligne. Réessayez lorsque la connexion revient.',
  'auth.error.retry': 'Réessayer',
  'auth.error.tooManyRequests': {
    one: 'Trop de demandes. Réessayez dans {count} seconde.',
    other: 'Trop de demandes. Réessayez dans {count} secondes.',
  } satisfies PluralMessage,
  'action.back': 'Retour',

  'auth.signup.title': 'Créer un compte',
  'auth.signup.lead': "Rejoignez l'agenda culturel de l'Angola.",
  'auth.signup.benefitsTitle': 'Pourquoi publier sur Cultura ?',
  'auth.signup.benefit1':
    "Votre événement apparaît dans l'agenda national, aux côtés de tous les autres.",
  'auth.signup.benefit2':
    'Votre fiche est trouvée sur Google par des personnes qui ne la connaissent pas encore.',
  'auth.signup.benefit3':
    "Vous disposez d'une fiche structurée, gérée par l'équipe Cultura d'après des sources publiques.",
  'auth.signup.benefit4':
    'Vous êtes visible par des personnes qui ne vous suivent pas déjà sur les réseaux.',
  'auth.signup.terms':
    'En créant le compte, vous acceptez les conditions et la politique de confidentialité.',
  'auth.signup.termsLink': 'Conditions générales',
  'auth.signup.privacyLink': 'Politique de confidentialité',
  'auth.signup.roleNote':
    'Le compte créé est un compte membre. Pour gérer une fiche, revendiquez votre fiche.',
  'auth.signup.submit': 'Créer un compte',
  'auth.signup.submitting': 'Création du compte…',

  'auth.signin.title': 'Se connecter',
  'auth.signin.lead': 'Retrouvez votre agenda culturel.',
  'auth.signin.forgot': 'Mot de passe oublié ?',
  'auth.signin.submit': 'Se connecter',
  'auth.signin.submitting': 'Connexion…',
  'auth.signin.noAccount': "Vous n'avez pas encore de compte ?",
  'auth.signin.error.credentials': "L'adresse email ou le mot de passe est incorrect. Réessayez.",
  'auth.signin.error.unverified': 'Confirmez votre adresse email avant de vous connecter.',

  'auth.verify.title': 'Confirmer votre adresse email',
  'auth.verify.sent':
    'Nous avons envoyé un lien à l’adresse {email}. Ouvrez-le pour activer votre compte.',
  'auth.verify.checking': 'Confirmation de votre adresse email…',
  'auth.verify.success': 'Adresse email confirmée. Vous pouvez vous connecter.',
  'auth.link.invalid': 'Le lien a expiré ou a déjà été utilisé. Demandez-en un autre.',
  'auth.verify.resend.label': "Vous n'avez pas reçu l'email ?",
  'auth.verify.resend.submit': 'Renvoyer le lien de confirmation',
  'auth.verify.resend.sent': 'Lien renvoyé. Consultez vos emails.',
  'auth.verify.resend.wait': {
    one: 'Vous pourrez en demander un autre dans {count} seconde.',
    other: 'Vous pourrez en demander un autre dans {count} secondes.',
  } satisfies PluralMessage,

  'auth.reset.title': 'Demander un nouveau mot de passe',
  'auth.reset.lead': "Saisissez l'adresse email de votre compte.",
  'auth.reset.submit': 'Demander le lien de réinitialisation',
  'auth.reset.submitting': 'Demande du lien…',
  'auth.reset.sent':
    'Nous avons envoyé un lien à l’adresse {email}. Ouvrez-le pour choisir un nouveau mot de passe.',
  'auth.password.title': 'Choisir un nouveau mot de passe',
  'auth.password.hint': 'Au moins 12 caractères, avec une majuscule, une minuscule et un chiffre.',
  'auth.password.submit': 'Modifier le mot de passe',
  'auth.password.submitting': 'Modification du mot de passe…',
  'auth.password.success': 'Mot de passe modifié. Vous pouvez vous connecter.',

  'auth.guard.checking': 'Vérification de votre session…',
  'auth.guard.signInRequired.title': 'Se connecter pour continuer',
  'auth.guard.signInRequired.lead': 'Cette page est réservée aux personnes ayant un compte.',
  'auth.guard.forbidden.title': 'Accès refusé à cette page',
  'auth.guard.forbidden.lead':
    'Votre compte est un compte membre. Pour gérer une fiche, revendiquez votre fiche.',
  'auth.guard.forbidden.roleLead':
    "Votre compte n'a pas accès à cet espace. Découvrez ce que vous pouvez faire dans votre compte.",
  'auth.guard.backHome': "Revenir à la page Aujourd'hui",
  'auth.actor.title': 'Votre espace acteur culturel',
  'auth.actor.lead':
    'Gérez votre fiche, publiez vos annonces culturelles et vos événements, et consultez vos statistiques.',
  'auth.admin.title': 'Espace d’administration',
  'auth.admin.lead':
    'Validez les annonces culturelles et les événements, traitez les revendications de fiches et gérez les comptes d’acteurs culturels.',
  'auth.signout.label': 'Se déconnecter',
  'auth.signout.success': 'Vous êtes déconnecté.',
  'auth.account.title': 'Votre compte',

  // P3.4 : données du compte et suppression.
  'auth.account.data.title': 'Vos données',
  'auth.account.data.lead':
    'Vous pouvez enregistrer une copie de vos données ou supprimer votre compte.',
  'auth.account.export.submit': 'Exporter mes données',
  'auth.account.export.submitting': 'Préparation de vos données…',
  'auth.account.export.success': 'Vos données sont prêtes. Enregistrez le fichier.',
  'auth.account.export.error': 'Impossible de préparer vos données. Réessayez.',
  'auth.account.delete.open': 'Supprimer mon compte',
  'auth.account.delete.warning':
    'Cette action est définitive. Vos données et vos annonces culturelles seront supprimées et ne pourront pas être récupérées.',
  'auth.account.delete.confirmPhrase.label': 'Saisissez la phrase ci-dessous pour confirmer.',
  'auth.account.delete.confirmPhrase.value': 'EFFACER MON COMPTE',
  'auth.account.delete.submit': 'Supprimer définitivement le compte',
  'auth.account.delete.submitting': 'Suppression du compte…',
  'auth.account.delete.cancel': 'Annuler',
  'auth.account.delete.error.password': 'Le mot de passe est incorrect. Réessayez.',
  'auth.account.delete.error.phrase':
    'La phrase ne correspond pas. Saisissez la phrase indiquée, exactement telle qu’elle apparaît.',
  'auth.account.delete.error.journaled':
    'Ce compte ne peut pas être supprimé car il est lié à des décisions de l’équipe Cultura. Contactez l’équipe Cultura.',

  'email.signature': 'L’équipe Cultura',
  'email.verify.subject': 'Confirmez votre adresse email sur Cultura',
  'email.verify.body':
    'Confirmez votre adresse email pour activer votre compte : {link}\nLe lien expire dans {minutes} minutes. Si vous n’avez rien demandé, ignorez cet email.\n\n{signature}',
  'email.reset.subject': 'Nouveau mot de passe sur Cultura',
  'email.reset.body':
    'Nous avons reçu une demande de changement de mot de passe. Choisissez-en un nouveau : {link}\nLe lien ne sert qu’une fois et expire dans {minutes} minutes. Si vous n’avez rien demandé, ignorez cet email.\n\n{signature}',
  'email.welcome.subject': 'Compte activé sur Cultura',
  'email.welcome.body':
    'Vous pouvez dès maintenant :\n- {benefit1}\n- {benefit2}\n- {benefit3}\n- {benefit4}\n\n{signature}',

  // P4.1 : création de la fiche d'acteur culturel (ADR-009).
  'actorProfile.create.title': 'Créer ma fiche',
  'actorProfile.create.lead':
    'La fiche réunit le nom, le type d’acteur culturel et la ville. Le reste peut être ajouté plus tard.',
  'actorProfile.create.legend': 'Les champs marqués d’un * sont obligatoires.',
  'actorProfile.field.nom': 'Nom de la fiche *',
  'actorProfile.field.type': 'Type d’acteur culturel *',
  'actorProfile.field.ville': 'Ville *',
  'actorProfile.field.commune': 'Commune',
  'actorProfile.field.bio': 'Biographie',
  'actorProfile.field.genre': 'Genre ou spécialité',
  'actorProfile.field.photo': 'Adresse de la photographie',
  'actorProfile.field.telephone': 'Téléphone de contact',
  'actorProfile.field.email': 'Email de contact',
  'actorProfile.field.liens': 'Liens (un par ligne)',
  'actorProfile.field.liensHint': 'Jusqu’à cinq adresses http ou https.',
  'actorProfile.option.chooseType': 'Choisir le type',
  'actorProfile.option.chooseVille': 'Choisir la ville',
  'actorProfile.option.noCommune': 'Sans commune',
  'actorProfile.type.artiste': 'Artiste',
  'actorProfile.type.promoteur': 'Promoteur',
  'actorProfile.type.salle': 'Salle',
  'actorProfile.type.festival': 'Festival',
  'actorProfile.type.organisation': 'Organisation',
  'actorProfile.submit': 'Créer ma fiche',
  'actorProfile.submitting': 'Création de la fiche…',
  'actorProfile.success': 'Fiche créée. Vous pouvez maintenant accéder à l’espace acteur culturel.',
  'actorProfile.successLink': 'Aller à l’espace acteur culturel',
  'actorProfile.account.title': 'Votre fiche',
  'actorProfile.account.lead':
    'Créez votre fiche pour gérer vos annonces culturelles et vos événements.',
  'actorProfile.account.link': 'Créer ma fiche',
  'validation.actorProfile.nom': 'Écrivez le nom de la fiche.',
  'validation.actorProfile.type': 'Choisissez un type d’acteur culturel.',
  'validation.actorProfile.ville': 'Choisissez une ville dans la liste.',
  'validation.actorProfile.commune': 'La commune choisie n’est pas valide.',
  'validation.actorProfile.bio': 'La biographie est trop longue.',
  'validation.actorProfile.genre': 'Le genre est trop long.',
  'validation.actorProfile.photo': 'La photographie doit avoir une adresse http ou https.',
  'validation.actorProfile.telephone': 'Le téléphone n’est pas valide.',
  'validation.actorProfile.email': 'Écrivez un email de contact valide.',
  'validation.actorProfile.liens':
    'Chaque lien doit être une adresse http ou https. Cinq au maximum.',
  'validation.actorProfile.alreadyExists': 'Une fiche est déjà liée à ce compte.',
  'validation.actorProfile.invalidChoice': 'Une des valeurs choisies n’est pas valide. Réessayez.',
  'meta.actorCreate.title': 'Créer ma fiche — Cultura',
  'meta.actorCreate.description':
    'Créez la fiche de votre acteur culturel dans l’agenda de l’Angola.',

  'annonceCreate.create.title': 'Créer une annonce culturelle',
  'annonceCreate.create.lead':
    'Choisissez un format : les champs demandés changent. L’annonce sera examinée avant d’apparaître dans l’agenda.',
  'annonceCreate.legend.required': 'Les champs marqués d’un * sont obligatoires.',
  'annonceCreate.fieldset.format': 'Format et langue',
  'annonceCreate.fieldset.details': 'Détails de l’annonce culturelle',
  'annonceCreate.field.format': 'Format de l’annonce culturelle *',
  'annonceCreate.option.chooseFormat': 'Choisir le format',
  'annonceCreate.hint.formatChange': 'Les champs demandés dépendent du format choisi.',
  'annonceCreate.a11y.formatChanged': 'Format mis à jour : {format}. Vérifiez les champs demandés.',
  'annonceCreate.field.langue': 'Langue du contenu *',
  'annonceCreate.option.chooseLangue': 'Choisir la langue du contenu',
  'annonceCreate.hint.langue':
    'Le contenu reste dans sa langue d’origine. L’interface reste dans la langue choisie sur la page.',
  'annonceCreate.field.titre': 'Titre de l’annonce culturelle *',
  'annonceCreate.field.contenu': 'Contenu de l’annonce culturelle *',
  'annonceCreate.field.contenuOptional': 'Contenu de l’annonce culturelle (facultatif)',
  'annonceCreate.field.categorie': 'Catégorie *',
  'annonceCreate.option.chooseCategorie': 'Choisir la catégorie',
  'annonceCreate.field.date': 'Date *',
  'annonceCreate.hint.date': 'Indiquez la date complète (jour, mois et année).',
  'annonceCreate.field.acteur': 'Acteur culturel *',
  'annonceCreate.hint.acteur': 'L’annonce sera liée à votre fiche d’acteur culturel.',
  'annonceCreate.field.dateSortie': 'Date de sortie *',
  'annonceCreate.field.lienAudioVideo': 'Lien YouTube ou Spotify *',
  'annonceCreate.field.lienAudioVideoOptional': 'Lien YouTube ou Spotify (facultatif)',
  'annonceCreate.field.youtubeUrl': 'Adresse de la vidéo YouTube *',
  'annonceCreate.field.youtubeUrlOptional': 'Adresse de la vidéo YouTube (facultative)',
  'annonceCreate.field.descriptionCourte': 'Description courte *',
  'annonceCreate.field.realisateur': 'Réalisateur *',
  'annonceCreate.field.lieuProjection': 'Lieu de projection *',
  'annonceCreate.field.lieu': 'Lieu *',
  'annonceCreate.field.dateDebut': 'Date de début *',
  'annonceCreate.field.dateFin': 'Date de fin *',
  'annonceCreate.field.datesExposition': 'Dates de l’exposition *',
  'annonceCreate.field.description': 'Description de l’exposition *',
  'annonceCreate.submit': 'Soumettre l’annonce pour validation',
  'annonceCreate.submitting': 'Envoi de l’annonce pour validation…',
  'annonceCreate.empty.title': 'Aucun format choisi.',
  'annonceCreate.empty.lead': 'Choisissez un format pour afficher les champs à remplir.',
  'annonceCreate.empty.action': 'Choisir le format',
  'annonceCreate.loading': 'Préparation des champs…',
  'annonceCreate.success.title': 'Annonce soumise pour validation.',
  'annonceCreate.success.lead': 'L’annonce n’apparaîtra dans l’agenda qu’après validation.',
  'annonceCreate.success.action': 'Créer une autre annonce culturelle',
  'annonceCreate.error.title': 'L’annonce n’a pas pu être envoyée.',
  'annonceCreate.error.lead': 'Vérifiez les champs et réessayez.',
  'annonceCreate.error.retry': 'Réessayer',

  'annonceCreate.format.actualite': 'Actualité',
  'annonceCreate.format.sortie_musicale': 'Sortie musicale',
  'annonceCreate.format.video': 'Vidéo',
  'annonceCreate.format.film': 'Film / Cinéma',
  'annonceCreate.format.exposition': 'Exposition',
  'annonceCreate.format.annonce_officielle': 'Annonce officielle',

  'validation.annonce.format': 'Choisissez un format d’annonce culturelle.',
  'validation.annonce.langue': 'Choisissez la langue du contenu.',
  'validation.annonce.titre': 'Écrivez le titre de l’annonce culturelle.',
  'validation.annonce.contenu': 'Écrivez le contenu de l’annonce culturelle.',
  'validation.annonce.categorie': 'Choisissez une catégorie dans la liste.',
  'validation.annonce.date': 'Indiquez la date complète.',
  'validation.annonce.datePassee': 'La date est déjà passée.',
  'validation.annonce.acteur': 'Indiquez l’acteur culturel lié à l’annonce.',
  'validation.annonce.dateSortie': 'Indiquez la date de sortie.',
  'validation.annonce.lienAudioVideo': 'Ajoutez un lien YouTube ou Spotify valide.',
  'validation.annonce.youtubeUrl': 'Ajoutez une adresse YouTube valide.',
  'validation.annonce.descriptionCourte': 'Écrivez une description courte.',
  'validation.annonce.realisateur': 'Écrivez le nom du réalisateur.',
  'validation.annonce.lieuProjection': 'Indiquez le lieu de projection.',
  'validation.annonce.lieu': 'Indiquez le lieu.',
  'validation.annonce.datesExposition': 'Indiquez les dates de l’exposition.',
  'validation.annonce.datesExpositionOrdre': 'La date de fin doit venir après la date de début.',
  'validation.annonce.description': 'Écrivez la description de l’exposition.',
  'validation.annonce.champsIncomplets': 'Il manque des champs obligatoires pour ce format.',
  'validation.annonce.formatInvalide': 'Ce format n’est pas autorisé.',
  'validation.annonce.langueInvalide': 'Cette langue n’est pas autorisée.',
  'validation.annonce.lienNonAutorise': 'Ce lien n’est pas autorisé.',
  'validation.annonce.tropLong': 'Le texte est trop long. Raccourcissez-le.',
  'validation.annonce.invalidChoice': 'Une des valeurs choisies n’est pas valide. Réessayez.',

  'meta.annonceCreate.title': 'Créer une annonce culturelle — Cultura',
  'meta.annonceCreate.description':
    'Choisissez un format et décrivez votre annonce culturelle pour l’agenda de l’Angola.',

  'meta.signup.title': 'Créer un compte — Cultura',
  'meta.signup.description': "Créez votre compte et suivez l'agenda culturel de l'Angola.",
  'meta.signin.title': 'Se connecter — Cultura',
  'meta.signin.description': 'Connectez-vous pour voir votre agenda culturelle.',
  'meta.verify.title': 'Confirmer votre email — Cultura',
  'meta.verify.description': 'Confirmez votre adresse email pour activer le compte.',
  'meta.reset.title': 'Demander un nouveau mot de passe — Cultura',
  'meta.reset.description': 'Demandez un lien pour choisir un nouveau mot de passe.',
  'meta.password.title': 'Nouveau mot de passe — Cultura',
  'meta.password.description': 'Choisissez un nouveau mot de passe pour votre compte.',
  'meta.account.title': 'Votre compte — Cultura',
  'meta.account.description':
    'Dans votre compte, vous pouvez consulter et exporter vos données, ou supprimer votre compte.',
  'meta.guard.title': 'Accès refusé — Cultura',
  'meta.guard.description': "Cette page n'est pas disponible pour votre compte.",
  'meta.actor.title': 'Espace acteur culturel — Cultura',
  'meta.actor.description':
    'Dans votre espace acteur culturel : gérez votre fiche et publiez des annonces culturelles et des événements en Angola.',
  'meta.admin.title': 'Espace d’administration — Cultura',
  'meta.admin.description':
    "Dans l'espace d'administration : validez les contenus, traitez les revendications de fiches et gérez les comptes d'acteurs culturels.",
} satisfies Messages;
