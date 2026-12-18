// Types de base de données écrits à la main pour démarrer.
// À remplacer dès que possible par une génération automatique :
//   npx supabase gen types typescript --project-id <id> > src/types/database.ts
//
// Note : ces types utilisent `type`, pas `interface` — le générateur de types
// Supabase/PostgREST résout mal les `interface` dans ses types conditionnels
// (une ligne `interface` casse l'inférence des colonnes après `.select()`).

export type RoleUtilisateur = "collaborateur" | "manager" | "admin";
export type StatutUtilisateur = "actif" | "invite" | "suspendu" | "archive";
export type StatutTache = "a_faire" | "en_cours" | "en_attente" | "terminee";
export type PrioriteTache = "urgent" | "important" | "normal";
// Kanban : tâche visible/modifiable seulement par son propriétaire (personnel)
// ou par toute l'entreprise (partage) — décision du 01/09/2026.
export type EspaceTache = "personnel" | "partage";
export type StatutPointage = "ouvert" | "ferme";
export type StatutCorrection = "en_attente" | "approuvee" | "refusee";
export type TableCible = "pointages" | "sessions_temps" | "taches";
export type CanalNotification = "in_app" | "email" | "push" | "slack_teams" | "whatsapp";
export type TypeEntreePlanning = "horaire_travail" | "evenement";
export type CategoriePlanning = "matin" | "apres_midi" | "journee" | "soir" | "teletravail" | "formation";
export type NatureCongeAbsence = "conge" | "absence";
export type TypeCongeAbsence =
  | "conge_paye"
  | "rtt"
  | "conge_sans_solde"
  | "conge_autre"
  | "maladie"
  | "absence_injustifiee"
  | "absence_autre";
export type StatutCongeAbsence = "en_attente" | "validee" | "refusee";
export type StatutIdee = "en_attente" | "validee" | "refusee";

export type Utilisateur = {
  id: string;
  entreprise_id: string;
  equipe_id: string | null;
  manager_id: string | null;
  nom: string;
  email: string;
  role: RoleUtilisateur;
  statut: StatutUtilisateur;
  fuseau_horaire: string;
  mode_pointage: "fixe" | "flexible";
  objectif_minutes: number | null;
  flexible_depuis: string | null;
  photo_url: string | null;
  langue: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ClientKanban={id:string;entreprise_id:string;nom:string;actif:boolean;created_at:string};
export type AccesClient={id:string;client_id:string;utilisateur_id:string;accorde_par:string;origine:"admin"|"manager";date_debut:string;date_fin:string|null;revoque_le:string|null;created_at:string};
export type Tache = {
  client_id:string|null;
  service:string|null;
  id: string;
  entreprise_id: string;
  titre: string;
  description: string | null;
  statut: StatutTache;
  priorite: PrioriteTache;
  colonne_id: string | null;
  assigne_id: string | null;
  createur_id: string;
  echeance: string | null;
  espace: EspaceTache;
  ordre: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ColonneKanban = {
  id: string;
  entreprise_id: string;
  nom: string;
  statut_lie: StatutTache;
  ordre: number;
  created_at: string;
};

export type Commentaire = {
  id: string;
  tache_id: string;
  auteur_id: string;
  contenu: string;
  mentions: string[];
  created_at: string;
  deleted_at: string | null;
};

// Pas de soft delete ici (contrairement au reste de l'app) : un fichier
// supprimé libère tout de suite le stockage (0019_kanban_pieces_jointes.sql).
export type PieceJointe = {
  id: string;
  tache_id: string;
  chemin_stockage: string;
  nom_fichier: string;
  taille_octets: number;
  type_mime: string | null;
  auteur_id: string;
  created_at: string;
};

export type Pointage = {
  id: string;
  utilisateur_id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  statut: StatutPointage;
  duree_secondes: number | null;
  created_at: string;
};

export type SessionTemps = {
  id: string;
  tache_id: string;
  utilisateur_id: string;
  debut: string;
  fin: string | null;
  duree_secondes: number | null;
  source: "chrono" | "manuelle";
  motif_modification: string | null;
  created_at: string;
};

export type TypePause = "petite_pause" | "pause_dejeuner" | "permission";

export type ObjectifHoraire = {utilisateur_id:string;date_effet:string;objectif_minutes:number;jours:number[];created_at:string};
export type PointageFlexible = {id:string;utilisateur_id:string;debut:string;fin:string|null};

export type Pause = {
  id: string;
  pointage_id: string;
  type: TypePause;
  debut: string;
  fin: string | null;
};

export type Correction = {
  id: string;
  table_cible: TableCible;
  ligne_id: string;
  auteur_id: string;
  ancienne_valeur: Record<string, unknown> | null;
  nouvelle_valeur: Record<string, unknown> | null;
  motif: string;
  approbateur_id: string | null;
  statut: StatutCorrection;
  created_at: string;
};

export type NotificationRevictus = {
  id: string;
  destinataire_id: string;
  type: string;
  canal: CanalNotification;
  contenu: string;
  lien: string | null;
  lu: boolean;
  created_at: string;
};

// Modèle hebdomadaire récurrent ("tous les lundis 8h-17h").
export type PlanningRecurrence = {
  id: string;
  utilisateur_id: string;
  entreprise_id: string;
  jour_semaine: number; // 0 = dimanche … 6 = samedi (Date.prototype.getDay())
  heure_debut: string; // "HH:MM:SS"
  heure_fin: string;
  libelle: string | null;
  categorie: CategoriePlanning;
  date_debut: string;
  date_fin: string | null;
  actif: boolean;
  createur_id: string;
  created_at: string;
  updated_at: string;
};

// Entrée concrète : exception à une occurrence récurrente (recurrence_id
// renseigné) ou entrée ponctuelle indépendante (recurrence_id nul).
export type PlanningEntree = {
  id: string;
  utilisateur_id: string;
  entreprise_id: string;
  recurrence_id: string | null;
  date: string;
  type: TypeEntreePlanning;
  annule: boolean;
  toute_journee: boolean;
  heure_debut: string | null;
  heure_fin: string | null;
  categorie: CategoriePlanning | null; // pertinent seulement si type = 'horaire_travail'
  titre: string | null;
  description: string | null;
  createur_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

// Ligne renvoyée par obtenir_planning() — le calendrier effectif d'une
// période, récurrences et entrées ponctuelles déjà combinées.
export type OccurrencePlanning = {
  jour: string;
  heure_debut: string | null;
  heure_fin: string | null;
  toute_journee: boolean;
  type: TypeEntreePlanning;
  categorie: CategoriePlanning | null;
  titre: string | null;
  description: string | null;
  recurrent: boolean;
  entree_id: string | null;
};

// Congé (planifié à l'avance) ou absence (signalée le jour même ou a
// posteriori) — même modèle, `nature` distingue les deux workflows côté
// front. Pas de solde de jours (décision du 30/08/2026) : on n'enregistre
// que la période.
export type CongeAbsence = {
  id: string;
  utilisateur_id: string;
  entreprise_id: string;
  nature: NatureCongeAbsence;
  type: TypeCongeAbsence;
  date_debut: string;
  date_fin: string;
  commentaire: string | null;
  statut: StatutCongeAbsence;
  motif_refus: string | null;
  createur_id: string;
  validateur_id: string | null;
  valide_le: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Idee = {
  id: string;
  entreprise_id: string;
  auteur_id: string;
  auteur_nom: string;
  auteur_est_admin: boolean;
  titre: string;
  description: string | null;
  statut: StatutIdee;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type IdeeVote = {
  idee_id: string;
  utilisateur_id: string;
  created_at: string;
};

export type IdeePieceJointe = {
  id: string;
  idee_id: string;
  chemin_stockage: string;
  nom_fichier: string;
  taille_octets: number;
  type_mime: string | null;
  auteur_id: string;
  created_at: string;
};

// Placeholder minimal pour que `createClient<Database>()` compile dès maintenant.
// À affiner (ou remplacer entièrement) avec `supabase gen types`.
type TableDef<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };

export type RapportActivite={id:string;auteur_id:string;entreprise_id:string;client_id:string|null;jour:string;activites:string;difficultes:string;restantes:string;statut:"a_valider"|"a_corriger"|"valide";qualite:"conforme"|"a_ameliorer"|"non_conforme"|null;observations:string;evaluateur_id:string|null;created_at:string;updated_at:string;version:number};
export type RapportHistorique={id:string;rapport_id:string;version:number;acteur_id:string;instant:string;instantane:RapportActivite};
export type DeviseCommerciale="USD"|"EUR"|"MGA"|"CHF"|"CAD";
export type LigneCommerciale={designation:string;quantite:string;prix:string;taxe:string};
export type ClientCommercial={id:string;entreprise_id:string;client_operationnel_id:string|null;nom:string;email:string;adresse:string;pays:string;identifiant_fiscal:string;rcs:string;stat:string;devise:DeviseCommerciale;created_at:string};
export type DocumentCommercial={contrat_id:string|null;periode_contrat:string|null;id:string;entreprise_id:string;client_id:string;auteur_id:string;type:"devis"|"facture"|"avoir";source_id:string|null;jour:string;echeance:string|null;devise:DeviseCommerciale;lignes:LigneCommerciale[];total_ht:number;total_taxe:number;total_ttc:number;notes:string;statut:"brouillon"|"emis";numero:string|null;emis_le:string|null;emetteur:CommercialParametres|null;destinataire:ClientCommercial|null;version:number;created_at:string;updated_at:string};
export type CommercialParametres={entreprise_id:string;nom:string;adresse:string;email:string;rcs:string;nif:string;stat:string;iban:string;swift:string;mention_fiscale:string;logo:string|null;confirme:boolean};
export type CommercialReglement={id:string;entreprise_id:string;facture_id:string;auteur_id:string;jour:string;montant:number;mode:"virement"|"especes"|"carte"|"autre";reference:string;created_at:string};
export type FinanceCompte={entreprise_id:string;code:string;libelle:string;devise:DeviseCommerciale|null;created_at:string};
export type FinanceLigne={compte:string;debit:number;credit:number};
export type FinanceEcriture={id:string;entreprise_id:string;auteur_id:string;jour:string;journal:"VE"|"AC"|"BQ"|"CA"|"OD";libelle:string;devise:DeviseCommerciale;montant_devise:number;taux:number;source_type:"manuel"|"facture"|"avoir"|"reglement"|"prestation"|"prestation_reglement";prestation_id:string|null;source_id:string|null;facture_id:string|null;client_id:string|null;compte_debit:string|null;compte_credit:string|null;compte_tresorerie:string|null;lignes:FinanceLigne[];total_debit:number;total_credit:number;created_at:string};
export type FinancePrevisionParametres={entreprise_id:string;solde_initial:number;date_solde:string;taux_eur:number|null;taux_usd:number|null;taux_chf:number|null;taux_cad:number|null;updated_at:string};
export type FinancePrevision={id:string;entreprise_id:string;auteur_id:string;libelle:string;sens:"entree"|"sortie";categorie:"contrat"|"salaires"|"charges"|"investissement"|"autre";jour:string;recurrence:"unique"|"mensuelle";fin:string|null;devise:DeviseCommerciale;montant:number;variable:boolean;simulation:boolean;actif:boolean;created_at:string};
export type FinanceContrat={periodicite:'ponctuel'|'mensuel'|null;prestation:string|null;montant:number|null;devise:DeviseCommerciale|null;premiere_facturation:string|null;renouvellement:string|null;preavis_jours:number;delai_paiement:number;id:string;entreprise_id:string;client_id:string;nom:string;debut:string;fin:string|null;actif:boolean;created_at:string};
export type FinancePart={contrat_id:string;bps:number};
export type FinanceAffectation={ecriture_id:string;entreprise_id:string;auteur_id:string;parts:FinancePart[];version:number;updated_at:string};
export type PaieAffiliation="a_verifier"|"non_affilie"|"affilie";
export type PaieRemuneration={base_convenue:"brut"|"net";cnaps:PaieAffiliation;sante:PaieAffiliation;id:string;entreprise_id:string;utilisateur_id:string;auteur_id:string;mois_effet:string;mode:"mensuel"|"horaire";montant:number;created_at:string};
export type PaiePreparation={echeance_paie:string|null;base_convenue:"brut"|"net";cnaps:PaieAffiliation;sante:PaieAffiliation;net_convenu:number|null;id:string;entreprise_id:string;utilisateur_id:string;auteur_id:string;mois:string;remuneration_id:string;mode:"mensuel"|"horaire";taux_base:number;minutes_valides:number;primes:number;heures_sup:number;absence:number;indemnites:number;cotisations_salariales:number|null;irsa:number|null;autres_retenues:number|null;cotisations_patronales:number|null;notes:string;base:number;brut:number|null;net_estime:number|null;cout_estime:number|null;statut:"brouillon"|"a_controler";version:number;created_at:string;updated_at:string};
export type PaieStatut={id:string;entreprise_id:string;utilisateur_id:string;auteur_id:string;mois_effet:string;type:"cdi"|"independant";created_at:string};
export type PaiePrestation={id:string;entreprise_id:string;utilisateur_id:string;auteur_id:string;mois:string;reference:string;jour:string;echeance:string|null;devise:DeviseCommerciale;montant:number;notes:string;created_at:string};
export type PaieReglement={id:string;entreprise_id:string;auteur_id:string;preparation_id:string|null;prestation_id:string|null;jour:string;montant:number;devise:DeviseCommerciale;mode:"virement"|"especes"|"carte"|"autre";reference:string;created_at:string};
export type CrmProspect={id:string;client_id:string|null;entreprise_id:string;auteur_id:string;nom:string;contact:string;email:string;ville:string;secteur:string;source:string;service:string;responsable:string;stage:"À prospecter"|"Contacté"|"Qualifié"|"Rendez-vous"|"Proposition"|"Gagné"|"Perdu";montant:number;devise:string;note:string;created_at:string};
export type CrmActivite={id:string;entreprise_id:string;auteur_id:string;pid:string;type:string;objet:string;date:string;done:boolean;created_at:string};
export type Database = {
  public: {
    Tables: {
      utilisateurs: TableDef<Utilisateur>;
      crm_prospects: TableDef<CrmProspect>;
      crm_activites: TableDef<CrmActivite>;
      taches: TableDef<Tache>;
      clients: TableDef<ClientKanban>;
      commercial_clients: TableDef<ClientCommercial>;
      commercial_documents: TableDef<DocumentCommercial>;
      commercial_parametres: TableDef<CommercialParametres>;
      commercial_reglements: TableDef<CommercialReglement>;
      finance_comptes: TableDef<FinanceCompte>;
      finance_ecritures: TableDef<FinanceEcriture>;
      paie_remunerations: TableDef<PaieRemuneration>;
      paie_preparations: TableDef<PaiePreparation>;
      paie_statuts: TableDef<PaieStatut>;
      paie_prestations: TableDef<PaiePrestation>;
      paie_reglements: TableDef<PaieReglement>;
      finance_contrats: TableDef<FinanceContrat>;
      finance_affectations: TableDef<FinanceAffectation>;
      finance_prevision_parametres: TableDef<FinancePrevisionParametres>;
      finance_previsions: TableDef<FinancePrevision>;
      rapports_activite: TableDef<RapportActivite>;
      rapports_activite_historique: TableDef<RapportHistorique>;
      acces_clients: TableDef<AccesClient>;
      colonnes_kanban: TableDef<ColonneKanban>;
      commentaires: TableDef<Commentaire>;
      pieces_jointes: TableDef<PieceJointe>;
      pointages: TableDef<Pointage>;
      pointages_flexibles: TableDef<PointageFlexible>;
      objectifs_horaires: TableDef<ObjectifHoraire>;
      pauses: TableDef<Pause>;
      sessions_temps: TableDef<SessionTemps>;
      corrections: TableDef<Correction>;
      notifications: TableDef<NotificationRevictus>;
      planning_recurrences: TableDef<PlanningRecurrence>;
      planning_entrees: TableDef<PlanningEntree>;
      conges_absences: TableDef<CongeAbsence>;
      idees: TableDef<Idee>;
      idees_votes: TableDef<IdeeVote>;
      idees_pieces_jointes: TableDef<IdeePieceJointe>;
    };
    Views: Record<string, never>;
    Functions: {
      pointer_pour_collaborateur: {
        Args: { p_cible: string; p_action?: string };
        Returns: import("@/components/PointageEquipe").EtatPointageDelegue;
      };
      contrat_preparer_facture: { Args:{p_id:string;p_periode:string}; Returns:string };
      crm_convertir: { Args:{p_id:string;p_adresse:string;p_pays:string}; Returns:string };
      pointer_arrivee: { Args: { p_date: string }; Returns: Pointage };
      pointer_depart: { Args: { p_id: string }; Returns: Pointage };
      demarrer_pause: { Args: { p_pointage_id: string; p_type: TypePause }; Returns: Pause };
      terminer_pause: { Args: { p_pause_id: string }; Returns: Pause };
      heure_serveur: { Args: Record<string, never>; Returns: string };
      arreter_session: { Args: { p_id: string }; Returns: SessionTemps };
      approuver_correction: { Args: { p_id: string }; Returns: Correction };
      refuser_correction: { Args: { p_id: string }; Returns: Correction };
      obtenir_planning: {
        Args: { p_utilisateur_id: string; p_debut: string; p_fin: string };
        Returns: OccurrencePlanning[];
      };
      valider_conge_absence: { Args: { p_id: string }; Returns: CongeAbsence };
      refuser_conge_absence: { Args: { p_id: string; p_motif?: string | null }; Returns: CongeAbsence };
      valider_idee: { Args: { p_id: string }; Returns: Idee };
      refuser_idee: { Args: { p_id: string }; Returns: Idee };
    };
    Enums: Record<string, never>;
  };
};
