package com.example.ui.kis

import kotlinx.coroutines.flow.receiveAsFlow
import androidx.lifecycle.repeatOnLifecycle
import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.WorkEntry
import com.example.ui.CoachTarget
import com.example.ui.WorkViewModel
import com.example.ui.coachTarget
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * A short message at the bottom, optionally with one action (usually undo). Design decision "משוב והודעות" B, as on the
 * web: one at a time, with a sign by kind (✓ done, ↺ can be undone, ! failed); the kind is read from the wording.
 */
/**
 * M-37: the app's one way to tell the person something outside a screen's own flow (the view model, sign-in, backups,
 * imports, updates). There is no system Toast: every message goes to the same bottom message as everything else.
 * Buffered until the app's screen collects it, so nothing posted while it is being created is lost, and each message is
 * shown once.
 */
object KisNotices {
    private val channel = kotlinx.coroutines.channels.Channel<KisMessage>(kotlinx.coroutines.channels.Channel.BUFFERED)
    val flow: kotlinx.coroutines.flow.Flow<KisMessage> = channel.receiveAsFlow()
    /** [action] (usually "ביטול") runs [onAction] when pressed. */
    fun post(text: String, action: String? = null, onAction: (() -> Unit)? = null) { channel.trySend(KisMessage(text, action, onAction)) }
}

data class KisMessage(val text: String, val action: String? = null, val onAction: (() -> Unit)? = null, val id: Long = System.nanoTime()) {
    enum class Kind { OK, UNDO, ERROR, INFO }
    val kind: Kind get() = when {
        FAILED.containsMatchIn(text) -> Kind.ERROR
        text.contains('✓') -> Kind.OK
        action != null -> Kind.UNDO
        else -> Kind.INFO
    }
    /** The text without the ✓ that the sign already shows. */
    val shown: String get() = if (kind == Kind.OK) text.replace(Regex("\\s*✓\\s*"), " ").trim() else text
    companion object { val FAILED = Regex("נכשל|לא הושלם|לא בוצע|לא תקין|לא הצליח|אין חיבור|אין שעה כזאת|אפשר עד") }
}

/** Requests the shell can receive from outside (system shortcuts, notifications). */
/** What a shortcut or a notification asks the app to open. HISTORY opens the summary of [KisApp]'s requestedMonth (else last month). */
enum class ShellRequest { IMPORT, HISTORY_SEARCH, HISTORY, RATES, UPDATE, HOME, NEW_SHIFT }

@Composable
fun KisApp(
    viewModel: WorkViewModel,
    request: ShellRequest? = null,
    /** "YYYY-MM" from a monthly-summary notification. */
    requestedMonth: String? = null,
    onRequestHandled: () -> Unit = {},
    onReplayTour: () -> Unit = {},
    onSignIn: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val c = Kis.colors
    val settings = Kis.settings
    val context = LocalContext.current
    val density = LocalDensity.current
    val scope = rememberCoroutineScope()
    val entries by viewModel.entries.collectAsStateWithLifecycle()
    val allCategories by viewModel.categories.collectAsStateWithLifecycle()
    val categories = remember(allCategories, settings.placeOrder) { settings.ordered(allCategories.distinctBy { it.name.trim() }) { it.name } }
    val workers by viewModel.workersDirectory.collectAsStateWithLifecycle()
    val prefs by viewModel.localPreferences.collectAsStateWithLifecycle()
    val defaultCurrency by viewModel.defaultCurrency.collectAsStateWithLifecycle()
    val liveStart by viewModel.activeShiftStartTime.collectAsStateWithLifecycle()
    val liveCategory by viewModel.activeShiftCategory.collectAsStateWithLifecycle()
    val liveRate by viewModel.activeShiftRate.collectAsStateWithLifecycle()
    val liveCurrency by viewModel.activeShiftCurrency.collectAsStateWithLifecycle()
    val live = liveStart?.let { LiveShift(it, liveCategory, liveRate, liveCurrency) }
    val plans by viewModel.occurrences.collectAsStateWithLifecycle()
    val defaultCategory = prefs["defaultCategory"]?.takeIf { n -> categories.any { it.name == n } } ?: categories.minByOrNull { it.id }?.name ?: ""
    // 2.5.1: the light look takes this week's main workplace colour (most hours so far; none yet: the default place; no
    // places at all: a calm blue). Same rule as the website's phone look.
    LaunchedEffect(entries, categories, defaultCategory, settings.colorVersion) {
        val now = System.currentTimeMillis(); val from = KisHistoryLogic.weekStart(now)
        val hours = entries.filter { it.date in from..now }.groupBy { it.category }.mapValues { (_, list) -> list.sumOf { it.hours } }
        val name = hours.maxByOrNull { it.value }?.key ?: defaultCategory
        val known = name.isNotEmpty() && (categories.any { it.name == name } || name in hours)
        settings.updateLookJob(if (known) Workplaces[settings.workplaceIndex(name, categories)].from else KisDefaultJob)
    }

    // Home, history and settings are one swipeable pager (RTL swipe = next tab).
    val pager = rememberPagerState(pageCount = { 3 })
    val history = remember { HistoryUi() }
    var editorJson by rememberSaveable { mutableStateOf<String?>(null) }
    var editorBaseId by rememberSaveable { mutableStateOf<Int?>(null) }
    var editorAi by rememberSaveable { mutableStateOf(false) }
    var detailId by rememberSaveable { mutableStateOf<Int?>(null) }
    var startLive by rememberSaveable { mutableStateOf(false) }
    var pendingBulk by rememberSaveable { mutableStateOf(false) }
    var message by remember { mutableStateOf<KisMessage?>(null) }
    var navHeight by remember { mutableStateOf(0.dp) }
    var hoursFor by rememberSaveable { mutableStateOf<String?>(null) }
    var storyScope by rememberSaveable { mutableStateOf<String?>(null) }
    var recapsOpen by rememberSaveable { mutableStateOf(false) }
    var bellOpen by rememberSaveable { mutableStateOf(false) }
    var aiExplain by rememberSaveable { mutableStateOf(false) }
    // A dot on the bell for what arrived since it was last opened (the daily job writes it; read again on every return).
    var unread by remember { mutableStateOf(viewModel.planSettings.unread) }
    // A new version shows on the bell too (dot + an update button inside), checked on every return to the app.
    val appContext = androidx.compose.ui.platform.LocalContext.current
    var update by remember { mutableStateOf(com.example.ui.WorkUpdateNotice.cached(appContext)) }
    var updateSheet by remember { mutableStateOf<com.example.ui.WorkUpdates.Release?>(null) }
    // The open update sheet survives Android recreating the app (the release itself comes back from the device's cache).
    var updateSheetOpen by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(updateSheet) { if (updateSheet != null) updateSheetOpen = true }
    LaunchedEffect(Unit) { if (updateSheetOpen && updateSheet == null) updateSheet = com.example.ui.WorkUpdateNotice.cached(appContext).also { if (it == null) updateSheetOpen = false } }
    var resumes by remember { mutableIntStateOf(0) }
    LaunchedEffect(resumes, bellOpen) {
        update = com.example.ui.WorkUpdateNotice.refresh(appContext)
    }
    val foregroundOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    LaunchedEffect(foregroundOwner) {
        foregroundOwner.lifecycle.repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.RESUMED) {
            while (true) {
                kotlinx.coroutines.delay(60_000)
                update = com.example.ui.WorkUpdateNotice.refresh(appContext)
            }
        }
    }

    fun say(text: String, action: String? = null, onAction: (() -> Unit)? = null) { message = KisMessage(text, action, onAction) }
    fun openNew(ai: Boolean = false) {
        val cat = categories.firstOrNull { it.name == defaultCategory }
        editorBaseId = null; editorAi = ai
        editorJson = EntryDraft.new(cat, cat?.let { viewModel.categoryCurrency(it.name) } ?: defaultCurrency).toJson()
    }
    fun openEdit(e: WorkEntry) { detailId = null; editorBaseId = e.id; editorAi = false; editorJson = EntryDraft.from(e).toJson() }
    fun go(page: Int) { scope.launch { pager.animateScrollToPage(page) } }
    val onDeleted: (List<WorkEntry>) -> Unit = { rows ->
        say(if (rows.size == 1) "המשמרת נמחקה" else "${rows.size} משמרות נמחקו", "ביטול") { viewModel.restoreEntries(rows) }
    }
    // Weekly plans: recording one keeps an undo that holds it (it is not recorded again by itself).
    val planActions = remember(viewModel) {
        PlanActions(
            worked = { o -> viewModel.confirmOccurrence(o) { id ->
                if (id != null) { settings.haptic(KisSettings.Haptic.SUCCESS); say("נרשמה ✓", "ביטול") { viewModel.undoWorked(id) } }
            } },
            skip = { o -> viewModel.cancelOccurrence(o); say("סומן שלא עבדת", "ביטול") { viewModel.restoreOccurrence(o) } },
            hours = { o -> hoursFor = o.key },
            share = { o -> KisShare.shareOrCopy(context, com.example.data.WorkShareText.planned(o), "שיתוף משמרת מתוכננת") { say(it) } },
        )
    }
    // Plans that ended are recorded on open and on every return to the app (and by the daily job), with an undo.
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current
    DisposableEffect(lifecycle) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) { unread = viewModel.planSettings.unread; resumes++; viewModel.restoreShiftNotification() }
            if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) viewModel.catchUpPlans { ids ->
                say(if (ids.size == 1) "משמרת קבועה הסתיימה ונרשמה" else "${ids.size} משמרות קבועות הסתיימו ונרשמו", "ביטול") { viewModel.undoAutoConfirm(ids) }
            }
        }
        lifecycle.lifecycle.addObserver(observer)
        onDispose { lifecycle.lifecycle.removeObserver(observer) }
    }
    // The bell's "הגדרות התראות" opens Settings right on its notifications page.
    var settingsSection by remember { mutableStateOf<String?>(null) }
    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (!granted) say("בלי הרשאה, הטיימר לא יופיע בהתראות. הוא עדיין רץ ונשמר.")
    }

    LaunchedEffect(request) {
        when (request) {
            ShellRequest.IMPORT -> { pager.scrollToPage(2); onRequestHandled() }
            ShellRequest.HISTORY_SEARCH -> { pager.scrollToPage(1); history.planned = false; history.searching = true; onRequestHandled() }
            // The monthly notification opens that month's recap (the story) once it has opened; otherwise its month in History.
            ShellRequest.HISTORY -> {
                val month = requestedMonth?.let(::monthKeyOf) ?: (HistoryFilter.monthKey(System.currentTimeMillis()) - 1)
                val scope = com.example.domain.V2Summary.monthScope(month)
                if (com.example.domain.V2Summary.recapOpen(scope, com.example.domain.V2Summary.today())) { pager.scrollToPage(0); storyScope = scope }
                else { pager.scrollToPage(1); history.planned = false; history.showMonth = month }
                onRequestHandled()
            }
            ShellRequest.UPDATE -> {
                pager.scrollToPage(0)
                // The notification's version, or a fresh look when the cache is empty.
                updateSheet = update ?: com.example.ui.WorkUpdateNotice.refresh(appContext)?.also { update = it }
                onRequestHandled()
            }
            ShellRequest.HOME -> { pager.scrollToPage(0); onRequestHandled() }
            // An open editor (e.g. a typed shift) is kept as it is; otherwise a new shift with the default place.
            ShellRequest.NEW_SHIFT -> { pager.scrollToPage(0); if (editorJson == null) openNew(); onRequestHandled() }
            ShellRequest.RATES -> {
                pager.scrollToPage(1); history.planned = false
                // After a cold start from the notification the shifts are still loading: wait for them briefly.
                val rows = kotlinx.coroutines.withTimeoutOrNull(4_000) { viewModel.entries.first { it.isNotEmpty() } } ?: entries
                history.selection = rows.filter { !it.payKnown && it.kind != WorkEntry.KIND_JOB }.map { it.id }.toSet()
                pendingBulk = history.selection.isNotEmpty()
                onRequestHandled()
            }
            null -> Unit
        }
    }
    // An edit whose shift was deleted meanwhile closes instead of leaving an invisible editor behind.
    // Once the edited shift has been seen, its absence means it was deleted, even when it was the last one (an empty list).
    var editedSeen by remember(editorBaseId) { mutableStateOf(false) }
    LaunchedEffect(editorBaseId, entries) {
        val id = editorBaseId ?: return@LaunchedEffect
        if (entries.any { it.id == id }) editedSeen = true
        else if (entries.isNotEmpty() || editedSeen) { editorJson = null; editorBaseId = null }
    }
    LaunchedEffect(Unit) { KisNotices.flow.collect { message = it } }
    LaunchedEffect(message?.id) { if (message != null) { delay(if (message?.kind == KisMessage.Kind.ERROR) 8000 else if (message?.action != null) 6000 else 2600); message = null } }
    // History handles its own Back for selection and search, but only on its page; elsewhere Back goes Home.
    BackHandler(enabled = editorJson == null && pager.currentPage != 0 && !(pager.currentPage == 1 && (history.selecting || history.searching || history.planned))) { go(0) }
    // A plan whose time ends while the app is open turns to "waiting" without leaving the screen.
    LaunchedEffect(Unit) { while (true) { delay(60_000); viewModel.tickPlans() } }
    // 2.1: once signed in, the bell invites to connect a personal AI assistant (once per installation).
    val signedIn by viewModel.currentUserSession.collectAsStateWithLifecycle()
    LaunchedEffect(signedIn != null) {
        if (com.example.BuildConfig.ACCOUNTS_ENABLED && signedIn != null) { viewModel.planSettings.inviteAi(); unread = viewModel.planSettings.unread }
    }
    // Leaving a page never leaves the keyboard open over the next one. Only the keyboard is hidden: clearing focus
    // here would, after a hardware key, hand focus to the first control of the old page and scroll the pager back.
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    val focusManager = androidx.compose.ui.platform.LocalFocusManager.current
    var settingsHasFocus by remember { mutableStateOf(false) }
    LaunchedEffect(pager.currentPage) {
        keyboard?.hide()
        com.example.DiagnosticLog.event("page", listOf("home", "history", "settings")[pager.currentPage])
        // A field typed in Settings would otherwise keep that page pinned (composed) behind Home.
        if (pager.currentPage != 2 && settingsHasFocus) focusManager.clearFocus(force = true)
    }
    LaunchedEffect(editorJson != null) {
        if (editorJson != null) com.example.DiagnosticLog.event("editor", if (editorBaseId != null) "edit" else if (editorAi) "ai" else "new")
    }
    LaunchedEffect(detailId != null) { if (detailId != null) com.example.DiagnosticLog.event("detail") }

    Box(modifier.fillMaxSize().background(c.bg)) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxSize().testTag("main_screen_pager"), beyondViewportPageCount = 1,
            key = { listOf("home", "history", "settings")[it] }) { page ->
            when (page) {
                0 -> KisHome(entries, categories, live, navHeight,
                    onStartLive = { startLive = true },
                    onStopLive = { viewModel.finishActiveShift(onSaved = { settings.haptic(KisSettings.Haptic.SUCCESS); say("המשמרת נשמרה ✓", "ביטול") { viewModel.undoLastAddedEntry() } }) },
                    onCancelLive = { viewModel.cancelActiveShift(it) },
                    onLiveCurrency = { viewModel.updateActiveShiftCurrency(it, liveStart) },
                    onOpen = { detailId = it.id },
                    onPending = {
                        go(1)
                        history.selection = entries.filter { !it.payKnown && it.kind != WorkEntry.KIND_JOB }.map { it.id }.toSet()
                        pendingBulk = history.selection.isNotEmpty()
                    },
                    onAllHistory = { go(1) },
                    onSettings = { go(2) },
                    plans = plans, planActions = planActions,
                    onAllPlans = { history.selection = emptySet(); history.searching = false; history.planned = true; go(1) },
                    unread = unread || update != null, onBell = { bellOpen = true },
                    onRecap = { storyScope = it },
                    onAging = { g ->
                        history.selection = emptySet(); history.searching = false; history.query = ""; history.planned = false
                        history.showFilter = HistoryFilter(period = Period.RANGE, from = EntryDraft.startOfDay(g.from), to = EntryDraft.startOfDay(g.to),
                            pay = PayFilter.UNPAID, category = g.category, currency = g.currency)
                        go(1)
                    })
                1 -> KisHistory(history, pager.currentPage == 1, entries, categories, viewModel, navHeight, onOpen = { detailId = it.id }, onDeleted = onDeleted, onMessage = { say(it) },
                    plans = plans, planActions = planActions)
                else -> Box(Modifier.onFocusChanged { settingsHasFocus = it.hasFocus }) {
                    KisSettingsPage(viewModel, categories, onClose = { go(0) }, onReplayTour = onReplayTour, onSignIn = onSignIn, bottomInset = navHeight,
                        onRecaps = { recapsOpen = true }, openSection = settingsSection, onSectionOpened = { settingsSection = null })
                }
            }
        }
        // Floating pill navigation; hidden while choosing shifts (the selection bar takes its place).
        AnimatedVisibility(!history.selecting || pager.currentPage != 1, modifier = Modifier.align(Alignment.BottomCenter),
            enter = fadeIn(tween(140)) + slideInVertically { it / 2 }, exit = fadeOut(tween(140)) + slideOutVertically { it / 2 }) {
            // Measured outside the system-bar padding: lists and messages must clear the pill on 3-button navigation too.
            Box(Modifier.onSizeChanged { navHeight = with(density) { it.height.toDp() } + 8.dp }.navigationBarsPadding().padding(bottom = 14.dp)) {
                // The navigation keeps its shape with very large system fonts (labels cap at 1.3×), so "+" never disappears.
                val d = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides androidx.compose.ui.unit.Density(d.density, d.fontScale.coerceAtMost(1.3f))) {
                    PillNav(pager.currentPage, onPage = { go(it) }, onSettings = { go(2) }, onAdd = { openNew() })
                }
            }
        }
        message?.let { m ->
            // Above the selection bar while choosing shifts, so it never covers its buttons.
            val above = if (history.selecting && pager.currentPage == 1) history.barHeight + 8.dp else navHeight
            Row(Modifier.align(Alignment.BottomCenter).padding(bottom = above, start = 16.dp, end = 16.dp)
                .clip(RoundedCornerShape(KisRadius.pill)).background(c.bar.copy(alpha = 1f))
                .border(1.dp, if (m.kind == KisMessage.Kind.ERROR) c.danger.copy(alpha = 0.55f) else c.line, RoundedCornerShape(KisRadius.pill))
                .padding(start = 12.dp, end = 6.dp).heightIn(min = 48.dp)
                .semantics { liveRegion = if (m.kind == KisMessage.Kind.ERROR) androidx.compose.ui.semantics.LiveRegionMode.Assertive else androidx.compose.ui.semantics.LiveRegionMode.Polite }.testTag("kis_message"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val sign = when (m.kind) { KisMessage.Kind.OK -> "✓"; KisMessage.Kind.UNDO -> "↺"; KisMessage.Kind.ERROR -> "!"; else -> null }
                if (sign != null) Box(Modifier.size(26.dp).clip(CircleShape).background(when (m.kind) { KisMessage.Kind.OK -> c.paid; KisMessage.Kind.ERROR -> c.danger; else -> c.onBar.copy(alpha = 0.18f) })
                    .clearAndSetSemantics { }.testTag("kis_message_sign"), contentAlignment = Alignment.Center) {
                    Text(sign, style = KisType.label, color = when (m.kind) { KisMessage.Kind.OK -> c.onPaid; KisMessage.Kind.ERROR -> c.onDanger; else -> c.onBar })
                }
                Text(m.shown, style = KisType.label.copy(fontWeight = FontWeight.Medium), color = c.onBar, modifier = Modifier.weight(1f, fill = false).padding(vertical = 10.dp))
                if (m.action != null) Text(m.action, style = KisType.label, color = c.barAction,
                    modifier = Modifier.clip(RoundedCornerShape(99.dp)).kisClick { m.onAction?.invoke(); message = null }.testTag("kis_message_action").padding(horizontal = 12.dp, vertical = 10.dp))
                else Spacer(Modifier.width(12.dp))
            }
        }
        AnimatedVisibility(editorJson != null, enter = slideInVertically(tween(320)) { it / 6 } + fadeIn(tween(200)), exit = fadeOut(tween(160))) {
            val json = editorJson
            if (json != null) {
                val base = editorBaseId?.let { id -> entries.firstOrNull { it.id == id } }
                if (editorBaseId == null || base != null) key(json.hashCode(), editorBaseId) {
                    val page = @Composable {
                        KisEditorPage(viewModel, EntryDraft.fromJson(json), base, categories, entries, workers,
                            onClose = { editorJson = null; editorBaseId = null },
                            onSaved = { text, undo ->
                                // Return to the edited shift by ID; the observed entries supply its saved facts.
                                detailId = editorBaseId
                                if (undo != null) say(text, "ביטול", undo) else say(text)
                            },
                            onDeleted = onDeleted, startInAi = editorAi)
                    }
                    // Editing is the same page as adding, shown as a framed pop-up over the app so it is clearly an edit.
                    // Neither way can a tap or swipe reach the pages behind the editor.
                    if (base == null) Box(Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { } }) { page() }
                    else Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f))
                        .pointerInput(Unit) { detectTapGestures { } } // the app behind is not touchable while editing
                        .systemBarsPadding().padding(horizontal = 10.dp, vertical = 10.dp)) {
                        val frame = RoundedCornerShape(24.dp)
                        Box(Modifier.fillMaxSize().clip(frame).border(2.dp, if (c.dark) Color.White.copy(alpha = 0.85f) else c.surface, frame).testTag("edit_frame")) { page() }
                    }
                }
            }
        }
        // The story covers the whole app (drawn here, in the app's own screen, not in a separate window).
        storyScope?.let { sc ->
            // Watched: the bell no longer marks its summary as new.
            LaunchedEffect(sc) { viewModel.planSettings.markOpened(sc); unread = viewModel.planSettings.unread }
            KisStory(sc, entries, categories, onClose = { storyScope = null }, onMessage = { say(it) }, seed = viewModel.planSettings.voiceSeed)
        }
    }

    detailId?.takeIf { editorJson == null }?.let { id -> entries.firstOrNull { it.id == id } }?.let { e ->
        ShiftDetailSheet(e, categories, viewModel, onDismiss = { detailId = null }, onEdit = { openEdit(it) }, onDeleted = onDeleted, onMessage = { say(it) })
    }
    if (pendingBulk && history.selecting) {
        RateCompletionSheet(entries.filter { it.id in history.selection }, viewModel, onDismiss = { pendingBulk = false }) { n ->
            pendingBulk = false; history.selection = emptySet()
            settings.haptic(KisSettings.Haptic.SUCCESS)
            say(if (n == 1) "תעריף הושלם למשמרת אחת ✓" else "תעריף הושלם ל-$n משמרות ✓")
        }
    }
    if (bellOpen) NotificationsSheet(viewModel, onMonth = { bellOpen = false; unread = viewModel.planSettings.unread; history.planned = false; history.showMonth = it; go(1) },
        onSettings = { bellOpen = false; unread = viewModel.planSettings.unread; settingsSection = "התראות"; go(2) }, onDismiss = { bellOpen = false; unread = viewModel.planSettings.unread }, update = update,
        onUpdate = { bellOpen = false; unread = viewModel.planSettings.unread; updateSheet = it },
        onStory = { bellOpen = false; storyScope = it }, onAi = { bellOpen = false; unread = viewModel.planSettings.unread; aiExplain = true })
    if (aiExplain) AssistantsSheet(viewModel, explain = true) { aiExplain = false }
    if (recapsOpen) RecapArchiveSheet(entries, onStory = { recapsOpen = false; storyScope = it }, onDismiss = { recapsOpen = false })
    updateSheet?.let { r -> UpdateSheet(r, onDismiss = { updateSheet = null; updateSheetOpen = false }) }
    hoursFor?.let { key -> plans.firstOrNull { it.key == key } }?.let { o ->
        PlanHoursSheet(o, onDismiss = { hoursFor = null }) { start, end, fromNowOn ->
            hoursFor = null
            viewModel.editOccurrence(o, start, end, fromNowOn)
            say(if (fromNowOn) "השעות עודכנו מעכשיו והלאה ✓" else "השעות עודכנו ליום הזה ✓")
        }
    }
    if (startLive) StartLiveSheet(categories, defaultCategory, viewModel::categoryCurrency, onDismiss = { startLive = false }) { cat, rate, currency ->
        startLive = false
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            notifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        viewModel.startActiveShift(cat, rate, currency)
    }
}

@Composable
internal fun PillNav(page: Int, onPage: (Int) -> Unit, onSettings: () -> Unit, onAdd: () -> Unit) {
    val c = Kis.colors
    val shape = RoundedCornerShape(99.dp)
    // A cover screen (280–344dp) keeps every word whole: the items' side padding shrinks with the screen, as on the web
    // (clamp(8px, 3vw, 16px)), instead of cutting "היסטוריה".
    val side = (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp * 0.03f).coerceIn(8f, 16f).dp
    Row(Modifier.shadow(if (c.dark) 18.dp else 14.dp, shape, ambientColor = Color.Black.copy(alpha = if (c.dark) 1f else 0.3f), spotColor = Color.Black.copy(alpha = if (c.dark) 1f else 0.3f))
        .clip(shape).background(c.nav).border(1.dp, if (c.dark) c.line else c.surface, shape)
        .padding(6.dp).testTag("bottom_navigation"), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        @Composable fun item(label: String, on: Boolean, tag: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
            Box(modifier.heightIn(min = 48.dp).clip(shape).background(if (on) c.navOn else Color.Transparent).kisClick(role = Role.Tab, onClick = onClick)
                .semantics { selected = on }.testTag(tag).padding(horizontal = side), contentAlignment = Alignment.Center) {
                Text(label, style = KisType.label, color = if (on) c.navOnInk else c.navInk, maxLines = 1, softWrap = false)
            }
        }
        item("בית", page == 0, "tab_0") { onPage(0) }
        item("היסטוריה", page == 1, "tab_1", Modifier.coachTarget(CoachTarget.HISTORY)) { onPage(1) }
        item("הגדרות", page == 2, "settings_button") { onSettings() }
        Box(Modifier.size(48.dp).clip(CircleShape).background(c.accent).kisClick(onClick = onAdd).testTag("add_entry_button")
            .semantics { this.contentDescription = "משמרת חדשה" }, contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.Add, null, tint = c.accentInk, modifier = Modifier.size(28.dp))
        }
    }
}
