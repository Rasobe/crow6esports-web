import {
  ADMIN_EMAILS,
  ANALYTICS_ENABLED,
  ANTHROPIC_API_KEY,
  CRON_SECRET,
  DISCORD_PICKEM_WEBHOOK_URL,
  DISCORD_STAFF_WEBHOOK_URL,
  DISCORD_ANNOUNCEMENTS_WEBHOOK_URL,
  KEYSTATIC_GITHUB_CLIENT_ID,
  KEYSTATIC_GITHUB_CLIENT_SECRET,
  KEYSTATIC_SECRET,
  RESEND_API_KEY,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL,
  TRYOUT_EMAIL_FROM,
  TRYOUT_EMAIL_TO,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
} from "astro:env/server";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import type { MmrCutoffsRepository } from "@/domain/players/mmr-cutoffs.repository";
import type { TeamDirectory, TeamLogoFiles } from "@/domain/teams/team.repository";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { ReminderLog, ReminderMailer } from "@/domain/tournaments/tournament-reminder";
import type { CollaborationNotifier } from "@/domain/collaborations/collaboration";
import type { ApplicationRetention } from "@/domain/tryouts/application-retention";
import type { JoinNotifier, JoinRequestRepository } from "@/domain/tryouts/join-request";
import type { RecruitmentRepository } from "@/domain/tryouts/recruitment-path";
import type { AstroCookies } from "astro";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INDEXNOW_KEY } from "@config/indexnow";
import { PICKEM_DISCORD_ROLE_ID } from "@config/pickem";
import { siteConfig } from "@config/site";
import { resolveAdminRole } from "@/application/admin/staff";
import { parseAllowedEmails, type AdminRole } from "@/domain/admin/admin-access";
import type { AdminAuth } from "@/domain/admin/admin-auth";
import type { StaffAccounts, StaffRepository } from "@/domain/admin/staff";
import {
  createSupabaseStaffAccounts,
  createSupabaseStaffRepository,
} from "@/infrastructure/admin/staff.supabase-repository";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { LeaderboardReader, PlayerAccountRemover } from "@/domain/pickem/player.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { TeamLogoStore } from "@/domain/pickem/team-logo";
import type { AdminCallRepository, StaffNotifier } from "@/domain/tournaments/admin-call";
import type { MatchReplayRepository } from "@/domain/tournaments/match-replay";
import type { DecisionLog } from "@/domain/tournaments/decision";
import type { RosterChangeRepository } from "@/domain/tournaments/roster-change";
import type { BracketPredictor } from "@/domain/tournaments/bracket-prediction";
import type {
  SeriesForecaster,
  SeriesForecastRepository,
} from "@/domain/tournaments/series-forecast";
import type { ChatModeration } from "@/domain/tournaments/chat-moderation";
import type { AnnouncementRepository } from "@/domain/tournaments/announcement";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { BadgeDirectory } from "@/domain/players/badge";
import type { BadgeLedger } from "@/domain/tournaments/tournament-badges";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { NotificationOutbox } from "@/domain/players/notification";
import { confirmWaitingReplays, type SettledPage } from "@/application/tournaments/game-replays";
import type { MatchChat } from "@/domain/tournaments/match-chat";
import type { TournamentRetention } from "@/domain/tournaments/data-retention";
import type { EscalationLedger } from "@/domain/tournaments/match-escalation";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";
import type { TournamentLogoStore } from "@/domain/tournaments/tournament-logo";
import type { RulesTemplateRepository } from "@/domain/tournaments/rules";
import { createSupabaseRulesTemplateRepository } from "@/infrastructure/tournaments/rule-templates.supabase-repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TryoutRequestRepository } from "@/domain/tryouts/tryout-request.repository";
import type { TryoutNotifier } from "@/domain/tryouts/tryout-notifier";
import type { TryoutRepository } from "@/domain/tryouts/tryout-repository";
import { createContentArticleRepository } from "./news/article.content-repository";
import { createContentClubMatchRepository } from "./matches/club-match.content-repository";
import { createJsonProductRepository } from "./store/product.json-repository";
import { createJsonPlayerRepository } from "./team/player.json-repository";
import { createSupabaseAdminAuth } from "./admin/supabase-admin-auth";
import type { PickemAnnouncer } from "@/domain/pickem/announcements";
import { createDiscordWebhookAnnouncer } from "./pickem/discord-webhook-announcer";
import { createClaudeAiPredictor } from "./pickem/claude-ai-predictor";
import type { AutomationLog } from "@/domain/pickem/automation";
import type { AnnouncementLog, PublicAnnouncer } from "@/domain/announcements/public-announcement";
import { createSupabaseAnnouncementLog } from "./announcements/announcement-log.supabase";
import type { IndexingLog, SearchIndexer } from "@/domain/site/search-indexing";
import { createSupabaseIndexingLog } from "./site/indexing-log.supabase";
import { createIndexNowIndexer } from "./site/indexnow-indexer";
import { createSupabaseAutomationLog } from "./pickem/automation-log.supabase";
import type { TournamentSource } from "@/domain/pickem/tournament-source";
import { createLiquipediaTournamentSource } from "./pickem/liquipedia-tournament-source";
import type { PlayerContext } from "./pickem/play-handlers";
import {
  createSupabaseAccountRemover,
  createSupabaseLeaderboardReader,
  createSupabasePlayerRepository,
} from "./pickem/player.supabase-repository";
import { createGoogleSignIn } from "./pickem/google-sign-in";
import { createSupabasePlayerSession } from "./pickem/supabase-player-auth";
import { createSupabasePickemRepository } from "./pickem/pickem.supabase-repository";
import { createSupabaseTeamLogoStore } from "./pickem/team-logo.supabase-store";
import { createSupabasePlayerAccountRepository } from "./players/player-account.supabase-repository";
import {
  createSupabaseBadgeDirectory,
  createSupabaseBadgeLedger,
} from "./players/badge.supabase-repository";
import { createSupabasePublicPlayerDirectory } from "./players/public-player.supabase-directory";
import { createSupabaseRankReviewRepository } from "./players/rank-review.supabase-repository";
import { createSupabasePlayerAdminRepository } from "./players/player-admin.supabase-repository";
import { createSupabaseScheduledJobLog } from "./admin/scheduled-job-log.supabase-repository";
import { createSupabaseMmrCutoffsRepository } from "./players/mmr-cutoffs.supabase-repository";
import {
  createSupabaseTeamAccount,
  createSupabaseTeamDirectory,
  createSupabaseTeamLogoFiles,
} from "./teams/team.supabase-repository";
import { createSupabasePickemStageRepository } from "./pickem/pickem-stage.supabase-repository";
import { createSupabaseAdminCallRepository } from "./tournaments/admin-call.supabase-repository";
import { createSupabaseChatModeration } from "./tournaments/chat-moderation.supabase-repository";
import { createSupabaseAnnouncementRepository } from "./tournaments/announcement.supabase-repository";
import { createSupabaseBroadcastRepository } from "./tournaments/broadcast.supabase-repository";
import { createSupabaseReceivedGameRepository } from "./tournaments/received-game.supabase-repository";
import {
  createSupabaseNotificationInbox,
  createSupabaseNotificationOutbox,
} from "./players/notification.supabase";
import { createSupabaseMatchReplayRepository } from "./tournaments/match-replay.supabase-repository";
import { createPlayerNoticeSender } from "./tournaments/notify-players";
import { createSupabaseDecisionLog } from "./tournaments/decision-log.supabase";
import { createSupabaseRosterChangeRepository } from "./tournaments/roster-change.supabase-repository";
import { createClaudeBracketPredictor } from "./tournaments/claude-bracket-predictor";
import { createClaudeSeriesForecaster } from "./tournaments/claude-series-forecaster";
import { createSupabaseSeriesForecastRepository } from "./tournaments/series-forecast.supabase-repository";
import {
  createSupabaseAdminChat,
  createSupabasePlayerChat,
} from "./tournaments/match-chat.supabase";
import { createSupabaseTournamentRetention } from "./tournaments/data-retention.supabase-repository";
import { createSupabaseEscalationLedger } from "./tournaments/escalation-ledger.supabase";
import { createSupabaseEvidenceFiles } from "./tournaments/evidence.supabase-files";
import { createSupabaseTournamentLogoStore } from "./tournaments/tournament-logo.supabase-store";
import { createSupabaseTournamentAdminRepository } from "./tournaments/tournament-admin.supabase-repository";
import {
  createSupabaseTournamentAccount,
  createSupabaseTournamentDirectory,
} from "./tournaments/tournament.supabase-repository";
import { createSupabaseClient } from "./supabase/supabase";
import { createSupabaseApplicationRetention } from "./tryouts/application-retention.supabase-repository";
import { createSupabaseTryoutRequestRepository } from "./tryouts/tryout-request.supabase-repository";
import { createSupabaseTryoutRepository } from "./tryouts/tryout.supabase-repository";
import { createResendTryoutNotifier } from "./tryouts/tryout.resend-notifier";
import { createSupabaseJoinRequestRepository } from "./tryouts/join-request.supabase-repository";
import { createResendCollaborationNotifier } from "./collaborations/collaboration.resend-notifier";
import { createResendJoinNotifier } from "./tryouts/join.resend-notifier";
import { createSupabaseRecruitmentRepository } from "./tryouts/recruitment.supabase-repository";
import { createSupabaseReminderPreferences } from "./players/reminder-preferences.supabase";
import { createSupabaseReminderLog } from "./tournaments/reminder-log.supabase";
import { createResendReminderMailer } from "./tournaments/reminder.resend-mailer";

let tryoutNotifier: TryoutNotifier | undefined;
let supabaseClient: SupabaseClient | undefined;
let tryoutRepository: TryoutRepository | undefined;
let tryoutRequestRepository: TryoutRequestRepository | undefined;
let pickemRepository: PickemRepository | undefined;
let aiPredictor: AiPredictor | undefined;

function resolveTryoutNotifier(): TryoutNotifier {
  if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");

  tryoutNotifier ??= createResendTryoutNotifier({
    apiKey: RESEND_API_KEY,
    from: TRYOUT_EMAIL_FROM,
    to: TRYOUT_EMAIL_TO,
  });

  return tryoutNotifier;
}

function resolveSupabaseClient(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }

  supabaseClient ??= createSupabaseClient({
    url: SUPABASE_URL,
    serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
  });

  return supabaseClient;
}

function resolveTryoutRepository(): TryoutRepository {
  tryoutRepository ??= createSupabaseTryoutRepository(resolveSupabaseClient());
  return tryoutRepository;
}

function resolveTryoutRequestRepository(): TryoutRequestRepository {
  tryoutRequestRepository ??= createSupabaseTryoutRequestRepository(resolveSupabaseClient());
  return tryoutRequestRepository;
}

function resolvePickemRepository(): PickemRepository {
  pickemRepository ??= createSupabasePickemRepository(resolveSupabaseClient());
  return pickemRepository;
}

/** Null sin ANTHROPIC_API_KEY: el panel avisa en lugar de fallar. */
function resolveAiPredictor(): AiPredictor | null {
  if (!ANTHROPIC_API_KEY) return null;
  aiPredictor ??= createClaudeAiPredictor({ apiKey: ANTHROPIC_API_KEY });
  return aiPredictor;
}

/**
 * La sesión del jugador del Pick'em en esta petición. Null sin SUPABASE_ANON_KEY: las páginas
 * siguen funcionando, solo sin poder entrar con Discord.
 */
function createPlayerContext(request: Request, cookies: AstroCookies): PlayerContext | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const { auth, client, openGoogleSession } = createSupabasePlayerSession({
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    request,
    cookies,
    secure: !import.meta.env.DEV,
  });
  return {
    auth,
    google:
      GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
        ? createGoogleSignIn({
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET,
            cookies,
            secure: !import.meta.env.DEV,
            openSession: openGoogleSession,
          })
        : null,
    repositoryFor: (userId) => createSupabasePlayerRepository(client, userId),
    accountFor: (userId) => createSupabasePlayerAccountRepository(client, userId),
    teamsFor: () => createSupabaseTeamAccount(client),
    tournamentsFor: () => createSupabaseTournamentAccount(client),
    chatFor: () => createSupabasePlayerChat(client),
    notificationsFor: () => createSupabaseNotificationInbox(client),
    remindersFor: (userId) => createSupabaseReminderPreferences(client, userId),
  };
}

function createAdminAuth(request: Request, cookies: AstroCookies): AdminAuth {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }

  return createSupabaseAdminAuth({
    url: SUPABASE_URL,
    key: SUPABASE_SERVICE_ROLE_KEY,
    request,
    cookies,
    secure: !import.meta.env.DEV,
  });
}

export const container = {
  playerRepository: createJsonPlayerRepository(),
  productRepository: createJsonProductRepository(),
  articleRepository: createContentArticleRepository("news"),
  guideRepository: createContentArticleRepository("guides"),
  clubMatchRepository: createContentClubMatchRepository(),
  get tryoutRepository(): TryoutRepository {
    return resolveTryoutRepository();
  },
  get tryoutRequestRepository(): TryoutRequestRepository {
    return resolveTryoutRequestRepository();
  },
  get recruitmentRepository(): RecruitmentRepository {
    return createSupabaseRecruitmentRepository(resolveSupabaseClient());
  },
  get joinRequestRepository(): JoinRequestRepository {
    return createSupabaseJoinRequestRepository(resolveSupabaseClient());
  },
  get pickemRepository(): PickemRepository {
    return resolvePickemRepository();
  },
  get pickemStageRepository(): PickemStageRepository {
    return createSupabasePickemStageRepository(resolveSupabaseClient());
  },
  get teamLogoStore(): TeamLogoStore {
    return createSupabaseTeamLogoStore(resolveSupabaseClient());
  },
  get leaderboardReader(): LeaderboardReader {
    return createSupabaseLeaderboardReader(resolveSupabaseClient());
  },
  get teamDirectory(): TeamDirectory {
    return createSupabaseTeamDirectory(resolveSupabaseClient());
  },
  get teamLogoFiles(): TeamLogoFiles {
    return createSupabaseTeamLogoFiles(resolveSupabaseClient());
  },
  get tournamentDirectory(): TournamentDirectory {
    return createSupabaseTournamentDirectory(resolveSupabaseClient());
  },
  get tournamentLogoStore(): TournamentLogoStore {
    return createSupabaseTournamentLogoStore(resolveSupabaseClient());
  },
  /** El fichero de un logo de torneo a partir de su URL pública. */
  readTournamentLogo: (url: string): Promise<Blob | null> =>
    createSupabaseTournamentLogoStore(resolveSupabaseClient()).read(url.split("/").at(-1) ?? ""),
  get rulesTemplates(): RulesTemplateRepository {
    return createSupabaseRulesTemplateRepository(resolveSupabaseClient());
  },
  get tournamentAdminRepository(): TournamentAdminRepository {
    return createSupabaseTournamentAdminRepository(resolveSupabaseClient());
  },
  get adminChat(): MatchChat {
    return createSupabaseAdminChat(resolveSupabaseClient());
  },
  get notificationOutbox(): NotificationOutbox {
    return createSupabaseNotificationOutbox(resolveSupabaseClient());
  },
  get announcements(): AnnouncementRepository {
    return createSupabaseAnnouncementRepository(resolveSupabaseClient());
  },
  get broadcasts(): BroadcastRepository {
    return createSupabaseBroadcastRepository(resolveSupabaseClient());
  },
  /** Las partidas que manda solo el PC que retransmite. */
  get receivedGames(): ReceivedGameRepository {
    return createSupabaseReceivedGameRepository(resolveSupabaseClient());
  },
  /** Al cerrarse una serie: las repeticiones que llegaron con su resultado pasan a contar. */
  confirmWaitingReplays: (before: Pick<SettledPage, "matches">, after: SettledPage) =>
    confirmWaitingReplays(
      {
        games: container.receivedGames,
        listLiveGames: (id) => container.broadcasts.listLiveGames(id),
      },
      before,
      after,
    ),
  get seriesForecasts(): SeriesForecastRepository {
    return createSupabaseSeriesForecastRepository(resolveSupabaseClient());
  },
  get chatModeration(): ChatModeration {
    return createSupabaseChatModeration(resolveSupabaseClient());
  },
  get decisionLog(): DecisionLog {
    return createSupabaseDecisionLog(resolveSupabaseClient());
  },
  get rosterChanges(): RosterChangeRepository {
    return createSupabaseRosterChangeRepository(resolveSupabaseClient());
  },
  get adminCalls(): AdminCallRepository {
    return createSupabaseAdminCallRepository(resolveSupabaseClient());
  },
  get matchReplays(): MatchReplayRepository {
    return createSupabaseMatchReplayRepository(resolveSupabaseClient());
  },
  /** Deja en la campana de la web los avisos de un torneo. */
  get notifyPlayers() {
    return createPlayerNoticeSender({
      getRepository: () => createSupabaseTournamentAdminRepository(resolveSupabaseClient()),
      getOutbox: () => createSupabaseNotificationOutbox(resolveSupabaseClient()),
    });
  },
  /** Null sin DISCORD_STAFF_WEBHOOK_URL: los avisos se quedan en el panel. */
  get staffNotifier(): StaffNotifier | null {
    return DISCORD_STAFF_WEBHOOK_URL
      ? createDiscordWebhookAnnouncer(DISCORD_STAFF_WEBHOOK_URL)
      : null;
  },
  get evidenceFiles(): EvidenceFiles {
    return createSupabaseEvidenceFiles(resolveSupabaseClient());
  },
  get tournamentRetention(): TournamentRetention {
    return createSupabaseTournamentRetention(resolveSupabaseClient());
  },
  get applicationRetention(): ApplicationRetention {
    return createSupabaseApplicationRetention(resolveSupabaseClient());
  },
  get escalationLedger(): EscalationLedger {
    return createSupabaseEscalationLedger(resolveSupabaseClient());
  },
  get badgeDirectory(): BadgeDirectory {
    return createSupabaseBadgeDirectory(resolveSupabaseClient());
  },
  get badgeLedger(): BadgeLedger {
    return createSupabaseBadgeLedger(resolveSupabaseClient());
  },
  get publicPlayerDirectory(): PublicPlayerDirectory {
    return createSupabasePublicPlayerDirectory(resolveSupabaseClient());
  },
  get mmrCutoffs(): MmrCutoffsRepository {
    return createSupabaseMmrCutoffsRepository(resolveSupabaseClient());
  },
  get playerAdmin(): PlayerAdminRepository {
    return createSupabasePlayerAdminRepository(resolveSupabaseClient());
  },
  get rankReviews(): RankReviewRepository {
    return createSupabaseRankReviewRepository(resolveSupabaseClient());
  },
  get scheduledJobLog(): ScheduledJobLog {
    return createSupabaseScheduledJobLog(resolveSupabaseClient());
  },
  get accountRemover(): PlayerAccountRemover {
    return createSupabaseAccountRemover(resolveSupabaseClient());
  },
  createPlayerContext,
  /** Null sin DISCORD_ANNOUNCEMENTS_WEBHOOK_URL: no se anuncia nada en el canal público. */
  get publicAnnouncer(): PublicAnnouncer | null {
    return DISCORD_ANNOUNCEMENTS_WEBHOOK_URL
      ? createDiscordWebhookAnnouncer(DISCORD_ANNOUNCEMENTS_WEBHOOK_URL)
      : null;
  },
  get announcementLog(): AnnouncementLog {
    return createSupabaseAnnouncementLog(resolveSupabaseClient());
  },
  /** Null fuera de producción (ANALYTICS_ENABLED): una preview puede tener páginas sin publicar. */
  get searchIndexer(): SearchIndexer | null {
    return ANALYTICS_ENABLED ? createIndexNowIndexer(siteConfig.url, INDEXNOW_KEY) : null;
  },
  get indexingLog(): IndexingLog {
    return createSupabaseIndexingLog(resolveSupabaseClient());
  },
  get reminderLog(): ReminderLog {
    return createSupabaseReminderLog(resolveSupabaseClient());
  },
  /** Null sin RESEND_API_KEY: no se manda ningún recordatorio por correo. */
  get reminderMailer(): ReminderMailer | null {
    return RESEND_API_KEY
      ? createResendReminderMailer({
          apiKey: RESEND_API_KEY,
          from: TRYOUT_EMAIL_FROM,
          siteUrl: siteConfig.url,
        })
      : null;
  },
  /** Null sin DISCORD_PICKEM_WEBHOOK_URL: el panel avisa de que falta. */
  get pickemAnnouncer(): PickemAnnouncer | null {
    return DISCORD_PICKEM_WEBHOOK_URL
      ? createDiscordWebhookAnnouncer(DISCORD_PICKEM_WEBHOOK_URL, PICKEM_DISCORD_ROLE_ID || null)
      : null;
  },
  get aiPredictor(): AiPredictor | null {
    return resolveAiPredictor();
  },
  /** Null sin ANTHROPIC_API_KEY: el torneo se juega igual, sin predicción. */
  get bracketPredictor(): BracketPredictor | null {
    return ANTHROPIC_API_KEY ? createClaudeBracketPredictor({ apiKey: ANTHROPIC_API_KEY }) : null;
  },
  /** Null sin ANTHROPIC_API_KEY: las series se juegan sin predicción. */
  get seriesForecaster(): SeriesForecaster | null {
    return ANTHROPIC_API_KEY ? createClaudeSeriesForecaster({ apiKey: ANTHROPIC_API_KEY }) : null;
  },
  get automationLog(): AutomationLog {
    return createSupabaseAutomationLog(resolveSupabaseClient());
  },
  cronSecret: CRON_SECRET,
  get tournamentSource(): TournamentSource {
    return createLiquipediaTournamentSource();
  },
  adminAllowedEmails: parseAllowedEmails(ADMIN_EMAILS),
  get staffRepository(): StaffRepository {
    return createSupabaseStaffRepository(resolveSupabaseClient());
  },
  get staffAccounts(): StaffAccounts {
    return createSupabaseStaffAccounts(resolveSupabaseClient());
  },
  /** Superadmin (ADMIN_EMAILS) o el rol que tenga en el panel; null si no es del staff. */
  resolveAdminRole(email: string): Promise<AdminRole | null> {
    return resolveAdminRole(
      createSupabaseStaffRepository(resolveSupabaseClient()),
      container.adminAllowedEmails,
      email,
    );
  },
  keystaticConfigured: Boolean(
    KEYSTATIC_GITHUB_CLIENT_ID && KEYSTATIC_GITHUB_CLIENT_SECRET && KEYSTATIC_SECRET,
  ),
  createAdminAuth,
  get tryoutNotifier(): TryoutNotifier {
    return resolveTryoutNotifier();
  },
  /** Mismo remitente y destino que los tryouts: el aviso llega al mismo buzón del club. */
  get joinNotifier(): JoinNotifier {
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");
    return createResendJoinNotifier({
      apiKey: RESEND_API_KEY,
      from: TRYOUT_EMAIL_FROM,
      to: TRYOUT_EMAIL_TO,
    });
  },
  /** Llega al mismo buzón del club que las solicitudes. */
  get collaborationNotifier(): CollaborationNotifier {
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");
    return createResendCollaborationNotifier({
      apiKey: RESEND_API_KEY,
      from: TRYOUT_EMAIL_FROM,
      to: TRYOUT_EMAIL_TO,
    });
  },
};
