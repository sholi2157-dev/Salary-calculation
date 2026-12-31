package com.example

import android.app.Application
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.width
import androidx.compose.ui.semantics.getOrNull
import androidx.test.core.app.ApplicationProvider
import com.example.data.*
import com.example.ui.WorkViewModel
import com.example.ui.kis.*
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The 2.0 ("כיס") screens with a real Room database and synthetic data.
 * Screenshots go to /tmp/kis-*.png for visual review (light and dark).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [28], qualifiers = "w360dp-h800dp-xhdpi")
class KisUiTest {
    @get:Rule val ui = createComposeRule()
    private val app get() = ApplicationProvider.getApplicationContext<Application>()
    private val db by lazy { WorkAccountScope(null).database(app) }
    private val dao get() = db.workDao()
    private fun model() = WorkViewModel(app, WorkRepository(dao))

    /** Settings hand the date choice to process-wide objects; other test classes expect the civil defaults. */
    @org.junit.After fun resetTextChoices() {
        com.example.data.HebrewDate.mode = com.example.data.HebrewDate.BOTH
        com.example.data.WorkShareText.dateMode = com.example.data.HebrewDate.GREG
        com.example.data.WorkShareText.askKinds = emptyList()
    }
    /** The account database is a process-wide singleton; every test starts from empty tables. */
    @org.junit.Before fun clean() {
        org.robolectric.shadows.ShadowLog.stream = System.out
        runBlocking(kotlinx.coroutines.Dispatchers.IO) { db.clearAllTables() }
    }
    private val categories = listOf(WorkCategory(id = 1, name = "מסעדה", defaultRate = 50.0), WorkCategory(id = 2, name = "שיעורים", defaultRate = 120.0), WorkCategory(id = 3, name = "הובלות", defaultRate = 60.0))
    private val day = EntryDraft.startOfDay(System.currentTimeMillis())
    /**
     * The 15th of this month, or of last month before the 15th: seeded rows (up to 4 days earlier) are always done
     * (a later day is planned and stays out of History's totals) and in one month, which History is told to show.
     */
    private val mid = java.util.Calendar.getInstance().apply {
        timeInMillis = day
        if (get(java.util.Calendar.DAY_OF_MONTH) < 15) add(java.util.Calendar.MONTH, -1)
        set(java.util.Calendar.DAY_OF_MONTH, 15)
    }.timeInMillis
    private fun seededHistory() = HistoryUi().apply { showMonth = HistoryFilter.monthKey(mid) }

    private fun host(dark: Boolean = false, content: @Composable () -> Unit) {
        ui.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(darkOverride = dark) { Box(Modifier.fillMaxSize().background(Kis.colors.bg)) { content() } }
            }
        }
    }
    private fun shot(name: String) = ui.onAllNodes(isRoot()).onLast().captureRoboImage(filePath = "/tmp/kis-$name.png")
    private fun rows() = runBlocking { dao.getEntriesList() }
    /** Robolectric's paused main looper must run the view-model continuations (Room resumes on Main) while we wait. */
    private fun waitFor(timeoutMs: Long, condition: () -> Boolean) = ui.waitUntil(timeoutMs) {
        org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
        condition()
    }

    @Test fun editorClockKeypadRulerDraftAndUnknownRate360() = editorFlow(false)
    @Test @Config(qualifiers = "w390dp-h844dp-xhdpi") fun editorClockKeypadRulerDraftAndUnknownRateDark390() = editorFlow(true)

    @Test fun manualInputUsesHoursAndMinutesAndTodayIsCentered() {
        val vm = model()
        host(true) { KisEditorPage(vm, EntryDraft.new(categories.first(), "₪").copy(rate = "60"), null, categories, emptyList(), emptyList(),
            onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        ui.onNodeWithTag("day_0").assertExists()
        ui.onNodeWithText("היום").assertExists()
        ui.onNodeWithTag("day_-3").assertExists()
        ui.onNodeWithTag("day_2").assertExists()
        ui.onNodeWithTag("day_3").assertDoesNotExist()
        ui.onNodeWithTag("mode_hours").performScrollTo().performClick()
        // The phone's keyboard types into the page; there is no keypad of the app's own.
        // The label selects the whole duration; the enlarged digits remain independent touch targets.
        ui.onNodeWithText("שעות ודקות", useUnmergedTree = true).performClick()
        ui.onNodeWithTag("keypad").assertDoesNotExist()
        type("0140")
        ui.onNodeWithTag("editor_meta").assertTextContains("1:40 שעות", substring = true)
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("₪100")
        ui.onNodeWithText("לחיצה על ספרה משנה רק אותה").assertDoesNotExist()
        // A tap on one digit changes only that digit.
        ui.onNodeWithTag("duration_d2").performClick()
        ui.onNodeWithTag("duration_d2").assertIsSelected()
        type("5")
        ui.onNodeWithTag("editor_meta").assertTextContains("1:50 שעות", substring = true)
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("save_shift_button").assertExists()
        ui.onNodeWithTag("duration_d2").performClick()
        ui.onNodeWithTag("duration_d2").assertIsSelected()
        type("4")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("editor_meta").assertTextContains("1:40 שעות", substring = true)
        shot("manual-100-minutes-dark")
    }

    @Test fun openingDurationWithoutTypingKeepsImportedPrecisionUnchanged() {
        val vm = model()
        val base = WorkEntry(id = 1, category = categories.first().name, date = day, isTimeRange = false,
            hours = 1.234567, hourlyRate = 33.3333, totalEarnings = 42.12345)
        host { KisEditorPage(vm, EntryDraft.from(base), base, categories, listOf(base), emptyList(),
            onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
        ui.onNodeWithTag("hours_display").performClick()
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
    }

    private fun editorFlow(dark: Boolean) {
        val vm = model()
        var saved = ""
        var closed = false
        val suffix = if (dark) "dark-390" else "light-360"
        host(dark) {
            KisEditorPage(vm, EntryDraft(category = "מסעדה", rate = "50", currency = "₪", start = null, end = "17:00", day = day), null, categories, emptyList(), emptyList(),
                onClose = { closed = true }, onSaved = { t, _ -> saved = t }, onDeleted = {})
        }
        // Nothing can be saved before a start time exists.
        ui.onNodeWithTag("save_hint").assertTextContains("שעת התחלה", substring = true)
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
        shot("editor-empty-$suffix")
        // The phone's keyboard: 0900 sets the start. The bar above the keyboard says what is typed and has no Save of its own.
        ui.onNodeWithTag("clock_start").performClick()
        ui.onNodeWithTag("entry_bar").assertDoesNotExist() // nothing above the keyboard (owner, Dec 31 2026)
        ui.onNodeWithTag("entry_time_next").assertIsFocused()
        ui.onNodeWithTag("save_shift_button").assertDoesNotExist()
        type("0900")
        assertTime("start", "09:00")
        // A full time stays where it is: one more digit changes only its last digit, never the end time.
        type("5")
        assertTime("start", "09:05")
        assertTime("end", "17:00")
        ui.onNodeWithTag("clock_start_d3").performClick()
        type("0")
        assertTime("start", "09:00")
        // "לשעת הסיום" goes on to the end time, which starts over when typed.
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("entry_time").assertIsFocused()
        type("1730")
        assertTime("end", "17:30")
        ui.onNodeWithTag("editor_meta").assertTextContains("8:30 שעות", substring = true)
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("₪425")
        shot("editor-typing-$suffix")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("save_shift_button").assertExists()
        // Both handles are on the ruler, and each time has its own ±15.
        ui.onNodeWithTag("ruler_start").assertExists()
        ui.onNodeWithTag("ruler_end").assertExists()
        ui.onNodeWithTag("nudge_end_15").performClick()
        assertTime("end", "17:45")
        ui.onNodeWithTag("nudge_start_-15").performClick()
        assertTime("start", "08:45")
        ui.onNodeWithTag("nudge_start_15").performClick()
        assertTime("start", "09:00")
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("₪437.50")
        shot("editor-clock-$suffix")
        // A note survives every mode switch (draft is kept).
        ui.onNodeWithTag("editor_plus").performScrollTo().performClick(); ui.onNodeWithTag("plus_note").performScrollTo().performClick()
        ui.onNodeWithTag("notes_input").performScrollTo().performTextReplacement("טיוטה שנשמרת במעבר")
        // "group" is the "קבוצה" button at the top (on, then off again back to the user's own shift).
        for (mode in listOf("hours", "group", "clock")) {
            (if (mode == "group") ui.onNodeWithTag("editor_team") else ui.onNodeWithTag("mode_$mode").performScrollTo()).performClick()
            ui.onNodeWithTag("notes_input").performScrollTo().assertTextContains("טיוטה שנשמרת במעבר")
            ui.onNodeWithTag("save_shift_button").assertIsDisplayed()
            if (mode == "group") ui.onNodeWithTag("group_block").performScrollTo().assertIsDisplayed()
            shot("editor-$mode-$suffix")
            if (mode == "group") ui.onNodeWithTag("editor_team").performClick()
        }
        ui.onNodeWithTag("mode_job").performScrollTo().performClick()
        ui.onNodeWithTag("job_note").performScrollTo().assertIsDisplayed()
        shot("editor-job-$suffix")
        ui.onNodeWithTag("mode_clock").performScrollTo().performClick()
        // Unknown rate: saving is allowed and the total says what is missing instead of ₪0.
        // A break is one tap: 30 minutes off the shift, then back to none.
        // The break is added from "+" (with the bonus and money passed on), not a button of its own.
        ui.onNodeWithTag("editor_plus").performScrollTo().performClick()
        ui.onNodeWithTag("plus_bonus").assertExists()
        ui.onNodeWithTag("plus_pass").assertExists()
        ui.onNodeWithTag("plus_break").performScrollTo().performClick()
        ui.onNodeWithTag("plus_block").assertDoesNotExist()
        ui.onNodeWithTag("editor_scroll").performScrollToNode(hasTestTag("break_30"))
        ui.waitForIdle()
        shot("editor-break-scrolled-$suffix")
        ui.onNodeWithTag("break_30").performClick()
        try { ui.onNodeWithTag("editor_meta").assertTextContains("8:15 שעות", substring = true) }
        catch (e: Throwable) { shot("editor-break-failed-$suffix"); throw e }
        shot("editor-break-$suffix")
        ui.onNodeWithTag("break_0").performScrollTo().performClick()
        ui.onNodeWithTag("editor_meta").assertTextContains("8:45 שעות", substring = true)
        // "לא יודע" is inside the rate: it shows only while the rate is typed.
        ui.onNodeWithTag("editor_rate_unknown").assertDoesNotExist()
        ui.onNodeWithTag("editor_rate").performScrollTo().performClick()
        ui.onNodeWithTag("editor_rate_unknown").performScrollTo().performClick()
        ui.onNodeWithTag("editor_meta").assertTextContains("תעריף חסר", substring = true)
        ui.onNodeWithTag("save_shift_button").assertIsEnabled()
        shot("editor-rate-unknown-$suffix")
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { rows().size == 1 }
        val e = rows().single()
        assertEquals("מסעדה", e.category)
        assertTrue(e.isTimeRange); assertEquals("09:00", e.startTime); assertEquals("17:45", e.endTime)
        assertEquals(8.75, e.hours, 1e-9)
        assertFalse(e.payKnown); assertEquals(0.0, e.hourlyRate, 0.0); assertEquals(0.0, e.totalEarnings, 0.0)
        assertEquals("טיוטה שנשמרת במעבר", e.notes)
        assertEquals(WorkEntry.KIND_SHIFT, e.kind)
        waitFor(10_000) { closed }
        assertTrue(saved.contains("התעריף"))
    }

    @Test fun savedEditReturnsToDetailWithUpdatedDateAndMoney() {
        val vm = model()
        val id = runBlocking { dao.insertEntry(WorkEntry(category = "מסעדה", date = day,
            isTimeRange = false, hours = 2.0, hourlyRate = 50.0, totalEarnings = 100.0)).toInt() }
        host { KisApp(vm) }
        waitFor(10_000) { ui.onAllNodesWithTag("recent_shift_card_$id").fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithTag("recent_shift_card_$id").performScrollTo().performClick()
        ui.onNodeWithTag("detail_amount", useUnmergedTree = true).assertTextEquals("₪100")
        ui.onNodeWithTag("edit_entry_btn_$id").performScrollTo().performClick()
        ui.onNodeWithTag("day_-1").performClick()
        ui.onNodeWithTag("editor_rate").performScrollTo().performClick()
        type("60")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(10_000) { ui.onAllNodesWithTag("shift_detail").fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithTag("detail_amount", useUnmergedTree = true).assertTextEquals("₪120")
        val saved = rows().single()
        assertEquals(120.0, saved.totalEarnings, 0.0)
        assertEquals(EntryDraft.startOfDay(day - 86_400_000L), EntryDraft.startOfDay(saved.date))
        ui.onNode(hasText(dayLabelLong(saved.date), substring = true) and hasAnyAncestor(hasTestTag("shift_detail"))).assertExists()
        shot("fb23-edited-detail")
        ui.onNodeWithTag("shift_detail").performTouchInput { swipeDown() }
        ui.runOnIdle { KisNotices.post("אין עדכון יציב חדש") }
        waitFor(5_000) { ui.onAllNodesWithText("אין עדכון יציב חדש").fetchSemanticsNodes().isNotEmpty() }
        shot("fb23-clean-notice")
    }

    @Test fun editKeepsStoredAmountUntilHoursRateOrBonusChange() {
        val vm = model()
        val id = runBlocking { dao.insertEntry(WorkEntry(category = "מסעדה", date = day + 17 * 3_600_000L, isTimeRange = true, startTime = "17:00", endTime = "22:30",
            hours = 5.5, hourlyRate = 52.0, totalEarnings = 299.97, notes = "סכום שהוזן ידנית")).toInt() }
        var base by mutableStateOf(rows().single())
        var open by mutableStateOf(true)
        host {
            if (open) KisEditorPage(vm, EntryDraft.from(base), base, categories, listOf(base), emptyList(), onClose = { open = false }, onSaved = { _, _ -> }, onDeleted = {})
        }
        ui.onNodeWithTag("was_banner").assertIsDisplayed()
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
        shot("edit-unchanged")
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("₪299.97")
        // A saved note opens the note drawer by itself.
        ui.onNodeWithTag("notes_input").performScrollTo().performTextReplacement("רק ההערה השתנתה")
        ui.onNodeWithTag("save_shift_button").assertIsEnabled().performClick()
        waitFor(5_000) { rows().single().notes == "רק ההערה השתנתה" }
        val kept = rows().single()
        assertEquals(299.97, kept.totalEarnings, 0.0)
        assertEquals(5.5, kept.hours, 0.0); assertEquals(52.0, kept.hourlyRate, 0.0); assertEquals(base.date, kept.date)
        // Now change the rate: the amount follows hours × rate.
        ui.runOnIdle { base = kept; open = true }
        ui.onNodeWithTag("editor_rate").performScrollTo().performClick()
        ui.onNodeWithTag("entry_amount").assertIsFocused()
        ui.onNodeWithTag("editor_rate").assertTextContains("52", substring = true)
        // Typing replaces the amount (it is not added to the end of 52).
        type("60")
        ui.onNodeWithTag("editor_rate").assertTextContains("60", substring = true)
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { rows().single().hourlyRate == 60.0 }
        assertEquals(330.0, rows().single().totalEarnings, 0.0)
        assertEquals(id, rows().single().id)
    }

    private fun seed(): List<WorkEntry> = runBlocking {
        listOf(
            WorkEntry(category = "מסעדה", date = mid + 17 * 3_600_000L, isTimeRange = true, startTime = "17:00", endTime = "23:00", hours = 6.0, hourlyRate = 50.0, totalEarnings = 300.0, isPaid = true),
            WorkEntry(category = "מסעדה", date = mid - 86_400_000L + 18 * 3_600_000L, isTimeRange = true, startTime = "18:00", endTime = "01:00", hours = 7.0, hourlyRate = 0.0, totalEarnings = 0.0, payKnown = false),
            WorkEntry(category = "שיעורים", date = mid - 2 * 86_400_000L, isTimeRange = false, hours = 2.5, hourlyRate = 0.0, totalEarnings = 0.0, payKnown = false, bonus = 20.0),
            WorkEntry(category = "הובלות", date = mid - 3 * 86_400_000L, isTimeRange = false, hours = 0.0, hourlyRate = 0.0, totalEarnings = 0.0, payKnown = false, kind = WorkEntry.KIND_JOB, notes = "פירוק ארון"),
            WorkEntry(category = "הובלות", date = mid - 4 * 86_400_000L, isTimeRange = false, hours = 3.0, hourlyRate = 0.0, totalEarnings = 180.0, kind = WorkEntry.KIND_JOB, notes = "הובלת מקרר", currency = "$"),
        ).forEach { dao.insertEntry(it) }
        dao.getEntriesList()
    }

    @Test fun historySelectionBulkRateNeverTouchesKnownOrJobs() {
        val vm = model()
        seed()
        val state = seededHistory()
        var entries by mutableStateOf(rows())
        host {
            KisHistory(state, true, entries, categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {})
        }
        ui.onNodeWithTag("history_total").assertTextContains("₪300", substring = true).assertTextContains("$180", substring = true)
        ui.onNodeWithTag("pending_flag").assertTextContains("2 משמרות", substring = true)
        shot("history")
        val pendingShift = entries.first { !it.payKnown && it.category == "מסעדה" }
        ui.onNodeWithTag("work_entry_card_${pendingShift.id}").performScrollTo().performTouchInput { longClick() }
        ui.onNodeWithTag("selection_count").assertTextEquals("נבחרו 1")
        // The tap action itself: a card scrolled to the list's edge can sit under the selection bar in Robolectric's layout.
        entries.filter { it.id != pendingShift.id }.forEach { ui.onNodeWithTag("work_entry_card_${it.id}").performScrollTo().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick) }
        ui.onNodeWithTag("selection_count").assertTextEquals("נבחרו 5")
        ui.onNodeWithTag("selection_bulk_rate").assertTextContains("2", substring = true)
        shot("history-selection")
        ui.onNodeWithTag("selection_bulk_rate").performClick()
        ui.onNodeWithTag("bulk_rate_input").performTextReplacement("40")
        ui.onNodeWithTag("rate_sheet").assertExists()
        shot("history-bulk-rate")
        ui.onNodeWithTag("bulk_rate_apply").performClick()
        waitFor(5_000) { rows().count { it.payKnown } == 4 }
        val after = rows().associateBy { it.id }
        val restaurant = after.getValue(pendingShift.id)
        assertEquals(280.0, restaurant.totalEarnings, 0.0); assertEquals(40.0, restaurant.hourlyRate, 0.0)
        val lesson = after.values.first { it.category == "שיעורים" }
        assertEquals(120.0, lesson.totalEarnings, 0.0) // 2.5 × 40 + 20 bonus
        assertEquals(300.0, after.values.first { it.isPaid }.totalEarnings, 0.0)
        assertFalse(after.values.first { it.notes == "פירוק ארון" }.payKnown)
        assertEquals(180.0, after.values.first { it.notes == "הובלת מקרר" }.totalEarnings, 0.0)
        ui.runOnIdle { entries = rows() }
        // Filters: "בלי תעריף" shows only what is still missing.
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("history_status_PENDING").performClick()
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onNodeWithTag("work_entry_card_${pendingShift.id}").assertDoesNotExist()
        ui.onNodeWithText("קבלנות: פירוק ארון", substring = true).assertExists()
        // Sort and copy menus stay reachable.
        // Order lives in the same one panel.
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("sort_ADDED").performClick()
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onNodeWithTag("history_scope").assertTextContains("לפי סדר ההוספה", substring = true)
        // Copying lives only in the long-press selection, as an Excel table (owner 2026-11-25).
        ui.onNodeWithTag("copy_menu_btn").assertDoesNotExist()
        // Owner 2026-11-24: every fixed button on the title's line, the title in one piece.
        val titleBox = ui.onNodeWithTag("history_title").getUnclippedBoundsInRoot()
        listOf("history_search_button", "history_filters", "history_share").forEach { tag ->
            val b = ui.onNodeWithTag(tag).assertIsDisplayed().getUnclippedBoundsInRoot()
            assertTrue("$tag on the title line", b.top < titleBox.bottom && b.bottom > titleBox.top)
        }
    }

    @Test fun longPressForgetsASavedWorkerButNotHistory() {
        val vm = model()
        val past = WorkEntry(category = "מסעדה", date = day - 86_400_000L, isTimeRange = false, hours = 4.0, hourlyRate = 50.0, totalEarnings = 200.0, isGroupShift = true,
            groupWorkersJson = """[{"name":"יוסי","hours":4,"isPaid":false}]""")
        runBlocking { dao.insertWorker(WorkerDirectory(name = "יוסי")); dao.insertEntry(past) }
        host {
            KisEditorPage(vm, EntryDraft(category = "מסעדה", rate = "50", currency = "₪", start = "09:00", end = "13:00", day = day), null, categories, rows(),
                runBlocking { dao.getWorkersList() }, onClose = {}, onSaved = { _, _ -> }, onDeleted = {})
        }
        ui.onNodeWithTag("editor_team").performClick()
        // The long-press action itself (the same one TalkBack uses); the gesture is covered on device.
        ui.onNodeWithTag("add_worker_יוסי").performScrollTo().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnLongClick)
        try { waitFor(5_000) { ui.onAllNodesWithTag("forget_worker_confirm").fetchSemanticsNodes().isNotEmpty() } }
        catch (e: Throwable) { shot("forget-worker-failed"); throw e }
        ui.onNodeWithTag("forget_worker_confirm").performClick()
        waitFor(5_000) { runBlocking { dao.getWorkersList() }.isEmpty() }
        // The past group shift still lists the worker.
        assertTrue(rows().single().groupWorkersJson.contains("יוסי"))
    }

    @Test fun searchHasSeparateClearAndClose() {
        val vm = model()
        seed()
        val state = seededHistory().apply { searching = true }
        host { KisHistory(state, true, rows(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {}) }
        ui.onNodeWithTag("history_search_input").performTextInput("ארון")
        ui.onNodeWithText("קבלנות: פירוק ארון", substring = true).assertExists()
        ui.onNodeWithTag("history_search_clear").performClick()
        ui.onNodeWithTag("history_search_input").assertExists()
        assertEquals("", state.query)
        ui.onNodeWithTag("history_search_close").performClick()
        ui.onNodeWithTag("history_search_input").assertDoesNotExist()
        ui.onNodeWithTag("history_query_chip").assertDoesNotExist()
        // A closed search that still filters stays visible as a chip: tap to edit, ✕ to clear.
        ui.runOnIdle { state.query = "ארון" }
        ui.onNodeWithTag("history_query_chip").onChildren().onFirst().assertTextContains("ארון", substring = true)
        shot("history-search-chip")
        ui.onNodeWithTag("history_query_chip").onChildren().onFirst().performClick()
        ui.onNodeWithTag("history_search_input").assertExists()
        ui.onNodeWithTag("history_search_close").performClick()
        ui.onNodeWithTag("history_query_clear").performClick()
        assertEquals("", state.query)
        ui.onNodeWithTag("history_query_chip").assertDoesNotExist()
    }

    /** M-46: a search with no result says so once (no "0 משמרות · —" card above it); clearing it brings the total back. */
    @Test fun emptySearchShowsNoZeroTotalCard() {
        val vm = model()
        seed()
        val state = seededHistory().apply { searching = true }
        host { KisHistory(state, true, rows(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {}) }
        ui.onNodeWithTag("history_total").assertExists()
        ui.onNodeWithTag("history_search_input").performTextInput("zz-no-such-shift")
        ui.onNodeWithText("אין משמרות להצגה").assertExists()
        ui.onNodeWithTag("history_total").assertDoesNotExist()
        ui.onNodeWithTag("history_search_clear").performClick()
        assertEquals("", state.query)
        ui.onNodeWithTag("history_total").assertExists()
        ui.onNodeWithText("אין משמרות להצגה").assertDoesNotExist()
    }

    @Test fun currencySelectionIsExplicitInBothThemes() {
        var currency by mutableStateOf("₪")
        var dark by mutableStateOf(false)
        ui.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(darkOverride = dark) { CurrencyToggle(currency, { currency = it }, "fb23_currency") }
            }
        }
        listOf(false, true).forEach { mode ->
            ui.runOnIdle { dark = mode }
            listOf("₪", "$").forEach { selected ->
                ui.onNodeWithTag("fb23_currency_$selected").performClick().assertIsSelected()
                ui.onNodeWithTag("fb23_currency_${if (selected == "₪") "$" else "₪"}").assertIsNotSelected()
                shot("fb23-currency-$mode-${if (selected == "₪") "ils" else "usd"}")
            }
        }
    }

    @Test fun detailActionsAreLargeAndDistinct() = detailActions(false)
    @Test fun detailActionsAreLargeAndDistinctDark() = detailActions(true)

    private fun detailActions(dark: Boolean) {
        val entry = WorkEntry(id = 71, category = "מסעדה", date = day, isTimeRange = true, startTime = "22:00", endTime = "06:00", hours = 7.5, hourlyRate = 45.75,
            totalEarnings = 343.12, bonus = 0.0, currency = "$", notes = "לילה עם הפסקה")
        var paid = 0; var edited = 0; var shared = 0; var deleted = 0
        host(dark) {
            ShiftDetailContent(entry, categories, onPaid = { paid++ }, onEdit = { edited++ }, onShare = { shared++ }, onDelete = { deleted++ }, onCompleteRate = {}, group = {})
        }
        ui.onNodeWithTag("detail_amount", useUnmergedTree = true).assertTextEquals("$343.12")
        ui.onNodeWithTag("detail_hours", useUnmergedTree = true).assertTextContains("למחרת", substring = true)
        val tags = listOf("edit_entry_btn_71", "share_entry_btn_71", "delete_entry_btn_71")
        val bounds = tags.map { ui.onNodeWithTag(it).assertIsDisplayed().assertHeightIsAtLeast(48.dp).assertWidthIsAtLeast(48.dp).getUnclippedBoundsInRoot() }
        bounds.zipWithNext().forEach { (a, b) -> assertTrue("one compact row, RTL", a.top == b.top && a.left >= b.right) }
        tags.forEach { ui.onNodeWithTag(it).performClick() }
        assertEquals(listOf(1, 1, 1), listOf(edited, shared, deleted))
        ui.onNodeWithTag("copy_entry_btn_71").assertDoesNotExist()
        ui.onNodeWithTag("toggle_payment_71").performClick()
        assertEquals(1, paid)
        shot(if (dark) "detail-dark" else "detail")
    }

    @Test fun homeShowsTodayWeekAndAllTimeWithoutFutureOrUnknownPay() {
        val now = System.currentTimeMillis()
        val today = EntryDraft.startOfDay(now) + 60_000L
        runBlocking {
            dao.insertEntry(WorkEntry(category = "מסעדה", date = today, isTimeRange = false, hours = 6.0, hourlyRate = 50.0, totalEarnings = 300.0))
            dao.insertEntry(WorkEntry(category = "שיעורים", date = today, isTimeRange = false, hours = 2.0, hourlyRate = 0.0, totalEarnings = 0.0, payKnown = false))
            // Hours-only shifts are stored at noon: they count today even in the morning.
            dao.insertEntry(WorkEntry(category = "מסעדה", date = EntryDraft.startOfDay(now) + 12 * 3_600_000L, isTimeRange = false, hours = 1.0, hourlyRate = 50.0, totalEarnings = 50.0))
            dao.insertEntry(WorkEntry(category = "הובלות", date = now - 40 * 86_400_000L, isTimeRange = false, hours = 3.0, hourlyRate = 0.0, totalEarnings = 180.0, kind = WorkEntry.KIND_JOB, currency = "$"))
            dao.insertEntry(WorkEntry(category = "מסעדה", date = now - 50 * 86_400_000L, isTimeRange = false, hours = 2.0, hourlyRate = 50.0, totalEarnings = 100.0))
            // Planned for later: never counted as earned.
            dao.insertEntry(WorkEntry(category = "מסעדה", date = now + 3 * 86_400_000L, isTimeRange = false, hours = 5.0, hourlyRate = 50.0, totalEarnings = 250.0))
        }
        var dark by mutableStateOf(false)
        ui.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(darkOverride = dark) {
                    Box(Modifier.fillMaxSize().background(Kis.colors.bg)) { KisHome(rows(), categories, null, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}) }
                }
            }
        }
        ui.onNodeWithTag("home_hero").assertIsDisplayed()
        ui.onNodeWithTag("home_total_₪", useUnmergedTree = true).assertTextEquals("₪350")
        ui.onNodeWithTag("home_week_count").assertTextEquals("3 משמרות השבוע")
        ui.onNodeWithTag("home_today_₪", useUnmergedTree = true).assertTextEquals("₪350")
        ui.onNodeWithTag("home_all_₪", useUnmergedTree = true).assertTextEquals("₪450")
        ui.onNodeWithTag("home_all_$", useUnmergedTree = true).assertTextEquals("$180")
        ui.onNodeWithTag("home_all_count", useUnmergedTree = true).assertTextEquals("5 משמרות")
        ui.onNodeWithTag("pending_flag").assertIsDisplayed()
        ui.onNodeWithTag("live_shift_fab").assertIsDisplayed()
        shot("home-light")
        ui.runOnIdle { dark = true }
        shot("home-dark")
    }

    @Test fun noTodayTileUntilTheFirstShiftAndEachCurrencyGetsItsOwnTile() = emptyTodayFlow(false, "360")
    @Test @Config(qualifiers = "w411dp-h891dp-xxhdpi") fun noTodayTileUntilTheFirstShiftAndEachCurrencyGetsItsOwnTileDark411() = emptyTodayFlow(true, "411")

    private fun emptyTodayFlow(dark: Boolean, size: String) {
        val now = System.currentTimeMillis()
        runBlocking {
            dao.insertEntry(WorkEntry(category = "מסעדה", date = now - 20 * 86_400_000L, isTimeRange = false, hours = 8.0, hourlyRate = 0.0, totalEarnings = 7468.33))
            dao.insertEntry(WorkEntry(category = "הובלות", date = now - 30 * 86_400_000L, isTimeRange = false, hours = 3.0, hourlyRate = 0.0, totalEarnings = 1117.75, kind = WorkEntry.KIND_JOB, currency = "$"))
        }
        var entries by mutableStateOf(rows())
        host(dark) { KisHome(entries, categories, null, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}) }
        ui.onNodeWithTag("home_today").assertDoesNotExist()
        ui.onNodeWithTag("home_all_₪", useUnmergedTree = true).assertTextEquals("₪7,468.33")
        ui.onNodeWithTag("home_all_$", useUnmergedTree = true).assertTextEquals("$1,117.75")
        ui.onNodeWithTag("home_all_tile_$").assertIsDisplayed()
        ui.onNodeWithTag("home_all_count", useUnmergedTree = true).assertTextEquals("2 משמרות")
        shot("home-today-zero-$size")
        runBlocking { dao.insertEntry(WorkEntry(category = "מסעדה", date = EntryDraft.startOfDay(now) + 60_000L, isTimeRange = false, hours = 6.0, hourlyRate = 50.0, totalEarnings = 300.0)) }
        ui.runOnIdle { entries = rows() }
        ui.onNodeWithTag("home_today_₪", useUnmergedTree = true).assertTextEquals("₪300")
        // Today's number is the bigger one in the row.
        val todayH = ui.onNodeWithTag("home_today_₪", useUnmergedTree = true).fetchSemanticsNode().size.height
        val allH = ui.onNodeWithTag("home_all_₪", useUnmergedTree = true).fetchSemanticsNode().size.height
        assert(todayH > allH) { "today $todayH should be taller than all-time $allH" }
        ui.onNodeWithTag("home_all_tile_$").assertDoesNotExist()
        ui.onNodeWithTag("home_all_$", useUnmergedTree = true).assertTextEquals("$1,117.75")
        shot("home-today-shift-$size")
    }

    private fun assertTime(which: String, hhmm: String) {
        hhmm.replace(":", "").forEachIndexed { i, digit -> ui.onNodeWithTag("clock_${which}_d$i").assertTextEquals(digit.toString()) }
    }
    /** Types into whatever the page focused for the phone's keyboard (the hidden field of the value being typed). */
    private fun type(text: String) = ui.onNode(isFocused()).performTextInput(text)

    /** One digit of a time changes in place (05:30 → 05:35 without typing the whole time again); a new shift shows both times, 4 hours apart. */
    @Test fun aTimeIsEditedDigitByDigitAndANewShiftShowsBothTimes() {
        val fresh = EntryDraft.new(categories[0], "₪", day)
        assertEquals(EntryDraft.defaultStart(fresh.end), fresh.start)
        assertEquals(240, (com.example.domain.V2Rules.toMinutes(fresh.end) - com.example.domain.V2Rules.toMinutes(fresh.start!!) + 1440) % 1440)
        val vm = model()
        host {
            KisEditorPage(vm, fresh.copy(start = "05:30", end = "09:30"), null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {})
        }
        ui.onNodeWithTag("clock_start_d3").performClick()
        ui.onNodeWithTag("entry_time_next").assertIsFocused()
        ui.onNodeWithTag("clock_start_d3").assertIsSelected()
        ui.onNodeWithTag("clock_start_d2").assertIsNotSelected()
        type("5")
        assertTime("start", "05:35")
        // It stays on the start time; the end time is a tap on its first digit: "1", "0" makes 10:30.
        ui.onNodeWithTag("entry_time_next").assertIsFocused()
        ui.onNodeWithTag("clock_end_d0").performClick()
        ui.onNodeWithTag("clock_end_d0").assertIsSelected()
        type("10")
        assertTime("end", "10:30")
        ui.onNodeWithTag("editor_meta").assertTextContains("4:55 שעות", substring = true)
        // An hour that cannot be (2 then 5) is refused; the digit stays as it was.
        ui.onNodeWithTag("clock_end_d0").performClick()
        type("25")
        assertTime("end", "20:30")
        shot("editor-digit-typing")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("nudge_start_15").assertIsDisplayed()
        shot("editor-both-times")
    }

    @Test fun storedInfiniteTeamRateShowsUnknownPayWithoutChangingHistory() {
        val entry = WorkEntry(id = 92, category = "אירועים", date = day, isTimeRange = false, hours = 2.0,
            hourlyRate = 50.0, totalEarnings = 123.45, isGroupShift = true, employerRate = 65.0,
            groupWorkersJson = """[{"name":"נועה","hours":2,"workerRate":"Infinity","future":{"keep":true}}]""")
        runBlocking { dao.insertEntry(entry) }
        val vm = model()
        host { ShiftDetailSheet(entry, categories, vm, onDismiss = {}, onEdit = {}, onDeleted = {}, onMessage = {}) }
        ui.onNodeWithTag("group_worker_pay_0").performScrollTo().assertTextEquals("שכר לא ידוע")
        ui.onNodeWithTag("group_employer_due").assertDoesNotExist()
        assertEquals(entry, rows().single())
    }

    /**
     * M-34 text scaling: at 130% and 200% text on a 360dp phone, the live card keeps its clock, money and both buttons,
     * and the group details keep every total and the worker actions. Screenshots go to the CI log for review.
     */
    @Test fun largeTextKeepsTheLiveCardAndGroupDetailsWhole() {
        val team = """[{"name":"מנחם מענדל שניאורסון","hours":5.0,"isPaid":false,"workerRate":50.0},{"name":"יוסי","hours":4.0,"isPaid":true,"workerRate":50.0}]"""
        val entry = WorkEntry(id = 91, category = "אירועים", date = day, isTimeRange = false, hours = 5.0, hourlyRate = 70.0, totalEarnings = 370.0, bonus = 20.0, currency = "₪",
            isGroupShift = true, employerRate = 70.0, workerRate = 50.0, groupWorkersJson = team, passThrough = 45.0)
        runBlocking { dao.insertEntry(entry) }
        val vm = model()
        // One setContent per test (Compose test rule): the text scale and the screen are state, changed between the checks.
        var scale by mutableStateOf(1.3f)
        var screen by mutableStateOf(0)
        val started = System.currentTimeMillis() - 90 * 60_000L
        ui.setContent {
            val base = LocalDensity.current
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(base.density, scale)) {
                KisTheme(darkOverride = false) { Box(Modifier.fillMaxSize().background(Kis.colors.bg)) {
                    if (screen == 0) KisHome(emptyList(), categories, LiveShift(started, "שיעורים פרטיים", 40.0, "₪"), 80.dp, {}, {}, {}, {}, {}, {}, {}, {})
                    else ShiftDetailSheet(entry, categories, vm, onDismiss = {}, onEdit = {}, onDeleted = {}, onMessage = {})
                } }
            }
        }
        for (s in listOf(1.3f, 2.0f)) {
            ui.runOnIdle { scale = s; screen = 0 }; ui.waitForIdle()
            ui.mainClock.autoAdvance = false; ui.mainClock.advanceTimeBy(1_500)
            listOf("active_shift_timer", "active_shift_money", "live_shift_stop", "cancel_active_shift").forEach { ui.onNodeWithTag(it, useUnmergedTree = true).performScrollTo().assertIsDisplayed() }
            ui.onNodeWithTag("live_shift_stop").assertHeightIsAtLeast(KisMinTouch)
            shot("scale-${(s * 100).toInt()}-live")
            ui.mainClock.autoAdvance = true
            ui.runOnIdle { screen = 1 }; ui.waitForIdle()
            listOf("detail_amount", "group_profit", "group_my_net", "group_team_pay", "group_employer_due", "group_summary_share", "group_worker_more_0", "group_worker_paid_1")
                .forEach { ui.onNodeWithTag(it, useUnmergedTree = true).performScrollTo().assertIsDisplayed() }
            shot("scale-${(s * 100).toInt()}-group")
        }
    }

    /** The November review requires 48dp for Android controls. */
    @Test fun touchTargetMinimumIsOneConstant() {
        assertEquals(48f, KisMinTouch.value, 0f)
    }

    /** With a rate the live bar counts money to the agora; the clock moves below it. Without one, the bar keeps the clock. */
    @Test fun liveShiftShowsTheMoneyEarnedSoFar() {
        var live by mutableStateOf(LiveShift(System.currentTimeMillis() - 90 * 60_000L, "מסעדה", 40.0, "₪"))
        host { KisHome(emptyList(), categories, live, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}) }
        ui.mainClock.autoAdvance = false
        ui.mainClock.advanceTimeBy(1_500)
        ui.onNodeWithTag("active_shift_money", useUnmergedTree = true).assertTextContains("₪60.0", substring = true)
        ui.onNodeWithTag("active_shift_timer", useUnmergedTree = true).assertTextContains("1:30:", substring = true)
        shot("home-live-money")
        ui.runOnIdle { live = live.copy(rate = 0.0) }
        ui.mainClock.advanceTimeBy(1_500)
        ui.onNodeWithTag("active_shift_money", useUnmergedTree = true).assertDoesNotExist()
        ui.onNodeWithTag("active_shift_timer", useUnmergedTree = true).assertTextContains("1:30:", substring = true)
    }

    @Test fun weeklyPlanFromEditorIsCreatedWithItsDaysAndPreview() {
        val vm = model()
        var closed = false
        host {
            KisEditorPage(vm, EntryDraft(category = "מסעדה", rate = "50", currency = "₪", start = "09:00", end = "17:00", day = day), null, categories, emptyList(), emptyList(),
                onClose = { closed = true }, onSaved = { _, _ -> }, onDeleted = {})
        }
        // "חוזרת כל שבוע" is a square on the date/rate row; it opens a sheet that explains it and holds the switch and days.
        ui.onNodeWithTag("editor_repeat").performScrollTo().performClick()
        ui.onNodeWithTag("repeat_explain").assertDoesNotExist()
        ui.onNodeWithTag("repeat_switch").performScrollTo().performClick()
        val weekday = weekdayOf(day)
        ui.onNodeWithTag("repeat_day_$weekday").performScrollTo().assertIsSelected()
        // Today plus eight weeks: nine days, nothing overlaps.
        ui.onNodeWithTag("repeat_preview").performScrollTo().assertTextEquals("9 משמרות ייכנסו ללוח")
        shot("editor-repeat-sheet")
        ui.onNodeWithTag("repeat_done").performScrollTo().performClick()
        ui.onNodeWithTag("repeat_sheet").assertDoesNotExist()
        ui.onNodeWithTag("editor_repeat").assertIsSelected()
        ui.onNodeWithTag("save_shift_button").assertTextContains("יצירת הסדרה", substring = true)
        shot("editor-repeat")
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { closed }
        val s = runBlocking { dao.getSeries() }.single()
        assertEquals("מסעדה", s.category); assertEquals(com.example.domain.V2Plan.mask(setOf(weekday)), s.daysMask)
        assertEquals("09:00", s.startTime); assertEquals("17:00", s.endTime); assertEquals(50.0, s.hourlyRate!!, 0.0)
        assertEquals(com.example.domain.V2Plan.dateOf(day), s.fromDate); assertEquals(isoDayPlus(day, 56), s.untilDate)
        // Only today can already have ended; it is then recorded once, as a normal shift.
        assertTrue(rows().size <= 1)
        rows().forEach { assertEquals("${s.id}@${s.fromDate}", it.seriesKey); assertTrue(it.autoConfirmed) }
    }

    @Test fun plannedShiftsShowOnHomeAndInTheirOwnHistoryViewOnly() {
        val vm = model()
        seed()
        val now = System.currentTimeMillis()
        val series = com.example.data.ShiftSeries("plan-1", "מסעדה", com.example.domain.V2Plan.mask((0..6).toSet()), "09:00", "17:00", 50.0, "₪",
            isoDayPlus(now, -2), isoDayPlus(now, 10))
        val plans = com.example.domain.V2Plan.occurrences(listOf(series), emptyList(), emptySet(), isoDayPlus(now, -2), isoDayPlus(now, 10), now)
        val worked = mutableListOf<String>(); val skipped = mutableListOf<String>()
        val actions = PlanActions(worked = { worked += it.key }, skip = { skipped += it.key }, hours = {}, share = {})
        val state = seededHistory()
        var page by mutableStateOf(0)
        host {
            if (page == 0) KisHome(rows(), categories, null, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}, plans = plans, planActions = actions, onAllPlans = { state.planned = true; page = 1 })
            else KisHistory(state, true, rows(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {}, plans = plans, planActions = actions)
        }
        // Home: what ended waits first; the totals never include plans.
        ui.onNodeWithTag("next_up").performScrollTo().assertExists()
        val waiting = plans.first { it.status == com.example.domain.V2Plan.Status.AWAITING }
        ui.onNodeWithTag("planned_card_${waiting.key}").performScrollTo().performClick()
        ui.onNodeWithTag("plan_worked_${waiting.key}").performClick()
        ui.onNodeWithTag("plan_skip_${waiting.key}").performClick()
        assertEquals(listOf(waiting.key), worked); assertEquals(listOf(waiting.key), skipped)
        shot("home-planned")
        ui.onNodeWithTag("next_up_all").performScrollTo().performClick()
        // History: the planned view lists plans only, without totals, copy or Excel.
        ui.onNodeWithTag("history_filters").assertExists()
        ui.onNodeWithTag("history_total").assertDoesNotExist()
        ui.onNodeWithTag("copy_menu_btn").assertDoesNotExist()
        ui.onNodeWithTag("history_scroll_container").performScrollToNode(hasTestTag("planned_card_${plans.last().key}"))
        shot("history-planned")
        ui.onNodeWithTag("history_scroll_container").performScrollToIndex(0)
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("history_worked").performClick()
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onNodeWithTag("history_total").assertTextContains("₪300", substring = true)
        ui.onAllNodesWithTag("planned_card_${plans.last().key}").assertCountEquals(0)
    }

    @Test fun futureShiftIsPlannedEverywhereAndNeverInTotals() {
        val vm = model()
        val now = System.currentTimeMillis()
        val todayRow = WorkEntry(category = "מסעדה", date = day + 60_000L, isTimeRange = false, hours = 2.0, hourlyRate = 50.0, totalEarnings = 100.0)
        val future = WorkEntry(category = "מסעדה", date = EntryDraft.startOfDay(now + 3 * 86_400_000L) + 12 * 3_600_000L, isTimeRange = false, hours = 5.0, hourlyRate = 50.0, totalEarnings = 250.0)
        runBlocking { dao.insertEntry(todayRow); dao.insertEntry(future) }
        val futureId = rows().first { it.totalEarnings == 250.0 }.id
        val state = HistoryUi()
        var page by mutableStateOf(0)
        host {
            if (page == 0) KisHome(rows(), categories, null, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}, onAllPlans = { state.planned = true; page = 1 })
            else KisHistory(state, true, rows(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {})
        }
        // Home: the future shift waits under "הבא בתור", marked as planned, and is not in today's or the week's money.
        ui.onNodeWithTag("next_entry_$futureId").performScrollTo().assertExists()
        // Marked as planned, and listed once: "אחרונות" leaves out what "הבא בתור" already shows (M-46).
        ui.onAllNodesWithTag("planned_tag_$futureId", useUnmergedTree = true).assertCountEquals(1)
        ui.onAllNodesWithTag("recent_shift_card_$futureId").assertCountEquals(0)
        ui.onNodeWithTag("recent_shift_card_${rows().first { it.totalEarnings == 100.0 }.id}").assertExists()
        ui.onNodeWithTag("home_today_₪", useUnmergedTree = true).assertTextEquals("₪100")
        shot("home-future")
        ui.onNodeWithTag("next_up_all").performScrollTo().performClick()
        // History: "מתוכנן" holds it; "עבדתי" and its total never include it.
        ui.onNodeWithTag("history_filters").assertExists()
        ui.onNodeWithTag("planned_entry_$futureId").assertExists()
        shot("history-planned-future")
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("history_worked").performClick()
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onAllNodesWithTag("work_entry_card_$futureId").assertCountEquals(0)
        if (HistoryFilter.monthKey(future.date) == HistoryFilter.monthKey(now))
            ui.onNodeWithTag("history_total").assertTextContains("₪100", substring = true)
    }

    @Test fun historyShowsAllDatesByDefaultWithOnePanelButton() {
        val vm = model()
        val old = WorkEntry(category = "מסעדה", date = day - 120 * 86_400_000L, isTimeRange = false, hours = 3.0, hourlyRate = 50.0, totalEarnings = 150.0)
        val recent = WorkEntry(category = "מסעדה", date = day + 60_000L, isTimeRange = false, hours = 2.0, hourlyRate = 50.0, totalEarnings = 100.0)
        runBlocking { dao.insertEntry(old); dao.insertEntry(recent) }
        host { KisHistory(HistoryUi(), true, rows(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {}) }
        ui.onNodeWithTag("history_scope").assertTextContains("כל התאריכים", substring = true)
        ui.onNodeWithTag("history_total").assertTextContains("₪250", substring = true)
        ui.onAllNodesWithTag("history_sort").assertCountEquals(0)
        ui.onAllNodesWithTag("history_reset").assertCountEquals(0)
        // One panel: dates, order and filters, with the count it will show.
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("period_MONTH").performClick()
        ui.onNodeWithTag("filters_apply").assertTextContains("משמרת אחת", substring = true)
        shot("history-filters-panel")
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onNodeWithTag("history_total").assertTextContains("₪100", substring = true)
        ui.onNodeWithTag("history_reset").performClick()
        ui.onNodeWithTag("history_total").assertTextContains("₪250", substring = true)
        shot("history-all-dates")
    }

    @Test fun plannedViewIsAlwaysThereAndExplainsWhenEmpty() {
        val vm = model()
        val state = HistoryUi()
        host { KisHistory(state, true, emptyList(), categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {}) }
        ui.onNodeWithTag("history_planned").assertDoesNotExist()
        ui.onNodeWithTag("history_filters").performClick()
        ui.onNodeWithTag("history_planned").assertHeightIsAtLeast(48.dp).performClick()
        ui.onNodeWithTag("filters_apply").performClick()
        ui.onNodeWithTag("planned_empty").assertExists()
        ui.onNodeWithText("חוזרת כל שבוע", substring = true).assertExists()
    }

    private fun shownSlide() = listOf("intro", "hours", "places", "persona", "longest", "days", "hour", "money", "card").map { "story_$it" }
        .filter { ui.onAllNodesWithTag(it).fetchSemanticsNodes().isNotEmpty() } + ui.onNodeWithTag("story_root").fetchSemanticsNode().config
            .getOrElse(androidx.compose.ui.semantics.SemanticsProperties.StateDescription) { "?" }

    @Test fun storyRecapMovesOnHidesTheAmountAndSharesACardWithAmounts() {
        seed()
        var closed = false
        ui.mainClock.autoAdvance = false
        host { KisStory(com.example.domain.V2Summary.monthScope(HistoryFilter.monthKey(mid)), rows(), categories, onClose = { closed = true }, onMessage = {}) }
        ui.mainClock.advanceTimeBy(1_000)
        ui.onNodeWithTag("story_intro").assertExists()
        runCatching { ui.onNodeWithTag("story_root").captureRoboImage(filePath = "/tmp/kis-story-intro.png") }
        // It moves on by itself.
        ui.mainClock.advanceTimeBy(6_500)
        ui.onNodeWithTag("story_hours").assertExists()
        // A state change with nothing animating reaches the screen once the main looper runs (Robolectric's paused looper).
        fun settle() { org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); ui.mainClock.advanceTimeBy(800) }
        fun next() { ui.onNodeWithTag("story_next").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick); settle() }
        // Every slide on the way is kept as a picture for review.
        repeat(10) {
            if (ui.onAllNodesWithTag("story_money").fetchSemanticsNodes().isEmpty()) {
                ui.mainClock.advanceTimeBy(700)
                shownSlide().firstOrNull { it.startsWith("story_") }?.let { tag -> runCatching { ui.onNodeWithTag("story_root").captureRoboImage(filePath = "/tmp/kis-$tag.png") } }
                next()
            }
        }
        fun prev() { ui.onNodeWithTag("story_prev").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick); settle() }
        prev()
        assertEquals("back from the amount", listOf("story_hour"), shownSlide().dropLast(1))
        next()
        assertEquals(2, ui.onAllNodesWithTag("story_money_hidden", useUnmergedTree = true).fetchSemanticsNodes().size)
        ui.onNodeWithText("₪300", substring = true).assertDoesNotExist()
        ui.onNodeWithTag("story_reveal").performClick(); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); ui.mainClock.advanceTimeBy(100)
        ui.onNodeWithTag("story_money_₪", useUnmergedTree = true).assertExists()
        next()
        ui.onNodeWithTag("story_card").assertExists()
        ui.onNodeWithText("₪300", substring = true).assertExists()
        ui.onNodeWithTag("story_copy").assertExists()
        prev()
        assertEquals("back from the card at once ${shownSlide()}", listOf("story_money"), shownSlide().dropLast(1))
        next()
        // The card waits; going back still works after a while; forward from the card closes.
        ui.mainClock.advanceTimeBy(10_000)
        assertEquals(listOf("story_card"), shownSlide().dropLast(1))
        prev()
        assertEquals("back from the card after waiting (closed=$closed)", listOf("story_money"), shownSlide().dropLast(1))
        next()
        runCatching { ui.onNodeWithTag("story_root").captureRoboImage(filePath = "/tmp/kis-story-card.png") }
        next()
        assertTrue(closed)
        // The shared picture is drawn on its own, with the amounts and only the facts the story showed; it grows with them.
        val s = com.example.domain.V2Summary.summary(rows().map { com.example.domain.V2Summary.row(it) }, com.example.domain.V2Summary.monthScope(HistoryFilter.monthKey(mid)),
            com.example.domain.V2Summary.today())
        val cells = posterCells(s, "ינשוף לילה", com.example.domain.V2Summary.slides(s).toSet())
        assertTrue(cells.none { (_, v) -> v == "—" })
        assertTrue(cells.any { (k, _) -> k == "סכום (₪)" })
        val card = cardBitmap(app, "אוקטובר 2026", cells)
        assertEquals(1080, card.width); assertTrue(card.height >= 1080)
        java.io.File("/tmp/kis-share-card.png").outputStream().use { card.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
    }

    /** One short shift: a short, correct story (no type, rhythm or "busiest hour" from one data point) and a card without empty cells. */
    @Test fun aThinMonthTellsAShortTrueStory() {
        runBlocking { dao.insertEntry(WorkEntry(category = "מסעדה", date = mid, isTimeRange = true, startTime = "17:00", endTime = "19:30", hours = 2.5, hourlyRate = 40.0, totalEarnings = 100.0)) }
        ui.mainClock.autoAdvance = false
        val scope = com.example.domain.V2Summary.monthScope(HistoryFilter.monthKey(mid))
        host { KisStory(scope, rows(), categories, onClose = {}, onMessage = {}) }
        ui.mainClock.advanceTimeBy(7_500)
        ui.onNodeWithTag("story_hours").assertExists()
        ui.onNodeWithTag("story_hours_value", useUnmergedTree = true).assertTextEquals("2:30")
        ui.onNodeWithText("שעות עבודה במשמרת אחת.").assertExists()
        runCatching { ui.onNodeWithTag("story_root").captureRoboImage(filePath = "/tmp/kis-story-thin-hours.png") }
        val s = com.example.domain.V2Summary.summary(rows().map { com.example.domain.V2Summary.row(it) }, scope, com.example.domain.V2Summary.today())
        assertEquals(listOf("intro", "hours", "money", "card"), com.example.domain.V2Summary.slides(s))
        assertEquals(listOf("סכום (₪)" to "₪100", "שעות" to "2:30", "משמרות" to "1", "מקום מוביל" to "מסעדה"), posterCells(s, null, com.example.domain.V2Summary.slides(s).toSet()))
    }

    @Test fun bellSheetListsRecentAndOpensTheirMonth() {
        val vm = model()
        val plan = vm.planSettings
        val now = System.currentTimeMillis()
        (1..25).forEach { plan.addRecent(PlanSettings.Sent("rate", "תזכורת $it", "טקסט", now - 25 + it, "")) }
        assertEquals(PlanSettings.RECENT_MAX, plan.recent.size)
        assertEquals("תזכורת 25", plan.recent.first().title)
        assertTrue(plan.unread)
        var opened: Int? = null
        var settings = false
        host {
            HeaderActions(unread = true, onBell = {})
            NotificationsSheet(vm, onMonth = { opened = it }, onSettings = { settings = true }, onDismiss = {})
        }
        ui.onNodeWithTag("home_bell_dot", useUnmergedTree = true).assertExists()
        assertFalse(plan.unread)
        ui.onNodeWithTag("notify_monthly_switch").assertDoesNotExist()
        ui.onNodeWithTag("recent_note_0").assertExists()
        assertEquals(null, opened)
        ui.onNodeWithTag("notifications_settings").performClick()
        assertTrue(settings)
    }

    /** Nothing stays on the bell forever: one note per new version, gone once installed; other notes go after 14 days. */
    @Test fun bellNotesExpireAndVersionsNeverDouble() {
        val plan = model().planSettings
        val now = 100L * 86_400_000L
        plan.addRecent(PlanSettings.Sent("update", "גרסה 2.0.7 זמינה", "תקציר ישן", now - 3 * 86_400_000L, ""))
        plan.addRecent(PlanSettings.Sent("rate", "תעריף חסר", "טקסט", now - 15 * 86_400_000L, ""))
        plan.addRecent(PlanSettings.Sent("plans", "משמרת נרשמה", "טקסט", now - 86_400_000L, ""))
        plan.addRecent(PlanSettings.Sent("update", "גרסה 2.1 זמינה", "", now - 2 * 86_400_000L, "", code = 42))
        plan.addRecent(PlanSettings.Sent("update", "גרסה 2.1.1 זמינה", "", now - 86_400_000L, "", code = 43))
        assertEquals(listOf("גרסה 2.1.1 זמינה", "משמרת נרשמה"), plan.notes(now = now, installed = 41).map { it.title })
        assertEquals(listOf("משמרת נרשמה"), plan.notes(now = now, installed = 43).map { it.title })
        assertEquals(emptyList<String>(), plan.notes(now = now + 14 * 86_400_000L, installed = 41).map { it.title })
    }

    /** A monthly summary is on the bell only once its recap opened (never September), and new until the recap is watched. */
    @Test fun bellKeepsTheRecapUntilWatched() {
        val plan = model().planSettings
        plan.addRecent(PlanSettings.Sent("monthly", "ספטמבר שלך בכיס מוכן", "טקסט", 1L, "2026-09"))
        plan.addRecent(PlanSettings.Sent("monthly", "אוקטובר שלך בכיס מוכן", "טקסט", 2L, "2026-10"))
        assertEquals(emptyList<String>(), plan.notes("2026-10-29").map { it.month })
        assertEquals(listOf("2026-10"), plan.notes("2026-10-30").map { it.month })
        assertEquals(listOf("2026-10"), plan.notes("2027-05-01").map { it.month })
        assertFalse(plan.notes("2026-10-30").single().opened)
        plan.markOpened("2026-10")
        assertTrue(plan.notes("2026-10-30").single().opened)
        // The seed for the story's words is made once and kept.
        assertEquals(plan.voiceSeed, plan.voiceSeed)
    }

    @Test fun recapArchiveAndHomeOnlyShowOpenedRecaps() {
        seed()
        val scope = com.example.domain.V2Summary.monthScope(HistoryFilter.monthKey(mid))
        val open = com.example.domain.V2Summary.recapDay(scope)
        if (scope >= com.example.domain.V2Summary.FIRST_RECAP) {
            // On Dec 31 the year's recap opens on the same day as December's; only the month recaps are checked here.
            assertEquals(listOf(scope), freshRecaps(rows(), open).filter { it.contains('-') })
            assertEquals(emptyList<String>(), freshRecaps(rows(), "$scope-15"))
        }
        assertEquals(emptyList<String>(), freshRecaps(rows(), "2026-09-30"))
        var opened: String? = null
        host { RecapArchiveSheet(rows(), onStory = { opened = it }, onDismiss = {}, today = maxOf(open, "2026-10-30")) }
        if (scope >= com.example.domain.V2Summary.FIRST_RECAP) { ui.onNodeWithTag("recap_$scope").performClick(); assertEquals(scope, opened) }
        shot("recap-archive")
    }

    @Test fun bellShowsANewVersionWithAnUpdateButton() {
        val vm = model()
        val release = com.example.ui.WorkUpdates.Release(99, "2.0.2", "https://github.com/sholi2157-dev/Salary-calculation/releases/download/x/a.apk", "0".repeat(64), "תיקונים")
        host { NotificationsSheet(vm, onMonth = {}, onSettings = {}, onDismiss = {}, update = release) }
        ui.onNodeWithTag("update_note").assertExists()
        ui.onNodeWithText("גרסה 2.0.2 זמינה").assertExists()
        ui.onNodeWithTag("update_now").assertExists()
        ui.onNodeWithTag("notifications_empty").assertDoesNotExist()
        shot("bell-update")
    }

    /** The update itself: what is new, then (on tap) the download with its percentage; "אחר כך" leaves it for later. */
    @Test fun updateSheetOffersTheVersionAndCanWait() {
        val release = com.example.ui.WorkUpdates.Release(99, "2.0.4", "https://github.com/sholi2157-dev/Salary-calculation/releases/download/x/a.apk", "0".repeat(64),
            "התראות שמגיעות באמת: הסיכום החודשי ב-30 לחודש, משמרת קבועה שהסתיימה וגרסה חדשה.")
        var later = false
        host { UpdateSheet(release, onDismiss = {}, onLater = { later = true }) }
        ui.onNodeWithText("גרסה 2.0.4 זמינה").assertExists()
        ui.onNodeWithTag("update_notes").assertTextContains("הסיכום החודשי", substring = true)
        ui.onNodeWithTag("update_start").assertExists()
        shot("update-sheet")
        ui.onNodeWithTag("update_later").performClick()
        assertTrue(later)
    }

    @Test fun notificationsPromptSaysWhatTheyAreFor() {
        var allowed = false
        host { NotificationsPrompt(onAllow = { allowed = true }, onLater = {}) }
        ui.onNodeWithText("הסיכום החודשי, ב-30 לכל חודש").assertExists()
        shot("notifications-prompt")
        ui.onNodeWithTag("notifications_prompt_allow").performClick()
        assertTrue(allowed)
    }

    @Test fun launchShowsTheSloganThenTakesFirstAndLastName() {
        lateinit var settings: KisSettings
        var done = false
        ui.setContent {
            settings = rememberKisSettings()
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(settings) { KisLaunch(onDone = { done = true }) }
            }
        }
        ui.onNodeWithTag("launch_line_1").assertTextEquals("עיצוב חדש.")
        ui.onNodeWithTag("launch_line_2").assertTextEquals("התחלה חדשה.")
        shot("launch")
        // A real finger moves a little while tapping; the tap must still count.
        ui.onNodeWithTag("launch_next").performTouchInput { down(center); moveBy(androidx.compose.ui.geometry.Offset(3f, 2f)); moveBy(androidx.compose.ui.geometry.Offset(-2f, 1f)); up() }
        ui.onNodeWithTag("launch_done").assertIsNotEnabled()
        ui.onNodeWithTag("launch_first").performTextReplacement("שולי")
        ui.onNodeWithTag("launch_last").performTextReplacement("כהן")
        shot("launch-name")
        ui.onNodeWithTag("launch_done").performTouchInput { down(center); moveBy(androidx.compose.ui.geometry.Offset(2f, -2f)); up() }
        assertTrue(done)
        assertEquals("שולי", settings.name)
        assertEquals("כהן", settings.lastName)
    }

    @Test @Config(qualifiers = "w360dp-h800dp-mdpi") fun settingsTruthLight360() = settingsTruth(false)
    @Test @Config(qualifiers = "w360dp-h800dp-mdpi") fun settingsTruthDark360() = settingsTruth(true)

    private fun settingsTruth(dark: Boolean) {
        val vm = model()
        assertTrue(vm.planSettings.notifyMonthly) // Effective defaults, without saved switches.
        assertFalse(vm.planSettings.notifyRate)
        host(dark) { KisSettingsPage(vm, categories, onClose = {}, onReplayTour = {}) }
        val titles = listOf("משוב ותקלות", "עבודה", "מראה ותחושה", "התראות", "עזרה וכלים", "גיבוי ונתונים", "חשבון")
        val tops = titles.map { ui.onNodeWithTag("settings_section_$it").fetchSemanticsNode().boundsInRoot.top }
        assertEquals(tops.sorted(), tops)
        fun subtitle(text: String) { ui.onNodeWithTag("settings_subtitle_התראות", useUnmergedTree = true).assertTextEquals(text) }
        subtitle("חלקן פועלות")
        shot("settings-truth-${if (dark) "dark" else "light"}-360")
        ui.onNodeWithTag("settings_section_התראות").performScrollTo().performClick()
        val master = ui.onNodeWithTag("notify_all_switch")
        master.assertIsOff().performScrollTo().performClick()
        master.assertIsOn(); subtitle("פועלות")
        master.performScrollTo().performClick()
        master.assertIsOff(); subtitle("כבויות")
        ui.onNodeWithTag("notify_monthly_switch").performScrollTo().performClick()
        master.assertIsOff(); subtitle("חלקן פועלות")
        ui.onNodeWithTag("settings_section_התראות").performScrollTo().performClick()
        subtitle("חלקן פועלות") // Closing the card keeps the changed state.
    }

    @Test fun settingsSectionsAndThemeChoice() {
        val vm = model()
        lateinit var settings: KisSettings
        var recaps = false
        ui.setContent {
            settings = rememberKisSettings()
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(settings) { KisSettingsPage(vm, categories, onClose = {}, onReplayTour = {}, onRecaps = { recaps = true }) }
            }
        }
        // FB23-F1: one page of category cards, in their order, without info dots; a tap opens the card in place.
        listOf("משוב ותקלות", "עבודה", "מראה ותחושה", "התראות", "עזרה וכלים", "גיבוי ונתונים", "חשבון").forEach {
            ui.onNodeWithTag("settings_section_$it").performScrollTo().assertExists()
            ui.onNodeWithTag("settings_info_$it", useUnmergedTree = true).assertDoesNotExist()
        }
        ui.onNodeWithTag("theme_LIGHT").assertDoesNotExist()
        ui.onNodeWithTag("settings_back").assertDoesNotExist()
        shot("settings-list")
        fun open(section: String) {
            val click = androidx.compose.ui.semantics.SemanticsActions.OnClick
            ui.onNodeWithTag("settings_section_$section").performScrollTo().performSemanticsAction(click)
            ui.onNodeWithTag("settings_page_$section").assertExists()
            ui.onAllNodes(hasContentDescription("הסבר:", substring = true) and hasAnyAncestor(hasTestTag("settings_page_$section"))).assertCountEquals(0)
        }
        open("מראה ותחושה")
        // In place: the other headers stay on the same page, and only one card is open at a time.
        ui.onNodeWithTag("settings_section_עבודה").assertExists()
        ui.onNodeWithTag("settings_page_עבודה").assertDoesNotExist()
        ui.onNodeWithTag("theme_LIGHT").performScrollTo().performClick()
        assertEquals(ThemeChoice.LIGHT, settings.theme)
        shot("settings-light")
        ui.onNodeWithTag("theme_DARK").performScrollTo().performClick()
        assertEquals(ThemeChoice.DARK, settings.theme)
        shot("settings-dark")
        ui.onNodeWithTag("haptics_switch").performScrollTo().performClick()
        assertFalse(settings.haptics)
        // The main notification switch turns them all off and on; each kind also has its own switch (device-only).
        open("התראות")
        assertTrue(vm.planSettings.notifyMonthly)
        // Explicitly reach all-on even if a stored service preference starts off.
        val master = ui.onNodeWithTag("notify_all_switch")
        if (master.fetchSemanticsNode().config[androidx.compose.ui.semantics.SemanticsProperties.ToggleableState] != androidx.compose.ui.state.ToggleableState.On)
            master.performScrollTo().performClick()
        master.assertIsOn()
        master.performScrollTo().performClick()
        master.assertIsOff()
        assertFalse(vm.planSettings.notifyMonthly); assertFalse(vm.planSettings.notifyPlans); assertFalse(vm.planSettings.notifyRate)
        ui.onNodeWithTag("notify_all_switch").performClick()
        assertTrue(vm.planSettings.notifyMonthly); assertTrue(vm.planSettings.notifyPlans); assertTrue(vm.planSettings.notifyRate)
        master.assertIsOn()
        ui.onNodeWithTag("notify_rate_switch").performScrollTo().performClick()
        assertFalse(vm.planSettings.notifyRate); assertTrue(vm.planSettings.notifyMonthly)
        master.assertIsOff() // Partial must never look fully enabled.
        master.performScrollTo().performClick()
        master.assertIsOn()
        assertTrue(vm.planSettings.notifyRate)
        ui.onNodeWithTag("notify_monthly_switch").performScrollTo().performClick()
        assertFalse(vm.planSettings.notifyMonthly); assertTrue(vm.planSettings.notifyPlans)
        listOf("service_notification_switch", "notify_plans_switch").forEach { ui.onNodeWithTag(it).performScrollTo().assertExists() }
        shot("settings-notifications")
        ui.onNodeWithTag("notify_monthly_switch").performClick()
        assertTrue(vm.planSettings.notifyMonthly)
        open("חשבון")
        ui.onNodeWithTag("profile_name").performScrollTo().performTextReplacement("שולי")
        ui.onNodeWithTag("profile_last_name").performScrollTo().performTextReplacement("כהן")
        assertEquals("שולי", settings.name)
        assertEquals("כהן", settings.lastName)
        // Weekly plans (device-only settings): FB23-F4 puts the auto-register switch on the Work card itself, no sheet.
        open("עבודה")
        ui.onNodeWithTag("settings_page_חשבון").assertDoesNotExist()
        ui.onNodeWithTag("auto_confirm_switch").performScrollTo().performClick()
        assertFalse(vm.planSettings.autoConfirm)
        ui.onNodeWithTag("auto_confirm_switch").performClick()
        assertTrue(vm.planSettings.autoConfirm)
        ui.onNodeWithTag("series_sheet").assertDoesNotExist()
        // Feedback is the first card; opening it shows the form itself (no second row to tap).
        open("משוב ותקלות")
        ui.onNodeWithTag("feedback_row").assertDoesNotExist()
        ui.onNodeWithTag("feedback_message").performScrollTo().performTextInput("draft")
        shot("settings-feedback")
        // A second tap folds the card; the draft is kept for the next time it opens.
        ui.onNodeWithTag("settings_section_משוב ותקלות").performScrollTo().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        ui.onNodeWithTag("feedback_message").assertDoesNotExist()
        open("משוב ותקלות")
        ui.onNodeWithTag("feedback_message").assertTextContains("draft")
        // Summaries live in the account card: one row there opens the list.
        ui.onNodeWithTag("settings_section_הסיכומים שלי").assertDoesNotExist()
        open("חשבון")
        ui.onNodeWithTag("recaps_row").performScrollTo().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        assertTrue(recaps)
        // The personal-key help says step by step how to get one, and its address is a link that opens the site.
        open("עזרה וכלים")
        ui.onNodeWithContentDescription("מה זה מפתח אישי").performScrollTo().performClick()
        ui.onNodeWithTag("ai_help_steps").assertTextContains("aistudio.google.com/apikey", substring = true)
        ui.onNodeWithTag("ai_help_steps").assertTextContains("Create API key", substring = true)
        shot("settings-ai-help")
    }

    /**
     * Job with a team (קבלנות): the user's amount is theirs, "הבא" after a name goes straight to that person's amount,
     * the first person's amount carries to the next, money passed through is owed but is not income.
     */
    @Test fun teamJobIsTypedNameThenAmountAndOwesEveryoneOnTop() {
        val vm = model()
        var closed = false
        host {
            KisEditorPage(vm, EntryDraft(mode = EntryMode.JOB, category = "הובלות", currency = "$", day = day), null, categories, emptyList(), emptyList(),
                onClose = { closed = true }, onSaved = { _, _ -> }, onDeleted = {})
        }
        ui.onNodeWithTag("job_amount").performClick()
        type("75")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("editor_team").performClick()
        ui.onNodeWithTag("job_rate_mine_more").performScrollTo().performClick()
        ui.onNodeWithTag("job_worker_name_input").performScrollTo().performTextInput("דני")
        ui.onNodeWithTag("job_worker_name_input").performImeAction()
        ui.waitForIdle()
        ui.onNodeWithTag("job_worker_amount_0").assertIsFocused()
        type("50")
        ui.onNodeWithTag("job_worker_amount_0").performImeAction()
        ui.waitForIdle()
        ui.onNodeWithTag("job_worker_name_input").assertIsFocused()
        type("יוסי")
        ui.onNodeWithTag("job_worker_name_input").performImeAction()
        ui.waitForIdle()
        // The second person starts with the first one's amount.
        ui.onNodeWithTag("job_worker_amount_1").assertTextContains("50", substring = true)
        ui.onNodeWithTag("editor_plus").performScrollTo().performClick()
        ui.onNodeWithTag("plus_bonus").assertDoesNotExist()
        ui.onNodeWithTag("plus_pass").performClick()
        type("20")
        ui.onNode(isFocused()).performImeAction()
        ui.onNodeWithTag("pass_through_note").assertDoesNotExist()
        ui.onNodeWithTag("job_mine", useUnmergedTree = true).assertTextEquals("$75")
        ui.onNodeWithTag("job_team_pay", useUnmergedTree = true).assertTextEquals("$100")
        ui.onNodeWithTag("job_employer_due", useUnmergedTree = true).performScrollTo().assertTextEquals("$195")
        // Nothing reads as "the team took my money": the total at the top is still the user's own.
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("$75")
        shot("team-job-editor")
        // One amount for everyone follows the user's amount.
        ui.onNodeWithTag("job_rate_same").performScrollTo().performClick()
        ui.onNodeWithTag("job_employer_due", useUnmergedTree = true).performScrollTo().assertTextEquals("$245")
        shot("team-job-editor-same")
        ui.onNodeWithTag("job_rate_mine_more").performScrollTo().performClick()
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { rows().size == 1 }
        val e = rows().single()
        assertEquals(75.0, e.totalEarnings, 0.0); assertEquals(20.0, e.passThrough, 0.0)
        assertEquals(listOf(50.0, 50.0), WorkPay.workers(e).map { WorkPay.workerPay(it, e)!! })
        assertEquals(mapOf("$" to 75.0), WorkPay.totals(rows()))
        waitFor(10_000) { closed }
    }

    /** A big team: the shift's own actions keep their full size and the sheet scrolls instead of pressing them flat. */
    @OptIn(com.github.takahirom.roborazzi.ExperimentalRoborazziApi::class)
    @Test fun bigTeamDetailKeepsTheActionsFullSize() {
        val vm = model()
        val team = (1..6).joinToString(",", "[", "]") { """{"name":"עובד $it","hours":0.0,"isPaid":false,"amount":50.0}""" }
        val entry = WorkEntry(id = 81, category = "הובלות", date = day, isTimeRange = false, hours = 0.0, hourlyRate = 0.0, totalEarnings = 75.0, currency = "$",
            kind = WorkEntry.KIND_JOB, isGroupShift = true, groupWorkersJson = team, passThrough = 20.0, notes = "הובלה")
        runBlocking { dao.insertEntry(entry) }
        host { ShiftDetailSheet(entry, categories, vm, onDismiss = {}, onEdit = {}, onDeleted = {}, onMessage = {}) }
        ui.waitForIdle()
        ui.onNodeWithTag("detail_amount", useUnmergedTree = true).assertTextEquals("$75")
        ui.onNodeWithTag("group_employer_due", useUnmergedTree = true).assertTextEquals("$395")
        ui.onNodeWithTag("group_team_pay", useUnmergedTree = true).assertTextEquals("$300")
        runCatching { com.github.takahirom.roborazzi.captureScreenRoboImage("/tmp/kis-team-detail-top.png") }
        // Design decision B: the main amount is labelled as the user's part; every report is under one "שיתוף".
        ui.onNodeWithTag("detail_amount_label", useUnmergedTree = true).assertTextEquals("החלק שלי")
        ui.onNodeWithTag("group_summary_share").performScrollTo().assertIsDisplayed().assertHeightIsAtLeast(44.dp)
        ui.onNodeWithTag("group_worker_more_0").performScrollTo().assertIsDisplayed().assertHeightIsAtLeast(44.dp)
        ui.onNodeWithTag("group_worker_paid_0").assertHeightIsAtLeast(44.dp)
        listOf("edit_entry_btn_81", "delete_entry_btn_81").forEach {
            ui.onNodeWithTag(it).performScrollTo().assertIsDisplayed().assertHeightIsAtLeast(60.dp)
        }
        ui.onNodeWithTag("share_entry_btn_81").assertDoesNotExist()
        runCatching { com.github.takahirom.roborazzi.captureScreenRoboImage("/tmp/kis-team-detail-bottom.png") }
    }

    /** Settings → places, one panel: edit inline, a long press picks a place up and dragging moves it; the add page follows the order. */
    @Test fun placesAreReorderedByDragging() {
        val vm = model()
        lateinit var settings: KisSettings
        ui.setContent {
            settings = rememberKisSettings()
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(settings) { KisSettingsPage(vm, settings.ordered(categories) { it.name }, onClose = {}, onReplayTour = {}) }
            }
        }
        ui.onNodeWithTag("settings_section_עבודה").performScrollTo().performClick()
        ui.onNodeWithTag("default_category_picker").performScrollTo().performClick()
        ui.onNodeWithTag("place_drag_הובלות", useUnmergedTree = true).assertExists()
        ui.onNodeWithTag("default_category_add").assertExists()
        ui.onNodeWithTag("category_row_מסעדה").performClick()
        ui.onNodeWithTag("edit_category_sheet").assertExists()
        ui.onNodeWithTag("delete_category_מסעדה").assertDoesNotExist()
        runCatching { com.github.takahirom.roborazzi.captureScreenRoboImage("/tmp/kis-team-places-edit.png") }
        ui.onNodeWithTag("category_row_מסעדה").performClick()
        ui.onNodeWithTag("edit_category_sheet").assertDoesNotExist()
        ui.onNodeWithTag("category_row_שיעורים").performScrollTo().performClick()
        ui.onNodeWithTag("delete_category_שיעורים").assertExists()
        ui.onNodeWithTag("category_row_שיעורים").performScrollTo().performClick()
        runCatching { com.github.takahirom.roborazzi.captureScreenRoboImage("/tmp/kis-team-places-reorder.png") }
        ui.onNodeWithTag("place_drag_הובלות", useUnmergedTree = true).performTouchInput {
            down(center)
            advanceEventTime(viewConfiguration.longPressTimeoutMillis + 200)
            repeat(30) { moveBy(androidx.compose.ui.geometry.Offset(0f, -10f)); advanceEventTime(16) }
            up()
        }
        ui.waitForIdle()
        assertEquals("הובלות", settings.placeOrder.first())
        assertEquals(listOf("הובלות", "מסעדה", "שיעורים"), settings.ordered(categories) { it.name }.map { it.name })
        settings.updatePlaceOrder(emptyList())
    }

    /** The add page: the user's own shift by default (four tabs, AI last, "+ מקום" first); "קבוצה" makes it a group shift. */
    @Test fun personalByDefaultAndGroupFromTheTop() {
        val vm = model()
        host {
            KisEditorPage(vm, EntryDraft(category = "מסעדה", rate = "50", currency = "₪", start = "09:00", end = "13:00", day = day), null, categories, emptyList(), emptyList(),
                onClose = {}, onSaved = { _, _ -> }, onDeleted = {})
        }
        listOf("mode_clock", "mode_hours", "mode_job", "mode_ai").forEach { ui.onNodeWithTag(it).assertExists() }
        ui.onNodeWithTag("mode_group").assertDoesNotExist()
        ui.onNodeWithTag("group_block").assertDoesNotExist()
        ui.onNodeWithTag("team_frame").assertDoesNotExist()
        shot("team-personal-editor")
        ui.onNodeWithTag("mode_job").performScrollTo().performClick()
        ui.onNodeWithTag("job_team_block").assertDoesNotExist()
        ui.onNodeWithTag("editor_team").performClick()
        ui.onNodeWithTag("team_frame").assertExists()
        ui.onNodeWithTag("job_team_block").performScrollTo().assertExists()
        ui.onNodeWithTag("mode_clock").performScrollTo().performClick()
        ui.onNodeWithTag("group_block").performScrollTo().assertExists()
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
        shot("team-group-editor")
        ui.onNodeWithTag("editor_team").performClick()
        ui.onNodeWithTag("team_frame").assertDoesNotExist()
        ui.onNodeWithTag("save_shift_button").assertIsEnabled()
    }

    // ---- 2.4 task 07 (idea C): "not paid for over 30 days" rows on Home (logic and fixture: WorkUnpaidAgingTest) ----
    @Test fun agingRowsOnHomeAndATapOpensHistoryFilteredToThem() = agingFlow(false)
    @Test fun agingRowsOnHomeDark() = agingFlow(true)

    private fun agingFlow(dark: Boolean) {
        val f = AgingFixture()
        runBlocking { f.entries(f.shiftToToday()).forEach { dao.insertEntry(it) } }
        val stored = rows(); val vm = model(); val state = HistoryUi()
        var page by mutableStateOf(0)
        host(dark) {
            if (page == 0) KisHome(stored, f.categories, null, 80.dp, {}, {}, {}, {}, {}, {}, {}, {}, onAging = { g ->
                state.showFilter = HistoryFilter(period = Period.RANGE, from = EntryDraft.startOfDay(g.from), to = EntryDraft.startOfDay(g.to),
                    pay = PayFilter.UNPAID, category = g.category, currency = g.currency); page = 1 })
            else KisHistory(state, true, stored, f.categories, vm, 80.dp, onOpen = {}, onDeleted = {}, onMessage = {})
        }
        ui.onNodeWithTag("aging_lines").performScrollTo()
        val lines = ui.onAllNodesWithTag("aging_line", useUnmergedTree = true).fetchSemanticsNodes()
            .map { it.config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") }
        assertEquals(f.expected().map { it.getString("line") }, lines)
        f.expected().forEach { ui.onNodeWithTag("aging_${it.getString("category")}_${it.getString("currency")}").assertExists() }
        ui.onNodeWithTag("aging_מסעדה_₪").performScrollTo()
        shot("aging-home-360-${if (dark) "dark" else "light"}")
        if (dark) return
        ui.onNodeWithTag("aging_מסעדה_₪").performClick()
        ui.waitForIdle()
        ui.onNodeWithTag("history_total").assertTextContains("₪775.50", substring = true)
        for (id in 1..3) ui.onNodeWithTag("history_scroll_container").performScrollToNode(hasTestTag("work_entry_card_$id"))
        ui.onAllNodesWithTag("work_entry_card_4").assertCountEquals(0)
        ui.onAllNodesWithTag("work_entry_card_5").assertCountEquals(0)
        ui.onNodeWithTag("history_scroll_container").performScrollToIndex(0)
        shot("aging-history-360-light")
        assertEquals("display only: nothing stored changed", stored, rows())
    }

    // ---- Folding phones (Galaxy Z Fold): a 280–344dp cover screen and a ~690–880dp unfolded screen. Folded, nothing is
    // cut or pushed past the edge ("היסטוריה" stays one word on one line); unfolded, the app is the phone layout scaled up
    // to fill the screen (as on the web). Screenshots: /tmp/kis-fold-*.png.
    private fun foldSeed() {
        runBlocking(kotlinx.coroutines.Dispatchers.IO) {
            val dayMs = 86_400_000L
            val today = EntryDraft.startOfDay(System.currentTimeMillis())
            listOf("מסעדה בשכונה" to 45.0, "שמירה בלילות" to 52.5).forEachIndexed { i, (name, rate) -> dao.insertCategory(WorkCategory(id = i + 1, name = name, defaultRate = rate)) }
            repeat(8) { i ->
                val place = if (i % 2 == 0) "מסעדה בשכונה" else "שמירה בלילות"
                val rate = if (i % 2 == 0) 45.0 else 52.5
                val hours = 3.0 + i % 4
                dao.insertEntry(WorkEntry(category = place, date = today - (i * 2 + 1) * dayMs + 12 * 3_600_000L, isTimeRange = false,
                    hours = hours, hourlyRate = rate, totalEarnings = hours * rate, isPaid = i > 5))
            }
        }
    }

    private fun foldShow(dark: Boolean) {
        foldSeed()
        val vm = WorkViewModel(app, WorkRepository(dao))
        ui.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KisTheme(darkOverride = dark) { KisFrame { KisApp(vm) } }
            }
        }
        ui.waitUntil(10_000) {
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
            ui.onAllNodesWithTag("home_hero").fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun foldShot(name: String) = ui.onRoot().captureRoboImage(filePath = "/tmp/kis-fold-$name.png")
    private val foldRootWidth get() = ui.onRoot().getBoundsInRoot().right

    /** Every node with [tag] (or any node, unmerged) lies inside the screen's width. */
    private fun foldInside(what: String, nodes: SemanticsNodeInteractionCollection) {
        val w = foldRootWidth
        nodes.fetchSemanticsNodes().forEach { n ->
            val b = n.boundsInRoot
            val left = with(ui.density) { b.left.toDp() }; val right = with(ui.density) { b.right.toDp() }
            assertTrue("$what: ${n.config} at $left..$right outside 0..$w", left >= (-1).dp && right <= w + 1.dp)
        }
    }

    private fun foldCover(dark: Boolean, name: String) {
        foldShow(dark)
        foldInside("navigation", ui.onAllNodesWithTag("bottom_navigation"))
        foldInside("navigation item", ui.onAllNodes(hasAnyAncestor(hasTestTag("bottom_navigation")), useUnmergedTree = true))
        foldShot("$name-home")
        ui.onNodeWithTag("tab_1").performClick()
        ui.waitForIdle()
        // One line: the title's height is one line of the page style (36sp), not two.
        val title = ui.onNodeWithTag("history_title").getBoundsInRoot()
        assertTrue("History's title is one line (${title.height})", title.height < 50.dp)
        val layout = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
        ui.onNodeWithTag("history_title").fetchSemanticsNode().config[androidx.compose.ui.semantics.SemanticsActions.GetTextLayoutResult].action?.invoke(layout)
        assertFalse("History's title is whole, not cut", layout.single().hasVisualOverflow)
        foldInside("history title and tools", ui.onAllNodes(hasTestTag("history_title") or hasTestTag("history_filters") or hasTestTag("copy_menu_btn")))
        foldInside("history cards", ui.onAllNodes(hasTestTagStartingWith("work_entry_card_")))
        foldShot("$name-history")
        ui.onNodeWithTag("add_entry_button").performClick()
        ui.waitForIdle()
        foldInside("editor top", ui.onAllNodes(hasTestTag("editor_close") or hasTestTag("editor_team")))
        foldShot("$name-editor")
    }

    @Test @Config(qualifiers = "w280dp-h653dp-xhdpi") fun coverScreen280KeepsEveryWordWhole() = foldCover(false, "280-light")
    @Test @Config(qualifiers = "w344dp-h882dp-xhdpi") fun coverScreen344KeepsEveryWordWholeDark() = foldCover(true, "344-dark")

    private fun foldOpen(dark: Boolean, name: String, zoom: Float) {
        foldShow(dark)
        assertEquals(zoom, kisZoom(foldRootWidth.value.toInt()), 0.001f)
        // The whole width, no empty bands at the sides.
        assertEquals(foldRootWidth.value, ui.onNodeWithTag("kis_frame").getBoundsInRoot().width.value, 1f)
        foldInside("navigation", ui.onAllNodesWithTag("bottom_navigation"))
        foldShot("$name-home")
        ui.onNodeWithTag("settings_button").performClick()
        ui.waitForIdle()
        foldShot("$name-settings")
        ui.onNodeWithTag("tab_1").performClick()
        ui.waitForIdle()
        // The phone's History, larger: one card per row across the screen, the title scaled with everything else.
        val rootPx = with(ui.density) { foldRootWidth.toPx() }
        val cards = ui.onAllNodes(hasTestTagStartingWith("work_entry_card_")).fetchSemanticsNodes().map { it.boundsInRoot }.filter { it.width > rootPx * 0.3f }
        assertTrue("History shows cards", cards.isNotEmpty())
        assertEquals("one card per row", 1, cards.map { Math.round(it.left / 20f) }.distinct().size)
        assertTrue("cards fill the width", cards.all { it.width > rootPx * 0.85f })
        assertTrue("the title is scaled up (${ui.onNodeWithTag("history_title").getBoundsInRoot().height})",
            ui.onNodeWithTag("history_title").getBoundsInRoot().height > 30.dp * zoom * 0.95f)
        foldInside("history cards", ui.onAllNodes(hasTestTagStartingWith("work_entry_card_")))
        foldShot("$name-history")
        ui.onNodeWithTag("add_entry_button").performClick()
        ui.waitForIdle()
        foldShot("$name-editor")
    }

    @Test @Config(qualifiers = "w690dp-h829dp-xhdpi") fun unfolded690IsThePhoneLayoutScaled() = foldOpen(false, "690-light", 1.2f)
    @Test @Config(qualifiers = "w884dp-h1104dp-xhdpi") fun unfolded884IsThePhoneLayoutScaledDark() = foldOpen(true, "884-dark", 1.45f)

    /** A normal phone is unchanged: the column is the whole screen. */
    @Test @Config(qualifiers = "w360dp-h800dp-xhdpi") fun phone360UsesTheWholeWidth() {
        foldShow(false)
        assertEquals(foldRootWidth.value, ui.onNodeWithTag("kis_frame").getBoundsInRoot().width.value, 1f)
        ui.onNodeWithTag("tab_1").performClick()
        ui.waitForIdle()
        assertTrue(ui.onNodeWithTag("history_title").getBoundsInRoot().height < 50.dp)
        foldShot("360-light-history")
    }

    private fun hasTestTagStartingWith(prefix: String) =
        SemanticsMatcher("testTag starts with $prefix") { n -> n.config.getOrNull(androidx.compose.ui.semantics.SemanticsProperties.TestTag)?.startsWith(prefix) == true }

    @Test fun reviewIntroLight360() = reviewIntro(false)
    @Test fun reviewIntroDark360() = reviewIntro(true)

    private fun reviewIntro(dark: Boolean) {
        host(dark) { SignInGate(onSignIn = { null }, offline = false, onLater = {}) }
        ui.mainClock.advanceTimeBy(4_000)
        val initiallyFocused = ui.onNodeWithTag("intro_next").fetchSemanticsNode().config[androidx.compose.ui.semantics.SemanticsProperties.Focused]
        shot("review-intro-${if (dark) "dark" else "light"}")
        ui.onNodeWithTag("intro_assistants").performScrollTo().assertIsDisplayed()
        shot("review-intro-chips-${if (dark) "dark" else "light"}")
        ui.onNodeWithTag("intro_next").performClick()
        ui.mainClock.advanceTimeBy(4_000)
        shot("review-chat-${if (dark) "dark" else "light"}")
        assertTrue("focus starts inside the intro", initiallyFocused)
        ui.onNodeWithTag("intro_next_2").assertIsFocused()
    }

    @Test fun introVersionComesFromInstalledBuild() {
        host { SignInGate(onSignIn = { null }, offline = false, onLater = {}, updated = true) }
        ui.onNodeWithTag("intro_version").assertTextEquals("גרסה ${BuildConfig.VERSION_NAME}")
    }

    @Test fun reviewIntroEdgesHaveActualHighContrastPixelsInBothThemes() {
        var dark by mutableStateOf(false)
        ui.setContent { KisTheme(darkOverride = dark) { SignInGate(onSignIn = { null }, offline = false, onLater = {}) } }
        for (isDark in listOf(false, true)) {
            ui.runOnIdle { dark = isDark }
            ui.mainClock.advanceTimeBy(4_000)
            ui.onNodeWithTag("intro_assistants").performScrollTo()
            val edge = if (isDark) KisDark.lineStrong else KisLight.lineStrong
            for (tag in listOf("intro_chip_ChatGPT", "intro_bubble_1800")) {
                val path = "/tmp/kis-review-edge-$isDark-$tag.png"
                ui.onNodeWithTag(tag).captureRoboImage(filePath = path)
                val image = android.graphics.BitmapFactory.decodeFile(path)
                assertTrue("visible outline on $tag", (0..3).any { x -> image.getPixel(x, image.height / 2) == edge.toArgb() })
            }
        }
    }

    @OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)
    @Test fun launchIsANativeModalAndKeyboardFocusStaysInside() {
        var backgroundClicks = 0
        host {
            androidx.compose.foundation.layout.Box {
                KisButton("synthetic background", { backgroundClicks++ }, tag = "review_background")
                KisLaunch(onDone = {})
            }
        }
        ui.onNode(isDialog()).assertExists()
        ui.onNodeWithTag("launch_next").assertIsFocused()
        repeat(6) {
            ui.onNode(isDialog()).performKeyInput { pressKey(androidx.compose.ui.input.key.Key.Tab) }
            ui.onNodeWithTag("review_background").assertIsNotFocused()
        }
        assertEquals(0, backgroundClicks)
        ui.onNodeWithTag("launch_next").performClick()
        ui.onNodeWithTag("launch_first").assertIsFocused()
        ui.onNodeWithTag("review_background").assertIsNotFocused()
    }

    @Test fun reviewControlsReach48dpAndStillRespond() {
        var checked by mutableStateOf(false)
        var currency by mutableStateOf("₪")
        var theme by mutableStateOf(ThemeChoice.SYSTEM)
        host {
            androidx.compose.foundation.layout.Column {
                KisSwitch(checked, { checked = it }, Modifier.testTag("review_switch"), "synthetic switch")
                KisSegmented(ThemeChoice.entries.map { it to it.label }, theme, { theme = it }, tagPrefix = "review_theme")
                CurrencyToggle(currency, { currency = it }, "review_currency")
                KisChip("לא יודע", onClick = {}, tag = "review_unknown")
            }
        }
        listOf("review_switch", "review_theme_SYSTEM", "review_theme_LIGHT", "review_theme_DARK",
            "review_currency_₪", "review_currency_$", "review_unknown").forEach { tag ->
            ui.onNodeWithTag(tag).assertHeightIsAtLeast(48.dp).assertWidthIsAtLeast(48.dp)
        }
        ui.onNodeWithTag("review_switch").performClick()
        ui.onNodeWithTag("review_currency_$").performClick()
        ui.onNodeWithTag("review_theme_DARK").performClick()
        assertTrue(checked)
        assertEquals("$", currency)
        assertEquals(ThemeChoice.DARK, theme)
    }

    /** Digits are 48dp tall and never overlap; their width is the digit's own so both times share one row (owner 2026-11-25). */
    @Test fun reviewClockDigitTargetsAre48dpWithoutOverlap() {
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "17:00"),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        shot("review-clock-48dp")
        listOf("start", "end").forEach { time ->
            var right = 0.dp
            for (i in 0..3) {
                val node = ui.onNodeWithTag("clock_${time}_d$i", useUnmergedTree = true)
                node.assertIsDisplayed().assertHeightIsAtLeast(48.dp)
                val bounds = node.getUnclippedBoundsInRoot()
                assertTrue("digits cannot overlap", bounds.left >= right)
                right = bounds.right
            }
            listOf(-15, 15).forEach { n -> ui.onNodeWithTag("nudge_${time}_$n").assertIsDisplayed().assertHeightIsAtLeast(48.dp).assertWidthIsAtLeast(48.dp) }
        }
        ui.onNodeWithTag("clock_start_d3", useUnmergedTree = true).performClick()
        ui.onNodeWithTag("clock_start_d3", useUnmergedTree = true).assertIsSelected()
    }

    /**
     * 2.4.1 RC: on a Pixel 2 sized phone (system bars taken off) the stacked clock cards took the whole page, the
     * details scroller got no height and "הערה" could never be scrolled into view (the device UI test hung there).
     */
    @Test @Config(qualifiers = "w411dp-h659dp-xxhdpi") fun clockLeavesRoomForTheFormOnAPixel2SizedPhone() {
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "17:00"),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        shot("review-clock-411x659")
        ui.onNodeWithTag("editor_scroll").assertHeightIsAtLeast(80.dp)
        ui.onNodeWithTag("editor_plus").performScrollTo().assertIsDisplayed().performClick(); ui.onNodeWithTag("plus_note").performScrollTo().performClick()
        ui.onNodeWithTag("notes_input").performScrollTo().assertIsDisplayed()
        ui.onNodeWithTag("save_shift_button").assertIsDisplayed()
    }

    /** A 360dp phone (Galaxy S23 width): start and end side by side, as in 2.4.0 (owner 2026-11-25), and the form keeps its room. */
    @Test @Config(qualifiers = "w360dp-h708dp-xxhdpi") fun clockTimesSitSideBySideOnA360dpPhone() {
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "17:00"),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        shot("review-clock-360x708")
        val start = ui.onNodeWithTag("clock_start").getUnclippedBoundsInRoot()
        val end = ui.onNodeWithTag("clock_end").getUnclippedBoundsInRoot()
        assertEquals("start and end share one row", start.top.value, end.top.value, 0.5f)
        listOf("start", "end").forEach { time ->
            listOf(-15, 15).forEach { n -> ui.onNodeWithTag("nudge_${time}_$n").assertIsDisplayed().assertHeightIsAtLeast(48.dp) }
        }
        ui.onNodeWithTag("editor_scroll").assertHeightIsAtLeast(120.dp)
    }

    /**
     * Owner 2026-11-26: date (a calendar button), rate and "+" on one row with the currency; the note is inside "+";
     * the whole page scrolls as one, so the clock scrolls away with the form instead of staying stuck.
     */
    @Test @Config(qualifiers = "w360dp-h708dp-xxhdpi") fun dateRateAndPlusShareOneRowAndThePageScrollsAsOne() {
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "17:00", rate = "120.50"),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        val tops = listOf("editor_other_date", "editor_rate", "editor_plus", "editor_repeat", "editor_currency").map { ui.onNodeWithTag(it).performScrollTo().getUnclippedBoundsInRoot().top.value }
        tops.forEach { assertEquals("date, rate and + share one row", tops.first(), it, 0.5f) }
        // The squares fill the whole row: the calendar touches one edge and the currency the other.
        val row = ui.onNodeWithTag("editor_extras").getUnclippedBoundsInRoot()
        val cal = ui.onNodeWithTag("editor_other_date").getUnclippedBoundsInRoot()
        val cur = ui.onNodeWithTag("editor_currency").getUnclippedBoundsInRoot()
        assertEquals("calendar at the row's right edge", row.right.value, cal.right.value, 1f)
        assertEquals("currency at the row's left edge", row.left.value, cur.left.value, 1f)
        shot("addshift-row-clock")
        ui.onNodeWithTag("mode_hours").performScrollTo().performClick()
        ui.onNodeWithTag("editor_currency").performScrollTo()
        assertEquals(row.left.value, ui.onNodeWithTag("editor_currency").getUnclippedBoundsInRoot().left.value, 1f)
        shot("addshift-row-hours")
        ui.onNodeWithTag("mode_job").performScrollTo().performClick()
        ui.onNodeWithTag("editor_currency").performScrollTo()
        assertEquals(row.left.value, ui.onNodeWithTag("editor_currency").getUnclippedBoundsInRoot().left.value, 1f)
        shot("addshift-row-job")
        ui.onNodeWithTag("mode_clock").performScrollTo().performClick()
        ui.onNodeWithTag("editor_note").assertDoesNotExist()
        ui.onNodeWithTag("editor_scroll").performScrollToNode(hasTestTag("clock_card"))
        val clockBefore = ui.onNodeWithTag("clock_card").getUnclippedBoundsInRoot().top
        ui.onNodeWithTag("editor_plus").performClick()
        listOf("plus_bonus", "plus_pass", "plus_break", "plus_note").forEach { ui.onNodeWithTag(it).assertExists() }
        ui.onNodeWithTag("plus_note").performScrollTo().performClick()
        ui.onNodeWithTag("notes_input").performScrollTo().assertIsDisplayed()
        // One scroller: once the note is in view the clock has scrolled up with the rest of the page.
        val clock = ui.onNodeWithTag("clock_card").getUnclippedBoundsInRoot()
        assertTrue("the clock scrolls with the form", clock.top < clockBefore)
        ui.onNodeWithTag("save_shift_button").assertIsDisplayed()
        shot("review-one-row-360x708")
    }

    /** Owner 2026-11-27: one shift on several days picked in the calendar, each saved with the same times and details. */
    @Test fun oneShiftOnSeveralChosenDays() {
        var closed = false
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "13:00", rate = "50", day = day),
            null, categories, emptyList(), emptyList(), onClose = { closed = true }, onSaved = { _, _ -> }, onDeleted = {}) }
        val dom = java.util.Calendar.getInstance().apply { timeInMillis = day }.get(java.util.Calendar.DAY_OF_MONTH)
        val others = if (dom <= 26) listOf(dom + 1, dom + 2) else listOf(dom - 1, dom - 2)
        ui.onNodeWithTag("editor_other_date").performScrollTo().performClick()
        ui.onNodeWithTag("days_explain").assertDoesNotExist()
        ui.onNodeWithTag("month_day_$dom").assertIsSelected()
        others.forEach { ui.onNodeWithTag("month_day_$it").performScrollTo().performClick() }
        others.forEach { ui.onNodeWithTag("month_day_$it").assertIsSelected() }
        shot("editor-several-days-sheet")
        ui.onNodeWithTag("days_done").performScrollTo().performClick()
        ui.onNodeWithTag("days_sheet").assertDoesNotExist()
        ui.onNodeWithTag("editor_other_date").assertTextContains("3 ימים", substring = true)
        ui.onNodeWithTag("editor_repeat").assertDoesNotExist()
        ui.onNodeWithTag("save_shift_button").assertTextContains("שמירת 3 משמרות", substring = true)
        shot("editor-several-days")
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { rows().size == 3 }
        val saved = rows()
        val days = saved.map { java.util.Calendar.getInstance().apply { timeInMillis = it.date }.get(java.util.Calendar.DAY_OF_MONTH) }.toSet()
        assertEquals((others + dom).toSet(), days)
        saved.forEach { e ->
            assertEquals("09:00", e.startTime); assertEquals("13:00", e.endTime); assertEquals(4.0, e.hours, 1e-9)
            assertEquals(50.0, e.hourlyRate, 0.0); assertEquals(200.0, e.totalEarnings, 0.0); assertEquals(categories.first().name, e.category)
        }
        waitFor(10_000) { closed }
    }

    /** Owner 2026-11-29: editing uses the same days calendar; extra days add copies and the edited shift keeps its own row. */
    @Test fun editCanAddTheShiftOnMoreDays() {
        val vm = model()
        val id = runBlocking { dao.insertEntry(WorkEntry(category = "מסעדה", date = day + 17 * 3_600_000L, isTimeRange = true, startTime = "17:00", endTime = "22:30",
            hours = 5.5, hourlyRate = 52.0, totalEarnings = 299.97, notes = "סכום שהוזן ידנית")).toInt() }
        val base = rows().single()
        var closed = false
        host { KisEditorPage(vm, EntryDraft.from(base), base, categories, listOf(base), emptyList(), onClose = { closed = true }, onSaved = { _, _ -> }, onDeleted = {}) }
        ui.onNodeWithTag("save_shift_button").assertIsNotEnabled()
        val dom = java.util.Calendar.getInstance().apply { timeInMillis = day }.get(java.util.Calendar.DAY_OF_MONTH)
        val others = if (dom <= 26) listOf(dom + 1, dom + 2) else listOf(dom - 1, dom - 2)
        ui.onNodeWithTag("editor_other_date").performScrollTo().performClick()
        ui.onNodeWithTag("days_sheet").assertExists()
        ui.onNodeWithTag("days_explain").assertTextEquals("כל יום נוסף יהיה משמרת חדשה")
        ui.onNodeWithTag("month_day_$dom").assertIsSelected()
        others.forEach { ui.onNodeWithTag("month_day_$it").performScrollTo().performClick() }
        shot("edit-several-days-sheet")
        ui.onNodeWithTag("days_done").performScrollTo().performClick()
        ui.onNodeWithTag("save_shift_button").assertIsEnabled().assertTextContains("שמירת 3 משמרות", substring = true)
        ui.onNodeWithTag("save_shift_button").performClick()
        waitFor(5_000) { rows().size == 3 }
        val saved = rows()
        assertEquals(299.97, saved.single { it.id == id }.totalEarnings, 0.0)
        assertEquals("the edited shift stays on its own day", base.date, saved.single { it.id == id }.date)
        assertEquals((others + dom).toSet(), saved.map { java.util.Calendar.getInstance().apply { timeInMillis = it.date }.get(java.util.Calendar.DAY_OF_MONTH) }.toSet())
        saved.forEach { assertEquals("17:00", it.startTime); assertEquals("22:30", it.endTime); assertEquals("מסעדה", it.category) }
        waitFor(10_000) { closed }
    }

    /** Owner 2026-11-27: the days calendar follows the date choice in Settings (Hebrew only = Hebrew months; both = Hebrew day under each). */
    @Test fun daysCalendarFollowsTheDateChoice() {
        val (hy, hm, hd) = com.example.data.HebrewDate.fromMillis(day)
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "13:00", rate = "50", day = day),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        ui.onNodeWithTag("editor_other_date").performScrollTo().performClick()
        ui.onNodeWithTag("month_title_heb").assertTextContains(com.example.data.HebrewDate.monthName(hy, hm), substring = true)
        shot("editor-days-both")
        ui.onNodeWithTag("days_done").performScrollTo().performClick()
        com.example.data.HebrewDate.mode = com.example.data.HebrewDate.HEB
        try {
            ui.onNodeWithTag("editor_other_date").performScrollTo().performClick()
            ui.onNodeWithTag("month_title").assertTextContains(com.example.data.HebrewDate.monthName(hy, hm) + " " + com.example.data.HebrewDate.gematria(hy))
            ui.onNodeWithTag("month_day_$hd").assertIsSelected().assertTextContains(com.example.data.HebrewDate.gematria(hd))
            ui.onNodeWithTag("month_title_heb").assertDoesNotExist()
            shot("editor-days-hebrew")
        } finally { com.example.data.HebrewDate.mode = com.example.data.HebrewDate.BOTH }
    }

    /** Bonus is income, expenses are not: the editor spells out hours × rate + bonus = income, + expenses = owed by the employer. */
    @Test fun bonusAndExpensesAreSpelledOut() {
        host { KisEditorPage(model(), EntryDraft.new(categories.first(), "₪").copy(start = "09:00", end = "13:00", rate = "50", bonus = "30", passThrough = "20"),
            null, categories, emptyList(), emptyList(), onClose = {}, onSaved = { _, _ -> }, onDeleted = {}) }
        ui.onNodeWithTag("pay_breakdown").performScrollTo().assertIsDisplayed()
        ui.onNodeWithTag("breakdown_bonus").assertTextContains("₪30", substring = true)
        ui.onNodeWithTag("breakdown_income").assertTextContains("₪230", substring = true)
        ui.onNodeWithTag("breakdown_pass").assertTextContains("₪20", substring = true)
        ui.onNodeWithTag("breakdown_due").assertTextContains("₪250", substring = true)
        ui.onNodeWithTag("editor_total", useUnmergedTree = true).assertTextEquals("₪230")
        shot("review-pay-breakdown")
    }

    @Test fun knownZeroRateIsShownAndIsNotOfferedAsMissing() {
        val entry = WorkEntry(id = 700, category = categories.first().name, date = day, isTimeRange = false,
            hours = 2.0, hourlyRate = 0.0, totalEarnings = 0.0, payKnown = true)
        host { ShiftDetailContent(entry, categories, onPaid = {}, onEdit = {}, onShare = {}, onDelete = {}, onCompleteRate = {}, group = {}) }
        ui.onNodeWithText("₪0 לשעה").assertExists()
        ui.onNodeWithTag("detail_fill_rate").assertDoesNotExist()
        ui.onNodeWithTag("detail_amount", useUnmergedTree = true).assertTextContains("₪0", substring = true)
    }

    @Test fun storageFailureIsVisibleBeforeTheAppShellExists() {
        ui.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                KisTheme { SignInGate(onSignIn = { null }, offline = false, onLater = {}) }
            }
        }
        ui.runOnIdle { WorkStorage.failed() }
        try {
            ui.onNodeWithText(WorkStorage.SAVE_FAILED).assertIsDisplayed()
            assertEquals(LayoutDirection.Rtl, ui.onNodeWithText(WorkStorage.SAVE_FAILED).fetchSemanticsNode().layoutInfo.layoutDirection)
            ui.onNodeWithText("אישור").performClick()
            ui.onNodeWithText(WorkStorage.SAVE_FAILED).assertDoesNotExist()
        } finally { WorkStorage.dismissFailure() }
    }
}
