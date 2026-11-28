/**
 * Catalogue portugais (pt-AO) — **source de vérité du type `Messages`**.
 *
 * Règles (ADR-002 §1) :
 * - clés en anglais, un seul niveau ;
 * - aucune clé construite dynamiquement ;
 * - toute variable est écrite `{nom}`, sans expression ;
 * - toute nouvelle clé est ajoutée dans les trois langues dans le même commit.
 *
 * Vocabulaire : `i18n/GLOSSAIRE.md`. Les textes PT seront relus par un
 * locuteur angolais avant le lancement (Q7, P8.4).
 */

import type { PluralMessage } from './types';

export const pt = {
  'nav.label': 'Secções',
  'nav.mobile': 'Navegação principal',
  'nav.today': 'Hoje',
  'nav.week': 'Esta semana',

  'language.label': 'Idioma',
  'language.choose': 'Escolher idioma',
  'language.pt': 'Português',
  'language.fr': 'Français',
  'language.en': 'English',

  'a11y.skip': 'Saltar para o conteúdo',

  'ruler.label': 'Programa do dia',

  'home.eyebrow': 'Agenda cultural de Angola',
  'home.title': 'Hoje',
  'home.lead': 'O que acontece hoje, num só lugar.',
  'home.empty.title': 'Ainda não há eventos hoje em {city}.',
  'home.empty.action': 'Ver a semana completa',

  'week.eyebrow': 'Agenda cultural de Angola',
  'week.title': 'Esta semana',
  'week.lead': 'Os próximos sete dias, cidade a cidade.',
  'week.empty.title': 'Ainda não há eventos nos próximos sete dias.',
  'week.action': 'Voltar a hoje',
  'week.count': {
    one: '{count} evento',
    other: '{count} eventos',
  } satisfies PluralMessage,

  'notfound.title': 'Página não encontrada',
  'notfound.lead': 'Esta página não existe ou mudou de endereço.',

  'error.title': 'Algo correu mal',
  'error.lead': 'A página não pôde ser carregada. Tente novamente.',
  'error.reload': 'Recarregar a página',

  'meta.home.title': 'Hoje — Cultura',
  'meta.home.description': 'A agenda cultural de Angola: o que acontece hoje, cidade a cidade.',
  'meta.week.title': 'Esta semana — Cultura',
  'meta.week.description': 'Os eventos culturais dos próximos sete dias em Angola.',

  // --- P3.1 : autenticação e papéis -----------------------------------------
  'auth.field.name': 'Nome',
  'auth.field.email': 'Email',
  'auth.field.password': 'Palavra-passe',
  'auth.field.passwordNew': 'Nova palavra-passe',
  'auth.field.passwordConfirm': 'Repetir a palavra-passe',
  'auth.form.requiredLegend': 'Os campos marcados com * são obrigatórios.',
  'validation.required': '{field} é obrigatório.',
  'validation.emailInvalid': 'Escrevam um email válido.',
  'validation.passwordWeak': 'A palavra-passe é demasiado curta. Usem pelo menos 12 caracteres.',
  'validation.passwordMismatch': 'As palavras-passe não coincidem. Repitam a nova palavra-passe.',
  'validation.termsRequired': 'Aceitem os termos para criar a conta.',
  'auth.captcha.label': 'Verificação de segurança',
  'auth.captcha.error': 'A verificação de segurança não correu bem. Tentem novamente.',
  'auth.error.generic': 'Não foi possível concluir. Tentem novamente.',
  'auth.error.offline': 'Sem ligação. Tentem novamente quando tiverem ligação.',
  'auth.error.retry': 'Tentar novamente',
  'auth.error.tooManyRequests': {
    one: 'Demasiados pedidos. Tentem novamente em {count} segundo.',
    other: 'Demasiados pedidos. Tentem novamente em {count} segundos.',
  } satisfies PluralMessage,
  'action.back': 'Voltar',

  'auth.signup.title': 'Criar conta',
  'auth.signup.lead': 'Façam parte da agenda cultural de Angola.',
  'auth.signup.benefitsTitle': 'Porquê publicar na Cultura?',
  'auth.signup.benefit1': 'O vosso evento aparece na agenda nacional, ao lado de todos os outros.',
  'auth.signup.benefit2': 'A vossa fiche é encontrada no Google por quem ainda não a conhece.',
  'auth.signup.benefit3':
    'A vossa fiche é estruturada e gerida pela equipa Cultura a partir de fontes públicas.',
  'auth.signup.benefit4': 'São vistos por quem não os segue nas redes sociais.',
  'auth.signup.terms': 'Ao criar a conta, aceitam os termos e a política de privacidade.',
  'auth.signup.termsLink': 'Termos e condições',
  'auth.signup.privacyLink': 'Política de privacidade',
  'auth.signup.roleNote':
    'A conta criada é de membro. Para gerirem uma fiche, reclamem a vossa fiche.',
  'auth.signup.submit': 'Criar conta',
  'auth.signup.submitting': 'A criar a conta…',

  'auth.signin.title': 'Entrar',
  'auth.signin.lead': 'Voltem à vossa agenda cultural.',
  'auth.signin.forgot': 'Esqueceram-se da palavra-passe?',
  'auth.signin.submit': 'Entrar',
  'auth.signin.submitting': 'A entrar…',
  'auth.signin.noAccount': 'Ainda não têm conta?',
  'auth.signin.error.credentials': 'O email ou a palavra-passe não está correto. Tentem novamente.',
  'auth.signin.error.unverified': 'Confirmem o vosso email antes de entrar.',

  'auth.verify.title': 'Confirmar o seu email',
  'auth.verify.sent': 'Enviámos um link para {email}. Abram-no para ativar a vossa conta.',
  'auth.verify.checking': 'A confirmar o seu email…',
  'auth.verify.success': 'Email confirmado. Já podem entrar.',
  'auth.link.invalid': 'O link expirou ou já foi usado. Peçam outro.',
  'auth.verify.resend.label': 'Não receberam o email?',
  'auth.verify.resend.submit': 'Reenviar o link de confirmação',
  'auth.verify.resend.sent': 'Link reenviado. Vejam o vosso email.',
  'auth.verify.resend.wait': {
    one: 'Podem pedir outro em {count} segundo.',
    other: 'Podem pedir outro em {count} segundos.',
  } satisfies PluralMessage,

  'auth.reset.title': 'Pedir uma nova palavra-passe',
  'auth.reset.lead': 'Escrevam o email da vossa conta.',
  'auth.reset.submit': 'Pedir o link de redefinição',
  'auth.reset.submitting': 'A pedir o link…',
  'auth.reset.sent':
    'Enviámos um link para {email}. Abram-no para escolher uma nova palavra-passe.',
  'auth.password.title': 'Escolher uma nova palavra-passe',
  'auth.password.hint':
    'Pelo menos 12 caracteres, com uma letra maiúscula, uma minúscula e um número.',
  'auth.password.submit': 'Alterar a palavra-passe',
  'auth.password.submitting': 'A alterar a palavra-passe…',
  'auth.password.success': 'Palavra-passe alterada. Já podem entrar.',

  'auth.guard.checking': 'A verificar a sua sessão…',
  'auth.guard.signInRequired.title': 'Entrar para continuar',
  'auth.guard.signInRequired.lead': 'Esta página é só para quem tem conta.',
  'auth.guard.forbidden.title': 'Sem acesso a esta página',
  'auth.guard.forbidden.lead':
    'A vossa conta é de membro. Para gerirem uma fiche, reclamem a vossa fiche.',
  'auth.guard.forbidden.roleLead':
    'A vossa conta não tem acesso a este espaço. Vejam o que podem fazer na vossa conta.',
  'auth.guard.backHome': 'Voltem para Hoje',
  'auth.actor.title': 'O vosso espaço de agente cultural',
  'auth.actor.lead':
    'Gerem a vossa fiche, publicam os vossos anúncios culturais e eventos e veem as vossas estatísticas.',
  'auth.admin.title': 'Espaço de administração',
  'auth.admin.lead':
    'Validam anúncios culturais e eventos, tratam revendicações de fichas e gerem contas de agentes culturais.',
  'auth.signout.label': 'Sair',
  'auth.signout.success': 'Saíram da vossa conta.',
  'auth.account.title': 'A vossa conta',

  // P3.4 : dados da conta e supressão.
  'auth.account.data.title': 'Os vossos dados',
  'auth.account.data.lead': 'Podem guardar uma cópia dos vossos dados ou apagar a vossa conta.',
  'auth.account.export.submit': 'Exportar os meus dados',
  'auth.account.export.submitting': 'A preparar os vossos dados…',
  'auth.account.export.success': 'Os vossos dados estão prontos. Guardem o ficheiro.',
  'auth.account.export.error': 'Não foi possível preparar os vossos dados. Tentem novamente.',
  'auth.account.delete.open': 'Apagar a minha conta',
  'auth.account.delete.warning':
    'Esta ação é definitiva. Os vossos dados e os vossos anúncios culturais serão apagados e não podem ser recuperados.',
  'auth.account.delete.confirmPhrase.label': 'Escrevam a frase abaixo para confirmar.',
  'auth.account.delete.confirmPhrase.value': 'APAGAR A CONTA',
  'auth.account.delete.submit': 'Apagar a conta definitivamente',
  'auth.account.delete.submitting': 'A apagar a conta…',
  'auth.account.delete.cancel': 'Cancelar',
  'auth.account.delete.error.password': 'A palavra-passe não está correta. Tentem novamente.',
  'auth.account.delete.error.phrase':
    'A frase não corresponde. Escrevam a frase indicada, exatamente como aparece.',
  'auth.account.delete.error.journaled':
    'Esta conta não pode ser apagada porque está ligada à equipa Cultura. Falem com a equipa Cultura.',

  'email.signature': 'Equipa Cultura',
  'email.verify.subject': 'Confirmem o vosso email na Cultura',
  'email.verify.body':
    'Confirmem o vosso email para ativar a vossa conta: {link}\nO link expira em {minutes} minutos. Se não pediram isto, ignorem este email.\n\n{signature}',
  'email.reset.subject': 'Nova palavra-passe na Cultura',
  'email.reset.body':
    'Recebemos um pedido para alterar a vossa palavra-passe. Escolham uma nova: {link}\nO link serve uma vez e expira em {minutes} minutos. Se não pediram isto, ignorem este email.\n\n{signature}',
  'email.welcome.subject': 'Conta ativada na Cultura',
  'email.welcome.body':
    'Já podem:\n- {benefit1}\n- {benefit2}\n- {benefit3}\n- {benefit4}\n\n{signature}',

  // P4.1 : criação da fiche de agente cultural (ADR-009).
  'actorProfile.create.title': 'Criar a minha fiche',
  'actorProfile.create.lead':
    'A fiche reúne o nome, o tipo de agente cultural e a cidade. O resto podem acrescentar mais tarde.',
  'actorProfile.create.legend': 'Os campos marcados com * são obrigatórios.',
  'actorProfile.field.nom': 'Nome da fiche *',
  'actorProfile.field.type': 'Tipo de agente cultural *',
  'actorProfile.field.ville': 'Cidade *',
  'actorProfile.field.commune': 'Comuna',
  'actorProfile.field.bio': 'Biografia',
  'actorProfile.field.genre': 'Género ou especialidade',
  'actorProfile.field.photo': 'Endereço da fotografia',
  'actorProfile.field.telephone': 'Telefone de contacto',
  'actorProfile.field.email': 'Email de contacto',
  'actorProfile.field.liens': 'Ligações (uma por linha)',
  'actorProfile.field.liensHint': 'Até cinco endereços http ou https.',
  'actorProfile.option.chooseType': 'Escolher o tipo',
  'actorProfile.option.chooseVille': 'Escolher a cidade',
  'actorProfile.option.noCommune': 'Sem comuna',
  'actorProfile.type.artiste': 'Artista',
  'actorProfile.type.promoteur': 'Promotor',
  'actorProfile.type.salle': 'Sala',
  'actorProfile.type.festival': 'Festival',
  'actorProfile.type.organisation': 'Organização',
  'actorProfile.submit': 'Criar a minha fiche',
  'actorProfile.submitting': 'A criar a fiche…',
  'actorProfile.success': 'Fiche criada. Já podem entrar no espaço de agente cultural.',
  'actorProfile.successLink': 'Ir para o espaço de agente cultural',
  'actorProfile.account.title': 'A vossa fiche',
  'actorProfile.account.lead':
    'Criem a vossa fiche para gerir os vossos anúncios culturais e eventos.',
  'actorProfile.account.link': 'Criar a minha fiche',
  'validation.actorProfile.nom': 'Escrevam o nome da fiche.',
  'validation.actorProfile.type': 'Escolham um tipo de agente cultural.',
  'validation.actorProfile.ville': 'Escolham uma cidade da lista.',
  'validation.actorProfile.commune': 'A comuna escolhida não é válida.',
  'validation.actorProfile.bio': 'A biografia é demasiado longa.',
  'validation.actorProfile.genre': 'O género é demasiado longo.',
  'validation.actorProfile.photo': 'A fotografia deve ter um endereço http ou https.',
  'validation.actorProfile.telephone': 'O telefone não é válido.',
  'validation.actorProfile.email': 'Escrevam um email de contacto válido.',
  'validation.actorProfile.liens': 'Cada ligação deve ser um endereço http ou https. Máximo cinco.',
  'validation.actorProfile.alreadyExists': 'Já existe uma fiche ligada a esta conta.',
  'validation.actorProfile.invalidChoice':
    'Um dos valores escolhidos não é válido. Tentem novamente.',
  'meta.actorCreate.title': 'Criar a minha fiche — Cultura',
  'meta.actorCreate.description': 'Criem a fiche do vosso agente cultural na agenda de Angola.',

  'annonceCreate.create.title': 'Criar anúncio cultural',
  'annonceCreate.create.lead':
    'Escolham um formato: os campos pedidos mudam. O anúncio será analisado antes de aparecer na agenda.',
  'annonceCreate.legend.required': 'Os campos marcados com * são obrigatórios.',
  'annonceCreate.fieldset.format': 'Formato e idioma',
  'annonceCreate.fieldset.details': 'Detalhes do anúncio cultural',
  'annonceCreate.field.format': 'Formato do anúncio cultural *',
  'annonceCreate.option.chooseFormat': 'Escolher o formato',
  'annonceCreate.hint.formatChange': 'Os campos pedidos dependem do formato escolhido.',
  'annonceCreate.a11y.formatChanged': 'Formato atualizado: {format}. Verifiquem os campos pedidos.',
  'annonceCreate.field.langue': 'Idioma do conteúdo *',
  'annonceCreate.option.chooseLangue': 'Escolher o idioma do conteúdo',
  'annonceCreate.hint.langue':
    'O conteúdo mantém-se na sua língua original. A interface continua no idioma escolhido na página.',
  'annonceCreate.field.titre': 'Título do anúncio cultural *',
  'annonceCreate.field.contenu': 'Conteúdo do anúncio cultural *',
  'annonceCreate.field.contenuOptional': 'Conteúdo do anúncio cultural (opcional)',
  'annonceCreate.field.categorie': 'Categoria *',
  'annonceCreate.option.chooseCategorie': 'Escolher a categoria',
  'annonceCreate.field.date': 'Data *',
  'annonceCreate.hint.date': 'Indiquem a data completa (dia, mês e ano).',
  'annonceCreate.field.acteur': 'Agente cultural *',
  'annonceCreate.hint.acteur': 'O anúncio fica ligado à vossa fiche de agente cultural.',
  'annonceCreate.field.dateSortie': 'Data de lançamento *',
  'annonceCreate.field.lienAudioVideo': 'Ligação ao YouTube ou ao Spotify *',
  'annonceCreate.field.lienAudioVideoOptional': 'Ligação ao YouTube ou ao Spotify (opcional)',
  'annonceCreate.field.youtubeUrl': 'Endereço do vídeo no YouTube *',
  'annonceCreate.field.youtubeUrlOptional': 'Endereço do vídeo no YouTube (opcional)',
  'annonceCreate.field.descriptionCourte': 'Descrição curta *',
  'annonceCreate.field.realisateur': 'Realizador *',
  'annonceCreate.field.lieuProjection': 'Local de exibição *',
  'annonceCreate.field.lieu': 'Local *',
  'annonceCreate.field.dateDebut': 'Data de início *',
  'annonceCreate.field.dateFin': 'Data de fim *',
  'annonceCreate.field.datesExposition': 'Datas da exposição *',
  'annonceCreate.field.description': 'Descrição da exposição *',
  'annonceCreate.submit': 'Enviar anúncio para análise',
  'annonceCreate.submitting': 'A enviar o anúncio para análise…',
  'annonceCreate.empty.title': 'Ainda não escolheram um formato.',
  'annonceCreate.empty.lead': 'Escolham um formato para ver os campos a preencher.',
  'annonceCreate.empty.action': 'Escolher o formato',
  'annonceCreate.loading': 'A preparar os campos…',
  'annonceCreate.success.title': 'Anúncio enviado para análise.',
  'annonceCreate.success.lead': 'O anúncio só aparecerá na agenda depois de validado.',
  'annonceCreate.success.action': 'Criar outro anúncio cultural',
  'annonceCreate.error.title': 'Não foi possível enviar o anúncio.',
  'annonceCreate.error.lead': 'Verifiquem os campos e tentem novamente.',
  'annonceCreate.error.retry': 'Tentar novamente',

  'annonceCreate.format.actualite': 'Actualidade',
  'annonceCreate.format.sortie_musicale': 'Lançamento musical',
  'annonceCreate.format.video': 'Vídeo',
  'annonceCreate.format.film': 'Filme / Cinema',
  'annonceCreate.format.exposition': 'Exposição',
  'annonceCreate.format.annonce_officielle': 'Anúncio oficial',

  'validation.annonce.format': 'Escolham um formato de anúncio cultural.',
  'validation.annonce.langue': 'Escolham o idioma do conteúdo.',
  'validation.annonce.titre': 'Escrevam o título do anúncio cultural.',
  'validation.annonce.contenu': 'Escrevam o conteúdo do anúncio cultural.',
  'validation.annonce.categorie': 'Escolham uma categoria da lista.',
  'validation.annonce.date': 'Indiquem a data completa.',
  'validation.annonce.datePassee': 'A data já passou.',
  'validation.annonce.acteur': 'Indiquem o agente cultural ligado ao anúncio.',
  'validation.annonce.dateSortie': 'Indiquem a data de lançamento.',
  'validation.annonce.lienAudioVideo': 'Adicionem uma ligação válida ao YouTube ou ao Spotify.',
  'validation.annonce.youtubeUrl': 'Adicionem um endereço válido do YouTube.',
  'validation.annonce.descriptionCourte': 'Escrevam uma descrição curta.',
  'validation.annonce.realisateur': 'Escrevam o nome do realizador.',
  'validation.annonce.lieuProjection': 'Indiquem o local de exibição.',
  'validation.annonce.lieu': 'Indiquem o local.',
  'validation.annonce.datesExposition': 'Indiquem as datas da exposição.',
  'validation.annonce.datesExpositionOrdre': 'A data de fim deve ser posterior à data de início.',
  'validation.annonce.description': 'Escrevam a descrição da exposição.',
  'validation.annonce.champsIncomplets': 'Faltam campos obrigatórios para este formato.',
  'validation.annonce.formatInvalide': 'Este formato não é permitido.',
  'validation.annonce.langueInvalide': 'Este idioma não é permitido.',
  'validation.annonce.lienNonAutorise': 'Esta ligação não é permitida.',
  'validation.annonce.tropLong': 'O texto é demasiado longo. Encurte o texto.',
  'validation.annonce.invalidChoice': 'Um dos valores escolhidos não é válido. Tentem novamente.',

  'meta.annonceCreate.title': 'Criar anúncio cultural — Cultura',
  'meta.annonceCreate.description':
    'Escolham um formato e descrevam o vosso anúncio cultural para a agenda de Angola.',

  'meta.signup.title': 'Criar conta — Cultura',
  'meta.signup.description': 'Criem a vossa conta e sigam a agenda cultural de Angola.',
  'meta.signin.title': 'Entrar — Cultura',
  'meta.signin.description': 'Entrem para ver a vossa agenda cultural.',
  'meta.verify.title': 'Confirmar email — Cultura',
  'meta.verify.description': 'Confirmem o vosso email para ativar a conta.',
  'meta.reset.title': 'Pedir nova palavra-passe — Cultura',
  'meta.reset.description': 'Peçam um link para escolher uma nova palavra-passe.',
  'meta.password.title': 'Nova palavra-passe — Cultura',
  'meta.password.description': 'Escolham uma nova palavra-passe para a vossa conta.',
  'meta.account.title': 'A vossa conta — Cultura',
  'meta.account.description':
    'Na vossa conta, podem ver e exportar os vossos dados e apagar a conta.',
  'meta.guard.title': 'Sem acesso — Cultura',
  'meta.guard.description': 'Esta página não está disponível para a vossa conta.',
  'meta.actor.title': 'Espaço de agente cultural — Cultura',
  'meta.actor.description':
    'No vosso espaço de agente cultural: gerem a vossa fiche e publicam anúncios culturais e eventos em Angola.',
  'meta.admin.title': 'Espaço de administração — Cultura',
  'meta.admin.description':
    'No espaço de administração: validam conteúdos, tratam revendicações de fichas e gerem contas de agentes culturais.',
};

export type Messages = typeof pt;
