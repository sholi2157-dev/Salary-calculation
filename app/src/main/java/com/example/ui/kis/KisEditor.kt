package com.example.ui.kis

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.WorkCategory
import com.example.data.WorkEntry
import com.example.data.WorkerDirectory
import com.example.ui.CoachTarget
import com.example.ui.WorkViewModel
import com.example.ui.coachTarget
import java.util.Calendar

/** Fields typed with the phone's own keyboard into the page's values (see [KeySink]). */
enum class KeyTarget { START, END, HOURS, RATE, BONUS, PASS, AMOUNT, BREAK }

private val DraftSaver = Saver<EntryDraft, String>(save = { it.toJson() }, restore = { EntryDraft.fromJson(it) })

/**
 * Add / edit page. Adding is coloured by the workplace; editing is ink, shows "before", and only
 * saves when something changed. Times and amounts are typed with the phone's own keyboard; a time is edited in place,
 * digit by digit, on the big clock at the top.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
fun KisEditorPage(
    viewModel: WorkViewModel,
    initial: EntryDraft,
    base: WorkEntry?,
    categories: List<WorkCategory>,
    history: List<WorkEntry>,
    workersDirectory: List<WorkerDirectory>,
    onClose: () -> Unit,
    onSaved: (String, (() -> Unit)?) -> Unit,
    onDeleted: (List<WorkEntry>) -> Unit,
    startInAi: Boolean = false,
    /** False inside the guided tour: the tour owns Back. */
    interactive: Boolean = true,
) {
    val c = Kis.colors
    var refused by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(refused) { if (refused != null) { kotlinx.coroutines.delay(2500); refused = null } }
    val settings = Kis.settings
    val context = LocalContext.current
    val focus = LocalFocusManager.current
    var d by rememberSaveable(stateSaver = DraftSaver) { mutableStateOf(initial) }
    val original = remember(initial) { initial.toJson() }
    var target by rememberSaveable { mutableStateOf(if (initial.mode == EntryMode.JOB) KeyTarget.AMOUNT else if (initial.mode == EntryMode.HOURS) KeyTarget.HOURS else KeyTarget.START) }
    var buf by rememberSaveable { mutableStateOf("") }
    // Time fields are edited digit by digit: [buf] holds the four digits ("·" = not set yet) and [cursor] the one the next key writes.
    // [fresh]: the time was opened as a whole (not on one digit), so the first key starts it over.
    var digitsDirty by rememberSaveable { mutableStateOf(false) }
    var cursor by rememberSaveable { mutableIntStateOf(0) }
    var fresh by rememberSaveable { mutableStateOf(false) }
    // [pad]: a value is being typed with the phone's keyboard (the hidden [KeySink] has focus).
    var pad by remember { mutableStateOf(false) }
    var sinkFocused by remember { mutableStateOf(false) }
    var sinkSeen by remember { mutableStateOf(false) }
    var focusAsk by remember { mutableIntStateOf(0) }
    // The extras row has four buttons: the rate, "+" (bonus, money passed on, a break), a note, another date.
    var showNote by rememberSaveable { mutableStateOf(initial.notes.isNotBlank() && initial.mode != EntryMode.JOB) }
    var showBreak by rememberSaveable { mutableStateOf(initial.breakMin > 0) }
    var plusOpen by rememberSaveable { mutableStateOf(false) }
    var confirmLeave by rememberSaveable { mutableStateOf(false) }
    var confirmDelete by rememberSaveable { mutableStateOf(false) }
    var addingPlace by rememberSaveable { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var aiMode by rememberSaveable { mutableStateOf(startInAi && !initial.editing) }
    // "חוזרת כל שבוע" (stage C): a new clock shift can become a weekly plan.
    var repeat by rememberSaveable { mutableStateOf(false) }
    var repeatSheet by rememberSaveable { mutableStateOf(false) }
    // Owner 2026-11-27: the same shift on several days. The extra days besides d.day, as "millis,millis".
    var moreDays by rememberSaveable { mutableStateOf("") }
    var daysSheet by rememberSaveable { mutableStateOf(false) }
    var repeatDays by rememberSaveable { mutableStateOf(weekdayOf(initial.day).toString()) }
    var repeatUntil by rememberSaveable { mutableStateOf(isoDayPlus(initial.day, 56)) }
    val repeatSet = repeatDays.split(",").mapNotNull { it.toIntOrNull() }.toSet()
    // A new date is always one of the plan's days, and the plan never ends before it starts.
    LaunchedEffect(d.day) {
        repeatDays = (repeatSet + weekdayOf(d.day)).sorted().joinToString(",")
        val from = com.example.domain.V2Plan.dateOf(d.day)
        if (repeatUntil < from) repeatUntil = isoDayPlus(d.day, 56)
    }
    val repeatPreview = if (repeatOn(d, repeat)) remember(repeatDays, repeatUntil, d.day, d.start, d.end, history) {
        viewModel.planPreview(repeatSet, com.example.domain.V2Plan.dateOf(d.day), repeatUntil, d.start!!, d.end)
    } else null
    val changed = d.toJson() != original
    val check = d.check()
    val workplace = workplaceOf(d.category, categories)
    // A calm page like the rest of the app; the workplace colour marks the chosen place, the worked span on the ruler and
    // the value being typed (and, in light mode, the page's glow). Adding and editing look the same; an edit is told apart
    // by its frame (KisApp).
    val topBg = c.surface
    val onTop = c.ink
    val accent by animateColorAsState(workplace.accent(c.dark), tween(250), label = "accent")

    fun isTime(t: KeyTarget) = t == KeyTarget.START || t == KeyTarget.END
    fun isDuration(t: KeyTarget) = t == KeyTarget.HOURS
    fun isDigits(t: KeyTarget) = isTime(t) || isDuration(t)
    fun timeOf(t: KeyTarget) = if (t == KeyTarget.START) d.start else d.end
    fun fieldDigits(t: KeyTarget) = if (isDuration(t)) DurationInput.digits(d.hours) else timeDigits(timeOf(t))
    fun setTime(t: KeyTarget, v: String) { d = if (t == KeyTarget.START) d.copy(start = v) else d.copy(end = v) }
    fun commitBuf(): Boolean {
        if (buf.isEmpty()) return true
        if (isDigits(target) && buf.any { it != '·' } && (!isDuration(target) || digitsDirty)) {
            val h = if (isDuration(target)) DurationInput.parseDigits(buf) else parseTime(buf)
            if (h == null) { com.example.ui.kis.KisNotices.post(if (isDuration(target)) "משך לא תקין" else "שעה לא תקינה"); buf = fieldDigits(target); fresh = true; return false }
            if (isDuration(target)) d = d.copy(hours = h) else setTime(target, h)
        }
        buf = ""; digitsDirty = false
        return true
    }
    /**
     * Starts typing [t] with the phone's keyboard. For a time, [at] is the digit (0–1 hours, 2–3 minutes) the next key
     * replaces; null opens the whole time, so typing starts it over (an empty time always starts over).
     */
    fun open(t: KeyTarget, at: Int? = null) {
        if (!commitBuf()) return
        target = t; pad = true; digitsDirty = false
        buf = if (isDigits(t)) fieldDigits(t) else ""
        fresh = isDigits(t) && (at == null || buf.all { it == '·' })
        cursor = if (fresh) 0 else at ?: 0
        focusAsk++
    }
    /** Ends typing: keeps what was typed and closes the keyboard. */
    fun done() {
        if (!commitBuf()) return
        pad = false; fresh = false
        focus.clearFocus()
    }
    fun numberValue(t: KeyTarget) = when (t) { KeyTarget.HOURS -> DurationInput.display(d.hours); KeyTarget.RATE -> d.rate; KeyTarget.BONUS -> d.bonus; KeyTarget.PASS -> d.passThrough; KeyTarget.AMOUNT -> d.amount; KeyTarget.BREAK -> if (d.breakMin > 0) d.breakMin.toString() else ""; else -> "" }
    fun setNumber(t: KeyTarget, v: String) {
        d = when (t) {
            KeyTarget.HOURS -> d.copy(hours = DurationInput.edit(v)); KeyTarget.RATE -> d.copy(rate = v, rateUnknown = false); KeyTarget.BONUS -> d.copy(bonus = v); KeyTarget.PASS -> d.copy(passThrough = v)
            KeyTarget.AMOUNT -> d.copy(amount = v, amountUnknown = false); KeyTarget.BREAK -> d.copy(breakMin = v.toIntOrNull()?.coerceIn(0, 600) ?: 0); else -> d
        }
    }
    fun key(k: String) {
        if (isDigits(target)) {
            if (buf.length != 4) buf = fieldDigits(target)
            if (fresh) {
                // The whole time was selected: a digit starts it over, a delete takes back its last digit.
                fresh = false
                if (k == "⌫") cursor = 4 else { buf = "····"; cursor = 0 }
            }
            // A refused digit is said, not silently dropped (audit M-06): 25:00 does not quietly become 20:00.
            val (next, at) = typeTimeOrNull(buf, cursor, k, if (isDuration(target)) 24 else 23) ?: run {
                settings.haptic(KisSettings.Haptic.WARN); refused = if (isDuration(target)) "אפשר עד 24 שעות" else "אין שעה כזאת. אפשר עד 23:59"; return }
            digitsDirty = true
            buf = next; cursor = at
            // Every complete, valid value shows at once (total, ruler). A full time stays on its last digit: more keys
            // only change that digit, they never jump to the other time.
            if (buf.none { it == '·' }) (if (isDuration(target)) DurationInput.parseDigits(buf) else parseTime(buf))?.let { if (isDuration(target)) d = d.copy(hours = it) else setTime(target, it) }
            return
        }
        if (k == "⌫") {
            // Backspace edits the shown value; it never silently wipes a saved value in one tap.
            buf = (if (buf.isEmpty()) numberValue(target) else buf).dropLast(1)
            setNumber(target, buf)
            return
        }
        if (k == "." && ((buf.contains('.') || buf.contains(':')) || target == KeyTarget.BREAK)) return
        // A first "." means "0." (so ".5" is half, never an empty value).
        buf = (buf.ifEmpty { if (k == ".") "0" else "" } + k).take(7)
        setNumber(target, buf)
    }
    /** How [t] is being typed, for the clock and hours displays: null when it is not. */
    fun edit(t: KeyTarget): DigitEdit? = if (pad && target == t && isDigits(t)) DigitEdit(fresh, cursor.coerceAtMost(3)) else null
    fun shown(t: KeyTarget): String {
        if (pad && target == t && buf.isNotEmpty()) {
            return if (isDigits(t)) buf.take(2) + ":" + buf.drop(2) else buf
        }
        return when (t) { KeyTarget.START -> d.start ?: "--:--"; KeyTarget.END -> d.end; else -> numberValue(t) }
    }
    fun close() {
        commitBuf()
        if (changed && !saving) confirmLeave = true else onClose()
    }
    fun save() {
        if (saving || !commitBuf()) return
        val now = d.check()
        if (!now.canSave) { settings.haptic(KisSettings.Haptic.WARN); return }
        if (d.editing && !changed && extraDays(moreDays, d.day).isEmpty()) return
        saving = true
        if (repeatOn(d, repeat)) {
            if (repeatPreview?.created.isNullOrEmpty()) { saving = false; return }
            viewModel.createSeries(d.category, repeatSet, com.example.domain.V2Plan.dateOf(d.day), repeatUntil, d.start!!, d.end, d.rateValue(), d.currency, onFailed = { saving = false }) { created, recorded ->
                settings.haptic(KisSettings.Haptic.SUCCESS)
                onSaved(buildString {
                    append(if (created == 1) "נוצרה משמרת קבועה אחת" else "נוצרו $created משמרות קבועות")
                    if (recorded.isNotEmpty()) append(" · ${recorded.size} שכבר עברו נרשמו")
                }, null)
                onClose()
            }
            return
        }
        val more = extraDays(moreDays, d.day)
        if (!d.editing && more.isNotEmpty()) {
            val entries = (more + d.day).sorted().map { day -> d.copy(day = day).toEntry(null) }
            viewModel.saveNewEntries(entries, onSaved = { n ->
                settings.haptic(KisSettings.Haptic.SUCCESS)
                onSaved("נשמרו $n משמרות ✓") { viewModel.undoLastAddedEntry() }
                onClose()
            }, onFailed = { saving = false; settings.haptic(KisSettings.Haptic.WARN) })
            return
        }
        val entry = d.toEntry(base)
        if (d.editing && base != null) {
            // Owner 2026-11-29: an edit can also pick more days; this shift keeps its edit and a copy is added on each extra day.
            viewModel.saveEditedEntry(base.id, entry, onSaved = {
                if (more.isEmpty()) { settings.haptic(KisSettings.Haptic.SUCCESS); onSaved("השינויים נשמרו", null); onClose(); return@saveEditedEntry }
                viewModel.saveNewEntries(more.sorted().map { day -> d.copy(day = day).toEntry(null) }, onSaved = { n ->
                    settings.haptic(KisSettings.Haptic.SUCCESS)
                    onSaved(if (n == 1) "נשמר, ונוספה עוד משמרת אחת ✓" else "נשמר, ונוספו עוד $n משמרות ✓") { viewModel.undoLastAddedEntry() }
                    onClose()
                }, onFailed = { saving = false; settings.haptic(KisSettings.Haptic.WARN) })
            }, onFailed = { saving = false })
        } else {
            viewModel.saveNewEntry(entry, onSaved = {
                settings.haptic(KisSettings.Haptic.SUCCESS)
                onSaved(if (entry.payKnown) "נשמר ✓" else "נשמר · ${if (entry.kind == WorkEntry.KIND_JOB) "הסכום" else "התעריף"} חסר, אפשר להשלים אחר כך") { viewModel.undoLastAddedEntry() }
                onClose()
            }, onFailed = { saving = false; settings.haptic(KisSettings.Haptic.WARN) })
        }
    }

    BackHandler(enabled = interactive) {
        when {
            confirmLeave -> confirmLeave = false
            pad -> done()
            aiMode && !d.editing -> aiMode = false
            else -> close()
        }
    }

    // Status-bar icons follow the page (light icons over the dim frame of an edit).
    val view = androidx.compose.ui.platform.LocalView.current
    val lightBar = base == null && !c.dark
    DisposableEffect(lightBar) {
        val activity = generateSequence(view.context) { (it as? android.content.ContextWrapper)?.baseContext }.filterIsInstance<android.app.Activity>().firstOrNull()
        val controller = activity?.window?.let { androidx.core.view.WindowCompat.getInsetsController(it, view) }
        val previous = controller?.isAppearanceLightStatusBars
        controller?.isAppearanceLightStatusBars = lightBar
        onDispose { if (previous != null) controller.isAppearanceLightStatusBars = previous }
    }
    // The keyboard's real height, not isImeVisible (which reads true before any insets arrive).
    val imeOpen = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    // Typing a value: the hidden field takes the keyboard. Focus moving to a text field (note, worker) ends it,
    // and so does closing the keyboard (Back, or its own close key) once it has been open.
    LaunchedEffect(sinkFocused) { if (sinkFocused) sinkSeen = true else if (pad && sinkSeen) { commitBuf(); pad = false; fresh = false } }
    LaunchedEffect(pad) { if (!pad) sinkSeen = false }
    var imeSeen by remember { mutableStateOf(false) }
    LaunchedEffect(imeOpen, pad) {
        if (!pad) imeSeen = false else if (imeOpen) imeSeen = true else if (imeSeen) done()
    }
    val frame = RoundedCornerShape(24.dp)
    Box(Modifier.fillMaxSize().background(c.bg).then(if (d.team) Modifier.border(2.5.dp, accent, frame).testTag("team_frame") else Modifier)) {
    // Light: the page glows in the chosen place's colour, so the screen keeps to one colour (the place, its span on the
    // ruler, the digit being typed) instead of the app's purple meeting a place's pink or green.
    KisGlow(Modifier.fillMaxSize(), if (c.dark) null else accent)
    if (!aiMode) KeySink(target, focusAsk, pad, onFocus = { sinkFocused = it }, onKey = ::key,
        onNext = { open(KeyTarget.END) }, onDone = ::done)
    // Owner 2026-11-26: the whole page scrolls as one (no half that stays stuck), only the title row and the save bar stay.
    // Nothing folds away when the system keyboard opens, so the page does not jump under the finger.
    val pageScroll = rememberScrollState()
    val extrasInView = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
    // Typing a time, duration or amount: the clock goes to the top so it stays above the keyboard. Typing the rate,
    // a bonus, expenses or a break: that row is brought into view once the keyboard is up.
    LaunchedEffect(pad, target, imeOpen) {
        if (!pad) return@LaunchedEffect
        if (target in setOf(KeyTarget.START, KeyTarget.END, KeyTarget.HOURS, KeyTarget.AMOUNT)) pageScroll.animateScrollTo(0)
        else { kotlinx.coroutines.delay(60); extrasInView.bringIntoView() }
    }
    Column(Modifier.fillMaxSize().imePadding().testTag(if (d.editing) "edit_page" else "add_page").semantics { contentDescription = if (d.editing) "עריכת משמרת" else "משמרת חדשה" }) {
        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 10.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                TopPill(if (d.editing) "סגירה" else "ביטול", onTop, tag = "editor_close") { close() }
                Text(when { d.editing && d.team -> "עריכת משמרת קבוצתית"; d.editing -> "עריכת משמרת"; d.team -> "משמרת קבוצתית"; else -> "משמרת חדשה" }, Modifier.weight(1f).semantics { heading() },
                    color = if (d.team) accent else onTop, style = KisType.label.copy(fontSize = 16.sp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                if (d.editing) TopPill("מחיקה", onTop, tag = "editor_delete") { confirmDelete = true }
                // A shift is the user's own unless "קבוצה" is on: then the same tabs come with the people who worked.
                else TopPill("קבוצה", onTop, icon = Icons.Outlined.Groups, tag = "editor_team", on = if (d.team) accent else null, onInk = workplace.accentInk(c.dark)) {
                    commitBuf(); pad = false
                    d = d.withTeam(!d.team)
                    if (!aiMode) target = when (d.tab) { EntryMode.JOB -> KeyTarget.AMOUNT; EntryMode.HOURS -> KeyTarget.HOURS; else -> KeyTarget.START }
                }
        }
        if (aiMode) Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 12.dp)) {
            ModeTabs(null, onTop, c.bg, ai = !d.editing, onAi = {}) { m -> aiMode = false; d = d.withTab(m)
                target = when (m) { EntryMode.JOB -> KeyTarget.AMOUNT; EntryMode.HOURS -> KeyTarget.HOURS; else -> KeyTarget.START } }
        }
        if (aiMode) {
            KisAiEntry(viewModel, categories, Modifier.weight(1f), team = d.team, onSaved = { n ->
                settings.haptic(KisSettings.Haptic.SUCCESS)
                onSaved(if (n == 1) "המשמרת נשמרה ✓" else "$n משמרות נשמרו ✓") { viewModel.undoLastAddedEntry() }
                onClose()
            })
            return@Column
        }
        Column(Modifier.weight(1f).verticalScroll(pageScroll).testTag("editor_scroll").padding(horizontal = 16.dp).padding(top = 4.dp, bottom = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!pad && d.editing && base != null) WasBanner(base, changed, onTop)
            ModeTabs(d.tab, onTop, c.bg, ai = !d.editing, onAi = { commitBuf(); pad = false; aiMode = true }) { m ->
                if (pad) done()
                if (pad) return@ModeTabs
                d = d.withTab(m)
                target = when (m) { EntryMode.JOB -> KeyTarget.AMOUNT; EntryMode.HOURS -> KeyTarget.HOURS; else -> KeyTarget.START }
            }
            run {
                run {
                    // While a time is typed with the keyboard open, the places fold away so the clock stays above the keyboard.
                    if (!(pad && imeOpen)) CategoryChips(categories, d.category, onTop, topBg, accent, workplace.accentInk(c.dark), onPick = { cat -> if (commitBuf()) d = d.withCategory(cat, viewModel::categoryCurrency) }, onAdd = { if (pad) done(); addingPlace = true })
                    when {
                        d.mode == EntryMode.JOB -> JobAmount(d, shown(KeyTarget.AMOUNT), pad && target == KeyTarget.AMOUNT, onTop, accent,
                            onOpen = { open(KeyTarget.AMOUNT) }, onUnknown = { if (pad) { buf = ""; done() }; d = d.copy(amountUnknown = true, amount = "") }, onKnown = { d = d.copy(amountUnknown = false); open(KeyTarget.AMOUNT) },
                            hoursLabel = shown(KeyTarget.HOURS), onHours = { open(KeyTarget.HOURS) })
                        d.mode == EntryMode.HOURS || d.groupByHours -> HoursDisplay(shown(KeyTarget.HOURS), edit(KeyTarget.HOURS), onTop, accent,
                            onOpen = { at -> open(KeyTarget.HOURS, at) }, onQuick = { h -> d = d.copy(hours = h.toString()); if (pad && target == KeyTarget.HOURS) { buf = fieldDigits(target); fresh = true; digitsDirty = false } },
                            onUseClock = null)
                        else -> Column(Modifier.fillMaxWidth().testTag("clock_card"), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            // Design option 1 (owner 2026-11-26): start and end side by side, one split −15|+15 under each
                            // time, then the ruler. No frame or lighter panel around them (owner, same day): one background.
                            Box(Modifier.coachTarget(CoachTarget.FIELDS)) {
                                ClockDisplay(shown(KeyTarget.START), shown(KeyTarget.END), d.start == null && !(pad && target == KeyTarget.START && buf.any { it != '·' }),
                                    target, edit(KeyTarget.START), edit(KeyTarget.END), onTop, accent, onOpen = ::open,
                                    // The ±15 buttons fold away with the ruler while typing (so it fits a 360dp phone above the keyboard).
                                    onNudge = if (pad) null else { t, n -> timeOf(t)?.let { setTime(t, nudge(it, n)) } })
                            }
                            // While typing, the ruler and nudges fold away, so the clock stays in view above the keyboard.
                            if (!pad) TimeRuler(d.start, d.end, if (target == KeyTarget.START && d.start != null) TimeHandle.START else TimeHandle.END, onTop, topBg, accent = accent,
                                onChange = { h, v -> buf = ""; d = if (h == TimeHandle.START) d.copy(start = v) else d.copy(end = v) },
                                onSelect = { h -> target = if (h == TimeHandle.START) KeyTarget.START else KeyTarget.END; buf = "" })
                        }
                    }
                }
                // On an edit, show exactly what will be stored (an untouched imported amount stays as it is).
                val shownTotal = if (base != null && check.canSave) com.example.data.WorkPay.pay(com.example.data.WorkEntryEdits.apply(base, d.toEntry(base))) else check.total
                MetaLine(d, check.copy(total = shownTotal), onTop, topBg)
            }
            if (d.mode == EntryMode.JOB) JobNote(d.notes, history) { d = d.copy(notes = it) }
            DayStrip(d.day, extraDays(moreDays, d.day)) { d = d.copy(day = it); moreDays = "" }
            // Owner 2026-11-26: date, rate and "+" share one row. Another date is a small calendar button (the chosen
            // date shows on it only when it is outside the week above); the currency stays at the row's end.
            // Owner 2026-11-26 (later): "חוזרת כל שבוע" is a square with a repeat icon on the same row, the currency one square that
            // switches ₪/$, and the rate is never cut (the row wraps on a very narrow screen instead).
            val canRepeat = !d.editing && d.mode == EntryMode.CLOCK && d.start != null && moreDays.isEmpty()
            Box(Modifier.fillMaxWidth().bringIntoViewRequester(extrasInView).testTag("editor_extras")) { // Owner 2026-11-26: the squares share the whole row (the rate keeps its own width, so it is never cut).
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                val otherDay = !isWithinWeek(d.day)
                val dayCount = 1 + extraDays(moreDays, d.day).size
                KisChip(when { dayCount > 1 -> "$dayCount ימים"; otherDay && com.example.data.HebrewDate.mode == com.example.data.HebrewDate.HEB -> com.example.data.HebrewDate.day(d.day); otherDay -> Calendar.getInstance().apply { timeInMillis = d.day }.let { "${it.get(Calendar.DAY_OF_MONTH)}.${it.get(Calendar.MONTH) + 1}" }; else -> "" },
                    selected = dayCount > 1, leading = Icons.Outlined.CalendarMonth, tag = "editor_other_date", padX = 10.dp,
                    modifier = Modifier.weight(if (dayCount > 1) 1.6f else 1f).semantics { contentDescription = when { dayCount > 1 -> "$dayCount ימים נבחרו"; otherDay -> "תאריך: ${dayLabelLong(d.day)}"; else -> "בחירת יום או כמה ימים" } }, onClick = {
                    if (pad) done()
                    daysSheet = true
                })
                if (d.mode != EntryMode.JOB) {
                    if (d.rateUnknown) KisChip("תעריף חסר", warn = true, tag = "editor_rate_known", padX = 10.dp, onClick = { d = d.copy(rateUnknown = false); open(KeyTarget.RATE) })
                    else KisChip("${d.currency}${shown(KeyTarget.RATE).ifEmpty { "?" }} לשעה", selected = pad && target == KeyTarget.RATE, tag = "editor_rate", padX = 10.dp, onClick = { open(KeyTarget.RATE) })
                }
                KisChip("+", selected = plusOpen, tag = "editor_plus", padX = 10.dp, modifier = Modifier.weight(1f).semantics { contentDescription = "הוספה: בונוס, החזר הוצאות, הפסקה או הערה" },
                    onClick = { if (pad) done(); plusOpen = !plusOpen })
                if (canRepeat) KisChip("", selected = repeat, leading = Icons.Outlined.Repeat, tag = "editor_repeat", padX = 10.dp,
                    modifier = Modifier.weight(1f).semantics { contentDescription = if (repeat) "חוזרת כל שבוע: פועל" else "חוזרת כל שבוע" }, onClick = { if (pad) done(); repeatSheet = true })
                val other = if (d.currency == "₪") "$" else "₪"
                KisChip(d.currency, tag = "editor_currency", padX = 10.dp, modifier = Modifier.weight(1f).semantics { contentDescription = "מטבע: ${if (d.currency == "₪") "שקל" else "דולר"}. לחיצה מחליפה ל${if (other == "₪") "שקל" else "דולר"}" },
                    onClick = { d = d.copy(currency = other) })
            } }
            // "לא יודע" belongs to the rate: it shows while the rate is typed, not as a button of its own.
            if (d.mode != EntryMode.JOB && pad && target == KeyTarget.RATE) KisChip("לא יודע את התעריף", tag = "editor_rate_unknown", onClick = { buf = ""; done(); d = d.copy(rateUnknown = true) })
            // "+": bonus, money passed on, a break or a note. What was added shows as its own chip (a tap edits it).
            if (plusOpen) {
                val canBreak = d.mode != EntryMode.JOB && d.start != null && d.mode != EntryMode.HOURS && !d.groupByHours
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.testTag("plus_block")) {
                    Text("מה להוסיף?", style = KisType.label, color = c.muted)
                    FlowRowCompat {
                        if (d.mode != EntryMode.JOB) KisChip("בונוס", dashed = true, tag = "plus_bonus", onClick = { plusOpen = false; open(KeyTarget.BONUS) })
                        KisChip("החזר הוצאות", dashed = true, tag = "plus_pass", onClick = { plusOpen = false; open(KeyTarget.PASS) })
                        if (canBreak && !showBreak) KisChip("הפסקה", dashed = true, tag = "plus_break", onClick = { plusOpen = false; showBreak = true })
                        if (d.mode != EntryMode.JOB && !showNote) KisChip("הערה", dashed = true, tag = "plus_note", onClick = { plusOpen = false; showNote = true })
                    }
                }
            }
            run {
                val b = shown(KeyTarget.BONUS)
                val p = shown(KeyTarget.PASS)
                val hasBonus = d.mode != EntryMode.JOB && (b.isNotEmpty() && b != "0" || pad && target == KeyTarget.BONUS)
                val hasPass = p.isNotEmpty() && p != "0" || pad && target == KeyTarget.PASS
                if (hasBonus || hasPass) FlowRowCompat {
                    if (hasBonus) KisChip("בונוס ${d.currency}${b.ifEmpty { "0" }}", selected = pad && target == KeyTarget.BONUS, tag = "editor_bonus", onClick = { open(KeyTarget.BONUS) })
                    if (hasPass) KisChip("החזר הוצאות ${d.currency}${p.ifEmpty { "0" }}", selected = pad && target == KeyTarget.PASS, tag = "editor_pass_through", onClick = { open(KeyTarget.PASS) })
                }
            }
            // Bonus and expenses: how the amount is made up, so it is clear what is income and what the employer owes.
            if (d.bonusValue() > 0 && d.mode != EntryMode.JOB && d.mode != EntryMode.GROUP || d.passThroughValue() > 0 || pad && target == KeyTarget.PASS) PayBreakdown(d, check)
            check.warnings.forEach { Notice(it) }
            if (d.mode == EntryMode.GROUP) GroupBlock(d, workersDirectory, onForget = viewModel::forgetWorker) { d = it }
            if (d.mode == EntryMode.JOB && d.team) JobTeamBlock(d, workersDirectory, onForget = viewModel::forgetWorker) { d = it }
            if ((showBreak || showNote) && d.mode != EntryMode.JOB) KisCard(padding = PaddingValues(14.dp), radius = 18.dp) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (showBreak && d.start != null && d.mode != EntryMode.HOURS && !d.groupByHours) Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.testTag("break_block")) {
                        Text("הפסקה", style = KisType.label, color = c.ink)
                        val quick = listOf(0, 15, 30, 45, 60)
                        val custom = d.breakMin !in quick
                        // M-46 (R-33): the break chips wrap onto a second line instead of being cut at the edge.
                        FlowRowCompat {
                            quick.forEach { m ->
                                KisChip(if (m == 0) "ללא" else "$m דק׳", selected = d.breakMin == m && !(pad && target == KeyTarget.BREAK), tag = "break_$m", minHeight = KisMinTouch, onClick = {
                                    if (pad && target == KeyTarget.BREAK) { buf = ""; done() }
                                    d = d.copy(breakMin = m)
                                })
                            }
                            KisChip(if (custom || (pad && target == KeyTarget.BREAK)) "${shown(KeyTarget.BREAK).ifEmpty { "0" }} דק׳" else "אחר", selected = custom || (pad && target == KeyTarget.BREAK),
                                tag = "editor_break", minHeight = KisMinTouch, onClick = { open(KeyTarget.BREAK) })
                        }
                    }
                    if (showNote) KisTextField(d.notes, { d = d.copy(notes = it) }, "הערה", Modifier.fillMaxWidth().testTag("notes_input"), placeholder = "לא חובה", singleLine = false)
                }
            }
            Spacer(Modifier.height(8.dp))
        }
        // ---------------- typing bar or save bar ----------------
        // While a value is typed, a slim bar above the keyboard names it and closes it; the shift is saved from the save bar alone.
        if (pad) TypingBar(label = keyLabel(target, d.currency), value = if (isDigits(target)) null else shown(target),
            typing = buf.isNotEmpty(), next = if (target == KeyTarget.START && d.mode != EntryMode.HOURS && !d.groupByHours) "לשעת הסיום" else null,
            onNext = { open(KeyTarget.END) }, onDone = ::done)
        else SaveBar(check, if (repeatOn(d, repeat)) "יצירת הסדרה" else if (extraDays(moreDays, d.day).isNotEmpty()) "שמירת ${1 + extraDays(moreDays, d.day).size} משמרות" else saveLabel(d, changed),
            check.canSave && (!d.editing || changed || extraDays(moreDays, d.day).isNotEmpty()) && !saving && (!repeatOn(d, repeat) || repeatPreview?.created?.isNotEmpty() == true), ::save, refused)
    }
    }

    // Several days: a month to tap days on; the shift is saved with the same times and details on each one.
    if (daysSheet) KisSheet(onDismiss = { daysSheet = false }, tag = "days_sheet") {
        Text("באילו ימים?", style = KisType.title.copy(fontSize = 20.sp), color = c.ink)
        Text(if (d.editing) "אפשר לבחור יום אחד או כמה. המשמרת הזאת נשארת ביום שלה, ובכל יום נוסף שבוחרים תיווצר עוד משמרת באותן שעות ובאותם פרטים."
            else "אפשר לבחור יום אחד או כמה. המשמרת תישמר באותן שעות ובאותם פרטים בכל יום שבוחרים.", style = KisType.body, color = c.muted,
            modifier = Modifier.testTag("days_explain"))
        val chosen = (extraDays(moreDays, d.day) + d.day)
        MonthPicker(chosen) { day ->
            val next = if (day in chosen) (chosen - day).ifEmpty { chosen } else chosen + day
            // The shift keeps its own day while that day stays chosen (an edit is not moved); otherwise the earliest day.
            val first = if (d.day in next) d.day else next.min()
            d = d.copy(day = first)
            moreDays = (next - first).sorted().joinToString(",")
            if (next.size > 1) repeat = false
        }
        KisButton(if (chosen.size > 1) "סיום · ${chosen.size} ימים" else "סיום", { daysSheet = false }, Modifier.fillMaxWidth().testTag("days_done"))
    }

    // "חוזרת כל שבוע" from its square: a short, friendly explanation, the switch, and then the days and until when.
    if (repeatSheet) KisSheet(onDismiss = { repeatSheet = false }, tag = "repeat_sheet") {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(c.sunk), contentAlignment = Alignment.Center) {
                    Icon(Icons.Outlined.Repeat, null, tint = c.ink, modifier = Modifier.size(22.dp))
                }
                Text("חוזרת כל שבוע", style = KisType.title.copy(fontSize = 20.sp), color = c.ink, modifier = Modifier.weight(1f))
                KisSwitch(repeat, { repeat = it }, Modifier.testTag("repeat_switch"), label = "חוזרת כל שבוע")
            }
            Text("עובד באותן שעות כל שבוע? מגדירים פעם אחת, והמשמרת תופיע מראש ב\"מתוכנן\" ותירשם לבד כשהיא נגמרת. אפשר לבטל בכל רגע.",
                style = KisType.body, color = c.muted, modifier = Modifier.testTag("repeat_explain"))
            if (repeat) {
                RepeatBlock(repeatSet, repeatUntil, repeatPreview, onDays = { set -> repeatDays = set.sorted().joinToString(",") }, onUntil = { repeatUntil = it })
                val left = listOfNotNull("הפסקה".takeIf { d.breakMin > 0 }, "בונוס".takeIf { d.bonusValue() > 0 }, "הערה".takeIf { d.notes.isNotBlank() },
                    "החזר הוצאות".takeIf { d.passThroughValue() > 0 })
                if (left.isNotEmpty()) Text("${if (left.size > 1) left.dropLast(1).joinToString(", ") + " ו" + left.last() else left.single()} לא נשמרים במשמרת קבועה", style = KisType.caption, color = c.muted,
                    modifier = Modifier.testTag("repeat_not_kept"))
            }
            KisButton("סיום", { repeatSheet = false }, Modifier.fillMaxWidth().testTag("repeat_done"))
        }
    }

    if (confirmLeave) KisConfirmSheet(
        title = if (d.editing) "לצאת בלי לשמור את השינויים?" else "לצאת בלי לשמור את המשמרת?",
        onDismiss = { confirmLeave = false },
        confirmText = "לצאת",
        onConfirm = { confirmLeave = false; onClose() },
        cancelText = "להמשיך לערוך",
        danger = false,
        tag = "leave_sheet",
        confirmTag = "leave_confirm")
    if (confirmDelete && base != null) KisConfirmSheet(
        title = "למחוק את המשמרת?",
        onDismiss = { confirmDelete = false },
        confirmText = "מחיקה",
        onConfirm = {
            confirmDelete = false
            settings.haptic(KisSettings.Haptic.WARN)
            viewModel.deleteEntries(listOf(base)) { onDeleted(it); onClose() }
        },
        message = "אפשר לבטל מיד אחרי המחיקה.",
        confirmTag = "editor_delete_confirm",
        confirmHaptic = null)
    if (addingPlace) AddWorkplaceSheet(viewModel, categories, onDismiss = { addingPlace = false }) { name, rate, currency ->
        addingPlace = false
        d = if (d.editing) d.copy(category = name) else d.copy(category = name, rate = KisFormat.hours(rate), rateUnknown = false, currency = currency)
    }
}

private fun repeatOn(d: EntryDraft, repeat: Boolean) = repeat && !d.editing && d.mode == EntryMode.CLOCK && d.start != null

private fun saveLabel(d: EntryDraft, changed: Boolean) = if (d.editing) (if (changed) "שמירת שינויים" else "אין שינויים") else "שמירה"

private fun isWithinWeek(day: Long): Boolean {
    val today = EntryDraft.startOfDay(System.currentTimeMillis())
    return (-3..3).any { offset -> Calendar.getInstance().apply { timeInMillis = today; add(Calendar.DAY_OF_MONTH, offset) }.timeInMillis == day }
}

// ======================================================================= pieces

@Composable
private fun TopPill(text: String, ink: Color, icon: androidx.compose.ui.graphics.vector.ImageVector? = null, tag: String, on: Color? = null, onInk: Color = Color.White, onClick: () -> Unit) {
    val c = Kis.colors
    // [on]: a switch that is on (the group button) is filled with the page's one colour (the chosen place's, as on the ruler).
    val fg = if (on != null) onInk else ink
    Row(Modifier.heightIn(min = KisMinTouch).clip(RoundedCornerShape(99.dp)).background(on ?: if (c.dark) ink.copy(alpha = 0.18f) else c.surface)
        .then(if (c.dark || on != null) Modifier else Modifier.border(1.dp, c.line, RoundedCornerShape(99.dp))).kisClick(onClick = onClick)
        .then(if (on != null) Modifier.semantics { selected = true } else Modifier).testTag(tag).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size(16.dp))
        Text(text, color = fg, style = KisType.label)
    }
}


@Composable
private fun WasBanner(base: WorkEntry, changed: Boolean, ink: Color) {
    val pay = com.example.data.WorkPay.pay(base)
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(ink.copy(alpha = 0.12f)).padding(horizontal = 10.dp, vertical = 6.dp).testTag("was_banner"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (changed) Tag("שונה", color = Workplaces[3].from, ink = Workplaces[3].on)
        Text("לפני: ${dayLabel(base.date)} · ${timeLabel(base)} · ${pay?.let { KisFormat.money(it, base.currency) } ?: com.example.data.WorkPay.missingLabel(base)}",
            color = ink, style = KisType.caption.copy(textDirection = TextDirection.Rtl), maxLines = 2)
    }
}

@Composable
private fun ModeTabs(mode: EntryMode?, ink: Color, bg: Color, ai: Boolean, onAi: () -> Unit, onMode: (EntryMode) -> Unit) {
    val c = Kis.colors
    // Light: a raised white tab on a soft track (no black slab); dark keeps the light tab on the dark track.
    @Composable fun RowScope.tab(label: String, on: Boolean, tag: String, icon: androidx.compose.ui.graphics.vector.ImageVector? = null, onClick: () -> Unit) =
        Row(Modifier.weight(1f).heightIn(min = KisMinTouch)
            .clip(RoundedCornerShape(KisRadius.tag)).kisSelected(on, c, RoundedCornerShape(KisRadius.tag))
            .kisClick(role = Role.Tab, onClick = onClick).semantics { selected = on }.testTag(tag), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)) {
            val fg = if (!on) ink.copy(alpha = if (c.dark) 0.9f else 0.7f) else c.selectedInk
            if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size(15.dp))
            Text(label, color = fg, style = KisType.label)
        }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (c.dark) ink.copy(alpha = 0.16f) else c.sunk).padding(3.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        listOf(EntryMode.CLOCK, EntryMode.HOURS, EntryMode.JOB).forEach { m -> tab(m.label, m == mode, "mode_${m.name.lowercase()}") { onMode(m) } }
        // Describing the shift in words (the user's own Gemini key); not for an edit.
        if (ai) tab("AI", mode == null, "mode_ai", Icons.Outlined.AutoAwesome, onAi)
    }
}

@Composable
private fun CategoryChips(categories: List<WorkCategory>, selected: String, ink: Color, bg: Color, accent: Color, accentInk: Color, onPick: (WorkCategory) -> Unit, onAdd: () -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        // Adding a place comes first, where it is always in reach (the places follow in the user's order).
        Box(Modifier.heightIn(min = KisMinTouch).clip(RoundedCornerShape(99.dp)).border(1.5.dp, ink.copy(alpha = 0.4f), RoundedCornerShape(99.dp))
            .kisClick(onClick = onAdd).testTag("editor_add_place").padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
            Text("+ מקום", color = ink, style = KisType.label)
        }
        categories.forEach { cat ->
            val on = cat.name == selected
            // The chosen place is the one spot that carries its own colour.
            Box(Modifier.heightIn(min = KisMinTouch).clip(RoundedCornerShape(99.dp)).background(if (on) accent else bg.copy(alpha = 0.6f))
                .border(1.5.dp, if (on) accent else ink.copy(alpha = 0.25f), RoundedCornerShape(99.dp))
                .kisClick { onPick(cat) }.semantics { this.selected = on }.testTag("editor_category_${cat.name}").padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                Text(cat.name, color = if (on) accentInk else ink, style = KisType.label, maxLines = 1)
            }
        }
    }
}

/** A time or duration being typed: [all] = the whole value is selected (the next digit starts it over), else digit [at]. */
data class DigitEdit(val all: Boolean, val at: Int)

/**
 * "HH:MM" as four digits, each its own tap target: a tap on a digit selects it (the next key replaces only it), a tap
 * elsewhere on the time selects all of it. [edit] marks what the next key changes: one digit, or the whole time.
 */
@Composable
private fun DigitClock(value: String, label: String, style: androidx.compose.ui.text.TextStyle, color: Color, ink: Color, accent: Color, edit: DigitEdit?, tag: String,
                       onDigit: (Int) -> Unit) {
    val c = Kis.colors
    val marker = accent
    CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
        Row(Modifier.clip(RoundedCornerShape(8.dp)).background(if (edit?.all == true) marker.copy(alpha = if (c.dark) 0.30f else 0.20f) else Color.Transparent)
            .padding(horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            for (i in 0..3) {
                if (i == 2) Text(":", color = color, style = style, maxLines = 1)
                val ch = value.getOrNull(if (i < 2) i else i + 1)?.toString() ?: "-"
                val on = edit != null && !edit.all && edit.at == i
                // 48dp tall to tap; the width stays the digit's own, so start and end sit side by side as in 2.4.0
                // (owner 2026-11-25: the stacked 48dp-wide layout of 2.4.1 looked bad). A tap on the time selects all of it.
                Box(Modifier.heightIn(min = KisMinTouch).clip(RoundedCornerShape(8.dp)).background(if (on) marker.copy(alpha = if (c.dark) 0.30f else 0.20f) else Color.Transparent)
                    .drawBehind { if (on) drawRect(marker, topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.12f, size.height - 3.dp.toPx()),
                        size = androidx.compose.ui.geometry.Size(size.width * 0.76f, 3.dp.toPx())) }
                    .kisClick(haptic = KisSettings.Haptic.TICK) { onDigit(i) }
                    .semantics { contentDescription = "$label · ספרה ${i + 1}"; selected = on }.testTag("${tag}_d$i"), contentAlignment = Alignment.Center) {
                    Text(ch, color = if (on) ink else color, style = style, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

/**
 * Start and end, both always shown, each with its own −15/+15 ([onNudge] null while typing). A tap on a time selects
 * all of it (typing starts it over); a tap on one digit changes only that digit. [active] is the ruler's selected time.
 */
@Composable
private fun ClockDisplay(start: String, end: String, startEmpty: Boolean, active: KeyTarget, startEdit: DigitEdit?, endEdit: DigitEdit?, ink: Color, accent: Color,
                         onOpen: (KeyTarget, Int?) -> Unit, onNudge: ((KeyTarget, Int) -> Unit)?) {
    val c = Kis.colors
    val typing = startEdit != null || endEdit != null
    // The digits scale with the width so "00:00" always fits whole (a 280dp folding-phone cover screen included).
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        // Sized from the width in dp, so a large system font cannot push the digits out of the box.
        val digits = ((maxWidth.value * 0.125f).coerceIn(30f, 60f) / LocalDensity.current.fontScale).sp
        val style = KisType.hero.copy(fontSize = digits, lineHeight = digits * 1.05f, textDirection = TextDirection.Ltr, fontFeatureSettings = "tnum")
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            @Composable fun cell(label: String, value: String, t: KeyTarget, empty: Boolean, edit: DigitEdit?, tag: String) {
                val shape = RoundedCornerShape(12.dp)
                // Only the time being typed is lifted (a card with the place's colour on its edge); otherwise one flat background.
                val lifted = edit != null
                Column(Modifier.weight(1f).clip(shape)
                    .background(if (lifted) (if (c.dark) ink.copy(alpha = 0.10f) else c.surface) else Color.Transparent)
                    .then(if (lifted) Modifier.border(1.5.dp, accent, shape) else Modifier)
                    .kisClick { onOpen(t, null) }.semantics { selected = lifted }.testTag(tag).padding(horizontal = 8.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(label, color = ink.copy(alpha = if (c.dark) 0.85f else 0.7f), style = KisType.caption.copy(fontWeight = FontWeight.SemiBold))
                    DigitClock(value, label, style, ink.copy(alpha = if (empty && edit == null) 0.45f else 1f), ink, accent, edit, tag) { i -> onOpen(t, if (empty) null else i) }
                    // One split button: −15 | +15 (design option 1), each half its own 48dp target.
                    if (onNudge != null && !empty) Row(Modifier.fillMaxWidth().height(androidx.compose.foundation.layout.IntrinsicSize.Min).clip(RoundedCornerShape(12.dp))
                        .background(if (c.dark) ink.copy(alpha = 0.10f) else c.surface)
                        .then(if (c.dark) Modifier else Modifier.border(1.dp, c.line, RoundedCornerShape(12.dp)))) {
                        listOf(-15, 15).forEachIndexed { i, n ->
                            if (i == 1) Box(Modifier.width(1.dp).fillMaxHeight().background(if (c.dark) ink.copy(alpha = 0.16f) else c.line))
                            Box(Modifier.weight(1f).heightIn(min = KisMinTouch)
                                .kisClick(haptic = KisSettings.Haptic.TICK) { onNudge(t, n) }
                                .semantics { contentDescription = "$label ${if (n > 0) "$n דקות קדימה" else "${-n} דקות אחורה"}" }
                                .testTag("nudge_${t.name.lowercase()}_$n"), contentAlignment = Alignment.Center) {
                                // One line, left-to-right ("−15", never "15−"), even with a large system font.
                                Text(if (n > 0) "+$n" else "−${-n}", color = ink, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false,
                                    style = androidx.compose.ui.text.TextStyle(fontFamily = Rubik, fontSize = 14.sp, textDirection = TextDirection.Ltr))
                            }
                        }
                    }
                }
            }
            cell("התחלה", start, KeyTarget.START, startEmpty, startEdit, "clock_start")
            Text("←", color = ink.copy(alpha = 0.5f), fontSize = 18.sp, modifier = Modifier.padding(top = digits.value.dp * 0.6f))
            cell("סיום", end, KeyTarget.END, false, endEdit, "clock_end")
        }
    }
}

@Composable
private fun HoursDisplay(value: String, edit: DigitEdit?, ink: Color, accent: Color, onOpen: (Int?) -> Unit, onQuick: (Int) -> Unit, onUseClock: (() -> Unit)?) {
    val c = Kis.colors
    val shape = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxWidth().clip(shape).background(if (edit != null) (if (c.dark) ink.copy(alpha = 0.10f) else c.surface) else Color.Transparent)
        .then(if (edit != null) Modifier.border(1.5.dp, accent, shape) else Modifier)
        .kisClick { onOpen(null) }.testTag("hours_display").padding(horizontal = 8.dp, vertical = 6.dp)) {
        Text("שעות ודקות", color = ink.copy(alpha = if (c.dark) 0.85f else 0.7f), style = KisType.caption.copy(fontWeight = FontWeight.SemiBold))
        // Always two-digit hours ("01:40"), so every digit has its place to tap, like the clock.
        val shown = if (value.length == 5 && value[2] == ':') value
            else DurationInput.display(value).let { v -> if (Regex("\\d{1,2}:\\d{2}").matches(v)) v.padStart(5, '0') else "00:00" }
        val style = KisType.hero.copy(fontSize = (54f / LocalDensity.current.fontScale.coerceAtLeast(1f)).sp, textDirection = TextDirection.Ltr, fontFeatureSettings = "tnum")
        DigitClock(shown, "משך", style, ink, ink, accent, edit, "duration") { i -> onOpen(i) }
    }
    // No ready-made hour suggestions (owner 2026-11-26): the length is typed on the clock digits.
    if (onUseClock != null) Text("לפי שעון (התחלה וסיום)", color = ink.copy(alpha = 0.85f), style = KisType.caption.copy(fontWeight = FontWeight.SemiBold),
        modifier = Modifier.clip(RoundedCornerShape(8.dp)).kisClick(onClick = onUseClock).padding(vertical = 4.dp))
}

@Composable
private fun JobAmount(d: EntryDraft, amount: String, active: Boolean, ink: Color, accent: Color, onOpen: () -> Unit, onUnknown: () -> Unit, onKnown: () -> Unit, hoursLabel: String, onHours: () -> Unit) {
    val c = Kis.colors
    val shape = RoundedCornerShape(12.dp)
    if (d.amountUnknown) {
        Column(Modifier.fillMaxWidth().clip(shape).kisClick(onClick = onKnown).testTag("job_amount_unknown").padding(8.dp)) {
            Text("כמה הרווחת", color = ink.copy(alpha = 0.85f), style = KisType.caption.copy(fontWeight = FontWeight.SemiBold))
            Text("עוד לא יודע · להוספה", color = ink.copy(alpha = 0.6f), style = KisType.title.copy(fontSize = 30.sp))
        }
    } else {
        Column(Modifier.fillMaxWidth().clip(shape).background(if (active) (if (c.dark) ink.copy(alpha = 0.10f) else c.surface) else Color.Transparent)
            .then(if (active) Modifier.border(1.5.dp, accent, shape) else Modifier)
            .kisClick(onClick = onOpen).testTag("job_amount").padding(horizontal = 8.dp, vertical = 6.dp)) {
            Text(if (d.teamJob) "הסכום שלך בלבד" else "הסכום שהתקבל", color = ink.copy(alpha = 0.85f), style = KisType.caption.copy(fontWeight = FontWeight.SemiBold))
            MoneyText(amount.toDoubleOrNull() ?: 0.0, d.currency, KisType.hero.copy(fontSize = (54f / LocalDensity.current.fontScale.coerceAtLeast(1f)).sp), color = ink.copy(alpha = if (amount.isEmpty()) 0.45f else 1f))
            // D-7: with an amount per worker, the user may only have organized the team.
            if (d.teamJob && !d.teamSameRate) Text("רק ארגנתי את הצוות? אפשר 0", color = ink.copy(alpha = 0.7f), style = KisType.caption, modifier = Modifier.testTag("job_organizer_hint"))
        }
    }
    val tile = Modifier.heightIn(min = KisMinTouch).clip(RoundedCornerShape(8.dp)).background(if (c.dark) ink.copy(alpha = 0.16f) else c.surface)
        .then(if (c.dark) Modifier else Modifier.border(1.dp, c.line, RoundedCornerShape(8.dp)))
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (!d.amountUnknown) Box(tile.kisClick(onClick = onUnknown).testTag("job_unknown").padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
            Text("עוד לא יודע", color = ink, style = KisType.label)
        }
        Box(Modifier.weight(1f).then(tile).kisClick(onClick = onHours).testTag("job_hours"), contentAlignment = Alignment.Center) {
            Text(if (hoursLabel.isNotEmpty() && hoursLabel != "0") "משך: ${DurationInput.display(hoursLabel)}" else "כמה זמן לקח? (לא חובה)", color = ink, style = KisType.label)
        }
    }
}

@Composable
private fun MetaLine(d: EntryDraft, check: EntryDraft.Check, ink: Color, bg: Color) {
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.testTag("editor_meta"), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            val minutes = check.minutes
            if (d.mode != EntryMode.JOB && minutes != null && minutes > 0 && check.errors.none { it.startsWith("שעת") || it.startsWith("ההפסקה") }) {
                Text("${KisFormat.hm(minutes)} שעות", color = ink, style = KisType.label.copy(fontSize = 15.sp))
                if (check.overnight) Tag("עד למחרת", color = ink, ink = bg)
            } else if (check.errors.isNotEmpty() && d.mode != EntryMode.JOB) Text(check.errors.first(), color = ink.copy(alpha = 0.85f), style = KisType.caption)
        }
        when {
            check.total != null -> MoneyText(check.total, d.currency, KisType.amount.copy(fontSize = 24.sp), color = ink, modifier = Modifier.testTag("editor_total"))
            d.rateUnknown && d.mode != EntryMode.JOB -> Text("תעריף חסר", color = ink, style = KisType.label)
            d.amountUnknown && d.mode == EntryMode.JOB -> Text("סכום חסר", color = ink, style = KisType.label)
        }
    }
}

@Composable
private fun DayStrip(day: Long, more: Set<Long> = emptySet(), onDay: (Long) -> Unit) {
    val c = Kis.colors
    val today = EntryDraft.startOfDay(System.currentTimeMillis())
    Row(Modifier.fillMaxWidth().testTag("day_strip"), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (i in -3..3) {
            val millis = Calendar.getInstance().apply { timeInMillis = today; add(Calendar.DAY_OF_MONTH, i) }.timeInMillis
            val cal = Calendar.getInstance().apply { timeInMillis = millis }
            val on = millis == day || millis in more
            val shape = RoundedCornerShape(KisRadius.small)
            // M-30: the chosen day uses the one selected recipe (like a chosen chip) in both themes; the others sit back.
            Column(Modifier.weight(1f).heightIn(min = 56.dp).clip(shape)
                .background(if (c.dark) c.surface else c.surface.copy(alpha = if (on) 1f else 0.55f)).kisSelected(on, c, shape)
                .kisClick { onDay(millis) }.semantics { selected = on }.testTag("day_$i"), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                val fg = if (on) c.selectedInk else c.ink
                Text(if (i == 0) "היום" else KisFormat.DAY_SHORT[cal.get(Calendar.DAY_OF_WEEK) - 1], style = KisType.micro.copy(fontSize = 12.sp), color = if (on) fg else c.muted)
                Text(if (com.example.data.HebrewDate.mode == com.example.data.HebrewDate.HEB) com.example.data.HebrewDate.gematria(com.example.data.HebrewDate.fromMillis(millis).third) else cal.get(Calendar.DAY_OF_MONTH).toString(),
                    style = KisType.body.copy(fontWeight = if (on) FontWeight.Bold else FontWeight.SemiBold, fontSize = 17.sp), color = fg)
            }
        }
    }
}

@Composable
private fun JobNote(notes: String, history: List<WorkEntry>, onNotes: (String) -> Unit) {
    KisCard(padding = PaddingValues(14.dp), radius = 18.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            KisTextField(notes, onNotes, "מה עשית?", Modifier.fillMaxWidth().testTag("job_note"), placeholder = "לא חובה")
        }
    }
}

/**
 * How the amount is made up once a bonus or expenses are added (owner 2026-11-26): hours × rate, + bonus = your income;
 * expenses are not income but the employer owes them too. A group or a team job shows the employer's side in its own block.
 */
@Composable
private fun PayBreakdown(d: EntryDraft, check: EntryDraft.Check) {
    val c = Kis.colors
    val cur = d.currency
    val solo = d.mode != EntryMode.GROUP && !d.teamJob
    val bonus = if (d.mode == EntryMode.JOB) 0.0 else d.bonusValue()
    val pass = d.passThroughValue()
    val total = check.total
    @Composable fun line(label: String, value: String, strong: Boolean = false, tag: String? = null) =
        Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.then(if (tag != null) Modifier.testTag(tag) else Modifier), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), color = if (strong) c.ink else c.muted, style = if (strong) KisType.label else KisType.caption.copy(fontSize = 13.sp))
            Text(value, color = c.ink, style = (if (strong) KisType.label else KisType.caption.copy(fontSize = 13.sp)).copy(textDirection = TextDirection.Ltr), maxLines = 1)
        }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (c.dark) c.surface else c.surface.copy(alpha = 0.7f))
        .testTag("pay_breakdown").padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        if (solo && total != null) {
            val base = Math.round((total - bonus) * 100) / 100.0
            val minutes = check.minutes
            val rate = d.rateValue()
            line(if (d.mode == EntryMode.JOB) "סכום העבודה" else if (minutes != null && rate != null) "${KisFormat.hm(minutes)} שעות × ${KisFormat.money(rate, cur)}" else "שכר השעות", KisFormat.money(base, cur))
            if (bonus > 0) line("בונוס", KisFormat.money(bonus, cur), tag = "breakdown_bonus")
            if (bonus > 0 || pass > 0) line("ההכנסה שלך", KisFormat.money(total, cur), strong = true, tag = "breakdown_income")
        } else if (bonus > 0 && d.mode != EntryMode.GROUP) line("בונוס (נספר בהכנסה)", KisFormat.money(bonus, cur), tag = "breakdown_bonus")
        if (pass > 0) {
            line("החזר הוצאות (לא הכנסה)", KisFormat.money(pass, cur), tag = "breakdown_pass")
            val due = if (solo) d.employerDue(total, 0.0) else null
            if (due != null) line("לקבל מהמעסיק", KisFormat.money(due, cur), strong = true, tag = "breakdown_due")
        }
        if (pass > 0 || d.passThroughValue() == 0.0 && bonus == 0.0)
            Text("ההחזר לא נספר בהכנסה שלך, רק במה שהמעסיק צריך לשלם", Modifier.fillMaxWidth().testTag("pass_through_note"), color = c.muted,
                style = KisType.caption.copy(textDirection = TextDirection.Rtl))
    }
}

@Composable
private fun Notice(text: String) {
    val c = Kis.colors
    Text(text, Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.pendingSoft).padding(horizontal = 12.dp, vertical = 8.dp), color = c.pending, style = KisType.caption)
}

@Composable
private fun GroupBlock(d: EntryDraft, directory: List<WorkerDirectory>, onForget: (String) -> Unit, onDraft: (EntryDraft) -> Unit) {
    val c = Kis.colors
    val focus = LocalFocusManager.current
    var newName by rememberSaveable { mutableStateOf("") }
    var forgetting by rememberSaveable { mutableStateOf<String?>(null) }
    forgetting?.let { name ->
        KisConfirmSheet(
            title = "להסיר את $name מהרשימה?",
            onDismiss = { forgetting = null },
            confirmText = "הסרה",
            onConfirm = { onForget(name); forgetting = null },
            message = "השם לא יוצע יותר. משמרות קודמות שבהן הוא עבד לא משתנות.",
            tag = "forget_worker_sheet",
            confirmTag = "forget_worker_confirm")
    }
    KisCard(padding = PaddingValues(14.dp), radius = 18.dp, modifier = Modifier.testTag("group_block")) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("מי עבד איתך", style = KisType.label.copy(fontSize = 16.sp), color = c.ink)
            d.workers.forEachIndexed { i, w ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(w.name, style = KisType.body, color = c.ink, modifier = Modifier.weight(1f), maxLines = 1)
                    SmallNumberField(DurationInput.display(w.hours), "שעות:דקות", Modifier.width(90.dp).testTag("worker_hours_$i"), duration = true) { v -> onDraft(d.copy(workers = d.workers.toMutableList().also { it[i] = w.copy(hours = DurationInput.edit(v)) })) }
                    SmallNumberField(w.bonus, "בונוס", Modifier.width(76.dp).testTag("worker_bonus_$i")) { v -> onDraft(d.copy(workers = d.workers.toMutableList().also { it[i] = w.copy(bonus = v) })) }
                    Icon(Icons.Outlined.Close, "הסרת ${w.name}", tint = c.muted, modifier = Modifier.size(KisMinTouch).clip(RoundedCornerShape(8.dp))
                        .kisClick { onDraft(d.copy(workers = d.workers.filterIndexed { j, _ -> j != i })) }.padding(9.dp))
                }
            }
            val defaultHours = d.check().minutes?.let { DurationInput.display((it / 60.0).toString()) } ?: d.hours
            val suggestions = directory.map { it.name.trim() }.filter { n -> n.isNotEmpty() && d.workers.none { it.name == n } }.distinct()
            if (suggestions.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                suggestions.forEach { n -> KisChip("+ $n", onClick = { onDraft(d.copy(workers = d.workers + WorkerDraft(n, defaultHours))) }, tag = "add_worker_$n", onLongClick = { forgetting = n }) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                KisTextField(newName, { newName = it }, "עובד חדש", Modifier.weight(1f).testTag("worker_name_input"),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    // "הבא" adds the name and stays for the next one; empty closes the keyboard.
                    keyboardActions = androidx.compose.foundation.text.KeyboardActions(onNext = {
                        if (newName.isNotBlank()) { onDraft(d.copy(workers = d.workers + WorkerDraft(newName.trim(), defaultHours))); newName = "" } else focus.clearFocus()
                    }))
                Icon(Icons.Outlined.PersonAdd, "הוספת עובד", tint = c.onInk, modifier = Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).background(c.inkFill)
                    .kisClick(enabled = newName.isNotBlank()) { onDraft(d.copy(workers = d.workers + WorkerDraft(newName.trim(), defaultHours))); newName = "" }.padding(12.dp).testTag("worker_add"))
            }
            if (d.workers.isNotEmpty() && d.bonusValue() > 0) {
                Text("הבונוס של ${d.currency}${d.bonus} הולך ל:", style = KisType.caption, color = c.muted)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    BonusTarget.entries.forEach { t -> KisChip(t.label, selected = d.bonusTarget == t, onClick = { onDraft(d.withBonusTarget(t)) }, tag = "bonus_target_${t.name.lowercase()}") }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                    Text("תעריף נפרד למעסיק ולעובדים", style = KisType.label, color = c.ink)
                    InfoDot("תעריף נפרד", "כשאתה מקבל מהמעסיק יותר ממה שאתה משלם לעובדים.")
                }
                KisSwitch(d.separateRates, { onDraft(d.copy(separateRates = it)) }, label = "תעריף נפרד")
            }
            if (d.separateRates) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SmallNumberField(d.employerRate, "המעסיק משלם לשעה", Modifier.weight(1f).testTag("employer_rate")) { onDraft(d.copy(employerRate = it)) }
                SmallNumberField(d.workerRate, "אני משלם לעובד", Modifier.weight(1f).testTag("worker_rate")) { onDraft(d.copy(workerRate = it)) }
            }
        }
    }
}

@Composable
private fun SmallNumberField(value: String, label: String, modifier: Modifier, duration: Boolean = false, onValue: (String) -> Unit) {
    KisTextField(value, { v -> val f = v.filter { it.isDigit() || it == '.' || duration && (it == ':' || it == ',') }; if (f.count { it == '.' || it == ':' || it == ',' } <= 1) onValue(f) }, label, modifier,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
}

private fun keyLabel(t: KeyTarget, currency: String) = when (t) {
    KeyTarget.START -> "שעת התחלה"; KeyTarget.END -> "שעת סיום"; KeyTarget.HOURS -> "שעות ודקות"; KeyTarget.RATE -> "תעריף לשעה ($currency)"
    KeyTarget.BONUS -> "בונוס ($currency)"; KeyTarget.PASS -> "החזר הוצאות ($currency)"; KeyTarget.AMOUNT -> "הסכום שלך ($currency)"; KeyTarget.BREAK -> "הפסקה (דקות)"
}

/**
 * The slim bar above the phone's keyboard while a value is typed: what is being typed (and, for an amount, its value),
 * "לשעת הסיום" after a start time, and "אישור" that only closes the keyboard (never saves).
 */
@Composable
private fun TypingBar(label: String, value: String?, typing: Boolean, next: String?, onNext: () -> Unit, onDone: () -> Unit) {
    val c = Kis.colors
    Row(Modifier.fillMaxWidth().background(c.surface).drawBehind { drawRect(c.line, size = androidx.compose.ui.geometry.Size(size.width, 1.dp.toPx())) }
        .navigationBarsPadding().padding(horizontal = 14.dp, vertical = 8.dp).testTag("entry_bar"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.weight(1f).semantics(mergeDescendants = true) {}.testTag("entry_label"), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(label, style = KisType.label, color = c.muted, maxLines = 1)
            if (value != null) Text(value.ifEmpty { "—" }, style = KisType.amount.copy(fontSize = 22.sp, textDirection = TextDirection.Ltr, fontFeatureSettings = "tnum"),
                color = if (typing) c.ink else c.muted, maxLines = 1, modifier = Modifier.testTag("entry_value"))
        }
        if (next != null) KisButton(next, onNext, kind = KisButtonKind.GHOST, height = KisMinTouch, haptic = KisSettings.Haptic.TICK, tag = "entry_next")
        KisButton("אישור", onDone, height = KisMinTouch, tag = "entry_done")
    }
}

/** What the hidden field holds: the keyboard always has something to delete, so Backspace always arrives. */
private const val SINK = "        "

/**
 * The phone's own keyboard, without a visible text field: three hidden fields (a time going on to the end time, a
 * time or duration that finishes, an amount with a decimal point). The page keeps the values; each key reaches
 * [onKey] as a digit, "." or "⌫". [ask] changes whenever typing (re)starts, which focuses the field for [target].
 */
@Composable
private fun KeySink(target: KeyTarget, ask: Int, active: Boolean, onFocus: (Boolean) -> Unit, onKey: (String) -> Unit, onNext: () -> Unit, onDone: () -> Unit) {
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    val sinks = remember { List(3) { androidx.compose.ui.focus.FocusRequester() } }
    val focused = remember { BooleanArray(3) }
    val which = when (target) { KeyTarget.START -> 0; KeyTarget.END, KeyTarget.HOURS -> 1; else -> 2 }
    LaunchedEffect(ask) {
        if (active) { runCatching { sinks[which].requestFocus() }; keyboard?.show() }
    }
    val emit by rememberUpdatedState(onKey)
    Box(Modifier.size(1.dp).graphicsLayer { alpha = 0f }) {
        listOf(Triple(KeyboardType.Number, ImeAction.Next, "entry_time_next"), Triple(KeyboardType.Number, ImeAction.Done, "entry_time"),
            Triple(KeyboardType.Decimal, ImeAction.Done, "entry_amount")).forEachIndexed { i, (type, action, tag) ->
            androidx.compose.foundation.text.BasicTextField(
                value = androidx.compose.ui.text.input.TextFieldValue(SINK, androidx.compose.ui.text.TextRange(SINK.length)),
                onValueChange = { v ->
                    val removed = SINK.length - v.text.count { it == ' ' }
                    repeat(removed.coerceAtLeast(0)) { emit("⌫") }
                    v.text.forEach { ch -> when { ch.isDigit() -> emit(ch.toString()); ch == '.' || ch == ',' -> emit(".") } }
                },
                modifier = Modifier.size(1.dp).focusRequester(sinks[i])
                    .onFocusChanged { focused[i] = it.isFocused; onFocus(focused.any { f -> f }) }.testTag(tag),
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = type, imeAction = action),
                keyboardActions = androidx.compose.foundation.text.KeyboardActions(onNext = { onNext() }, onDone = { onDone() }),
            )
        }
    }
}

@Composable
private fun SaveBar(check: EntryDraft.Check, label: String, enabled: Boolean, onSave: () -> Unit, refused: String? = null) {
    val c = Kis.colors
    Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        refused?.let { Text(it, style = KisType.caption, color = c.danger, modifier = Modifier.fillMaxWidth().testTag("time_refused")) }
        if (check.errors.isNotEmpty()) Text(check.errors.first(), style = KisType.caption, color = c.muted, modifier = Modifier.fillMaxWidth().testTag("save_hint"),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        KisButton(label, onSave, Modifier.fillMaxWidth(), enabled = enabled, haptic = null, tag = "save_shift_button")
    }
}

/** A tiny flow row: wraps chips onto as many lines as needed. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FlowRowCompat(content: @Composable () -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { content() }
}

@Composable
private fun AddWorkplaceSheet(viewModel: WorkViewModel, categories: List<WorkCategory>, onDismiss: () -> Unit, onAdded: (String, Double, String) -> Unit) {
    val c = Kis.colors
    val defaultCurrency by viewModel.defaultCurrency.collectAsStateWithLifecycle()
    var name by rememberSaveable { mutableStateOf("") }
    var rate by rememberSaveable { mutableStateOf("40") }
    var currency by rememberSaveable { mutableStateOf(defaultCurrency) }
    val taken = categories.any { it.name.trim().equals(name.trim(), ignoreCase = true) }
    val rateValue = rate.toDoubleOrNull()
    KisSheet(onDismiss = onDismiss, tag = "add_place_sheet") {
        Text("מקום עבודה חדש", style = KisType.title, color = c.ink)
        KisTextField(name, { name = it }, "שם המקום", Modifier.fillMaxWidth().testTag("new_place_name"), isError = taken)
        if (taken) Text("כבר יש מקום בשם הזה", style = KisType.caption, color = c.danger)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            KisTextField(rate, { rate = it.filter { ch -> ch.isDigit() || ch == '.' } }, "תעריף לשעה", Modifier.weight(1f).testTag("new_place_rate"),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            CurrencyToggle(currency, { currency = it }, "new_place_currency")
        }
        KisButton("הוספה", {
            val n = name.trim()
            if (n.isNotEmpty() && !taken && rateValue != null && rateValue >= 0) { viewModel.addWorkplace(n, rateValue, currency); onAdded(n, rateValue, currency) }
        }, Modifier.fillMaxWidth(), enabled = name.isNotBlank() && !taken && rateValue != null, tag = "new_place_add")
    }
}

// ------------------------------------------------------------------ labels used across Kis screens

fun dayLabel(millis: Long): String {
    val today = EntryDraft.startOfDay(System.currentTimeMillis())
    val day = EntryDraft.startOfDay(millis)
    val diff = Math.round((today - day) / 86_400_000.0)
    val cal = Calendar.getInstance().apply { timeInMillis = millis }
    return when (diff) {
        0L -> "היום"; 1L -> "אתמול"; -1L -> "מחר"
        else -> "יום ${KisFormat.DAY_SHORT[cal.get(Calendar.DAY_OF_WEEK) - 1]} ${com.example.data.HebrewDate.show(millis)}"
    }
}

/** The Hebrew label already carries the year when it is another one. */
fun dayLabelLong(millis: Long): String = dayLabel(millis)

/** "17:00–22:30" for clock entries, "5.5 שעות" otherwise. */
fun timeLabel(e: WorkEntry): String = when {
    e.isTimeRange && e.startTime != null && e.endTime != null -> "⁦${e.startTime}–${e.endTime}⁩"
    // A job paid by the job has no hours to show unless some were typed.
    e.kind == WorkEntry.KIND_JOB && e.hours <= 0 -> "קבלנות"
    else -> "${KisFormat.duration(e.hours)} שעות"
}

private fun extraDays(saved: String, day: Long): Set<Long> = saved.split(',').mapNotNull { it.trim().toLongOrNull() }.filter { it != day }.toSet()

/** A month of days to tap (several may be chosen). Weeks start on Sunday, right to left like the rest of the app. */
@Composable
private fun MonthPicker(chosen: Set<Long>, onToggle: (Long) -> Unit) {
    val c = Kis.colors
    // Owner 2026-11-27: the calendar follows the date choice in Settings. Hebrew only = Hebrew months (א׳ to the month's
    // end); both = civil month with the Hebrew day under each number; civil only = as before.
    val mode = com.example.data.HebrewDate.mode
    val heb = mode == com.example.data.HebrewDate.HEB
    val both = mode == com.example.data.HebrewDate.BOTH
    fun addDays(ms: Long, n: Int) = EntryDraft.startOfDay(Calendar.getInstance().apply { timeInMillis = ms; set(Calendar.HOUR_OF_DAY, 12); add(Calendar.DAY_OF_MONTH, n) }.timeInMillis)
    fun hebDay(ms: Long) = com.example.data.HebrewDate.fromMillis(ms).third
    fun monthStart(ms: Long) = if (heb) addDays(ms, 1 - hebDay(ms))
        else EntryDraft.startOfDay(Calendar.getInstance().apply { timeInMillis = ms; set(Calendar.DAY_OF_MONTH, 1) }.timeInMillis)
    fun monthLength(start: Long) = if (heb) (29..30).last { hebDay(addDays(start, it - 1)) == it }
        else Calendar.getInstance().apply { timeInMillis = start }.getActualMaximum(Calendar.DAY_OF_MONTH)
    val first = chosen.minOrNull() ?: EntryDraft.startOfDay(System.currentTimeMillis())
    var month by rememberSaveable(mode) { mutableStateOf(monthStart(first)) }
    val today = EntryDraft.startOfDay(System.currentTimeMillis())
    val count = monthLength(month)
    fun shift(by: Int) { month = if (by < 0) monthStart(addDays(month, -1)) else addDays(month, count) }
    val title = if (heb) com.example.data.HebrewDate.fromMillis(month).let { (y, m, _) -> com.example.data.HebrewDate.monthName(y, m) + " " + com.example.data.HebrewDate.gematria(y) }
        else java.text.SimpleDateFormat("LLLL yyyy", java.util.Locale("he")).format(java.util.Date(month))
    val sub = if (!both) null else listOf(month, addDays(month, count - 1)).map { com.example.data.HebrewDate.fromMillis(it) }.let { (a, z) ->
        val name = { t: Triple<Int, Int, Int> -> com.example.data.HebrewDate.monthName(t.first, t.second) }
        (if (a.second == z.second) name(a) else name(a) + " – " + name(z)) + " " + com.example.data.HebrewDate.gematria(z.first) }
    Column(Modifier.fillMaxWidth().testTag("month_picker"), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            KisChip("›", tag = "month_prev", onClick = { shift(-1) }, modifier = Modifier.semantics { contentDescription = "החודש הקודם" })
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(title, style = KisType.label.copy(fontSize = 16.sp), color = c.ink, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.testTag("month_title"))
                if (sub != null) Text(sub, style = KisType.micro.copy(fontSize = 12.sp), color = c.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.testTag("month_title_heb"))
            }
            KisChip("‹", tag = "month_next", onClick = { shift(1) }, modifier = Modifier.semantics { contentDescription = "החודש הבא" })
        }
        Row(Modifier.fillMaxWidth()) {
            KisFormat.DAY_SHORT.forEach { Text(it, style = KisType.micro.copy(fontSize = 12.sp), color = c.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.weight(1f)) }
        }
        val lead = Calendar.getInstance().apply { timeInMillis = month }.get(Calendar.DAY_OF_WEEK) - 1
        val cells = List(lead) { null } + (0 until count).map { addDays(month, it) }
        val cellH = if (both) 50.dp else 44.dp
        cells.chunked(7).forEach { week ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                (week + List(7 - week.size) { null }).forEach { millis ->
                    if (millis == null) Spacer(Modifier.weight(1f).height(cellH))
                    else {
                        val on = millis in chosen
                        val shape = RoundedCornerShape(KisRadius.small)
                        val civil = Calendar.getInstance().apply { timeInMillis = millis }.get(Calendar.DAY_OF_MONTH)
                        val n = if (heb) hebDay(millis) else civil
                        Column(Modifier.weight(1f).height(cellH).clip(shape).background(if (on) c.selectedBg else Color.Transparent).kisSelected(on, c, shape)
                            .kisClick { onToggle(millis) }.semantics { selected = on; contentDescription = dayLabelLong(millis) }.testTag("month_day_$n"),
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                            Text(if (heb) com.example.data.HebrewDate.gematria(n) else n.toString(), style = KisType.body.copy(fontWeight = if (on || millis == today) FontWeight.Bold else FontWeight.Normal),
                                color = if (on) c.selectedInk else c.ink)
                            if (both) Text(com.example.data.HebrewDate.gematria(hebDay(millis)), style = KisType.micro.copy(fontSize = 10.sp), color = if (on) c.selectedInk else c.muted)
                        }
                    }
                }
            }
        }
    }
}
