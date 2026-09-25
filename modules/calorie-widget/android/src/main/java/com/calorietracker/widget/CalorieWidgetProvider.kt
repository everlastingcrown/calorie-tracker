package com.calorietracker.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.roundToInt

class CalorieWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    appWidgetIds.forEach { updateWidgetAsync(context, appWidgetManager, it) }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle
  ) {
    updateWidgetAsync(context, appWidgetManager, appWidgetId)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_REFRESH) {
      refreshAll(context, intent.getStringExtra(EXTRA_DATABASE_PATH))
    }
  }

  companion object {
    const val ACTION_REFRESH = "com.calorietracker.widget.REFRESH"
    private const val DATABASE_NAME = "calorie_tracker.db"
    private const val EXTRA_DATABASE_PATH = "databasePath"
    private const val PREFS_NAME = "calorie_widget"
    private const val PREF_DATABASE_PATH = "databasePath"
    private const val COMPACT_WIDTH_DP = 220
    private val DATE_FORMATTER = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    private val DATE_TIME_FORMATTER = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS", Locale.US)
    private val ISO_FORMATTER = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSX", Locale.US)
    private val widgetExecutor = Executors.newSingleThreadExecutor { runnable ->
      Thread(runnable, "CalorieWidgetProvider").apply { isDaemon = true }
    }

    fun requestRefresh(context: Context, databasePath: String) {
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .putString(PREF_DATABASE_PATH, databasePath)
        .apply()

      val intent = Intent(context, CalorieWidgetProvider::class.java).apply {
        action = ACTION_REFRESH
        putExtra(EXTRA_DATABASE_PATH, databasePath)
      }
      context.sendBroadcast(intent)
    }

    fun refreshAll(context: Context, databasePath: String? = null) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, CalorieWidgetProvider::class.java))
      ids.forEach { updateWidgetAsync(context, manager, it, databasePath) }
    }

    private fun updateWidgetAsync(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
      databasePath: String? = null
    ) {
      widgetExecutor.execute {
        updateWidget(context.applicationContext, appWidgetManager, appWidgetId, databasePath)
      }
    }

    private fun updateWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
      databasePath: String? = null
    ) {
      val stats = readTodayStats(context, databasePath)
      val minWidth = appWidgetManager.getAppWidgetOptions(appWidgetId)
        .getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
      val layout = if (minWidth < COMPACT_WIDTH_DP) {
        R.layout.calorie_widget_small
      } else {
        R.layout.calorie_widget
      }
      val views = RemoteViews(context.packageName, layout)

      views.setTextViewText(R.id.widget_calories, stats.intakeCalories.toString())
      views.setTextViewText(R.id.widget_target, stats.adjustedTarget?.toString() ?: "—")
      views.setViewVisibility(
        R.id.widget_under_bar,
        if (stats.isOverTarget) View.GONE else View.VISIBLE
      )
      views.setViewVisibility(
        R.id.widget_progress_over,
        if (stats.isOverTarget) View.VISIBLE else View.GONE
      )
      views.setProgressBar(
        R.id.widget_progress_under,
        stats.barMaximum,
        stats.barProgress,
        false
      )
      views.setProgressBar(
        R.id.widget_progress_over,
        stats.barMaximum,
        stats.barProgress,
        false
      )
      views.setOnClickPendingIntent(R.id.widget_root, openDiaryIntent(context))
      views.setOnClickPendingIntent(
        R.id.widget_scan_button,
        openDiaryIntent(context, "scan", 1002)
      )
      views.setOnClickPendingIntent(
        R.id.widget_add_button,
        openDiaryIntent(context, "add", 1003)
      )
      views.setOnClickPendingIntent(
        R.id.widget_quick_add_button,
        openDiaryIntent(context, "quick-add", 1004)
      )

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    private fun readTodayStats(context: Context, requestedDatabasePath: String?): WidgetStats {
      val today = DATE_FORMATTER.format(Date())
      val databaseFile = findDatabaseFile(context, requestedDatabasePath)

      if (databaseFile == null) return WidgetStats()

      return try {
        SQLiteDatabase.openDatabase(databaseFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
          val intakeCalories = readIntakeCalories(db, today)
          val target = readTarget(db, today)
          WidgetStats(
            intakeCalories,
            readBurnCalories(
              db,
              today,
              target?.goalExcludedCalories,
              readExerciseToggle(db, "increaseTargetForPositiveExercise"),
              readExerciseToggle(db, "reduceTargetForNegativeExercise")
            ),
            target?.calories,
            hasSyncedTotalCalories(db, today)
          )
        }
      } catch (_: Exception) {
        // Older or partially migrated app databases must leave a useful widget shell, not crash.
        WidgetStats()
      }
    }

    private fun readIntakeCalories(db: SQLiteDatabase, today: String): Int =
      db.rawQuery(
        """
          SELECT COALESCE(SUM(ROUND(f.calories_per_100g * d.quantity_g / 100.0)), 0)
          FROM diary_entries d
          INNER JOIN foods f ON f.id = d.food_id
          WHERE d.date = ?
        """.trimIndent(),
        arrayOf(today)
      ).use { cursor ->
        if (cursor.moveToFirst()) cursor.getDouble(0).roundToInt() else 0
      }

    private fun readTarget(db: SQLiteDatabase, today: String): TargetStats? {
      if (!tableExists(db, "targets")) return null
      val goalExpression =
        if (tableHasColumn(db, "targets", "goal_adjustment_calories")) "goal_adjustment_calories" else "0"

      return db.rawQuery(
        """
          SELECT calories, $goalExpression
          FROM targets
          WHERE effective_from <= ?
          ORDER BY effective_from DESC, rowid DESC
          LIMIT 1
        """.trimIndent(),
        arrayOf(today)
      ).use { cursor ->
        if (!cursor.moveToFirst()) return@use null
        TargetStats(
          calories = cursor.getDouble(0).roundToInt(),
          goalExcludedCalories = cursor.getDouble(0).roundToInt() - cursor.getDouble(1).roundToInt()
        )
      }
    }

    private fun readExerciseToggle(db: SQLiteDatabase, key: String): Boolean {
      if (!tableExists(db, "app_preferences")) return true
      return db.rawQuery("SELECT value FROM app_preferences WHERE key = ?", arrayOf(key)).use {
        if (it.moveToFirst()) it.getString(0) != "false" else true
      }
    }

    private fun hasSyncedTotalCalories(db: SQLiteDatabase, today: String): Boolean {
      if (!tableExists(db, "burn_entries") || !tableHasColumn(db, "burn_entries", "source_type")) return false
      return db.rawQuery(
        "SELECT 1 FROM burn_entries WHERE date = ? AND source_type = 'synced_total_calories' LIMIT 1",
        arrayOf(today)
      ).use { it.moveToFirst() }
    }

    private fun readBurnCalories(
      db: SQLiteDatabase,
      today: String,
      targetCalories: Int?,
      increase: Boolean,
      reduce: Boolean
    ): Int {
      if (!tableExists(db, "burn_entries")) return 0
      val sourceTypeExpression =
        if (tableHasColumn(db, "burn_entries", "source_type")) "source_type" else "'manual'"
      val syncedAtExpression =
        if (tableHasColumn(db, "burn_entries", "synced_at")) "synced_at" else "NULL"
      val sourceNameExpression =
        if (tableHasColumn(db, "burn_entries", "source_name")) "source_name" else "NULL"

      val entries = db.rawQuery(
        """
          SELECT calories_burned, $sourceTypeExpression, $syncedAtExpression, created_at, $sourceNameExpression
          FROM burn_entries
          WHERE date = ?
        """.trimIndent(),
        arrayOf(today)
      ).use { cursor ->
        buildList {
          while (cursor.moveToNext()) {
            add(
              BurnStats(
                calories = cursor.getDouble(0).roundToInt(),
                sourceType = cursor.getString(1),
                syncedAt = if (cursor.isNull(2)) null else cursor.getString(2),
                createdAt = cursor.getString(3),
                sourceName = if (cursor.isNull(4)) null else cursor.getString(4)
              )
            )
          }
        }
      }

      return entries.sumOf { entry ->
        val calories =
          if (entry.sourceType.startsWith("synced_")) abs(entry.calories) else entry.calories
        if (entry.isSyncedActiveChildOf(entries)) {
          0
        } else if (
          entry.sourceType == "synced_total_calories" && targetCalories != null && targetCalories > 0
        ) {
          val offset = calories - interpolatedTargetCalories(
            targetCalories,
            today,
            entry.syncedAt ?: entry.createdAt
          )
          if ((offset > 0 && increase) || (offset < 0 && reduce)) offset else 0
        } else if (entry.sourceType == "synced_active_calories") {
          if (increase) calories else 0
        } else {
          calories
        }
      }
    }

    private fun tableExists(db: SQLiteDatabase, table: String): Boolean =
      db.rawQuery(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1",
        arrayOf(table)
      ).use { it.moveToFirst() }

    private fun tableHasColumn(db: SQLiteDatabase, table: String, column: String): Boolean =
      db.rawQuery("PRAGMA table_info($table)", null).use { cursor ->
        val nameIndex = cursor.getColumnIndex("name")
        var found = false
        while (cursor.moveToNext() && !found) found = cursor.getString(nameIndex) == column
        found
      }

    private fun interpolatedTargetCalories(
      targetCalories: Int,
      date: String,
      syncedAt: String?
    ): Int {
      if (syncedAt == null) return targetCalories

      return try {
        val start = DATE_TIME_FORMATTER.parse("${date}T00:00:00.000")?.time ?: return targetCalories
        val sync = ISO_FORMATTER.parse(syncedAt)?.time ?: return targetCalories
        val end = Calendar.getInstance().run {
          timeInMillis = start
          add(Calendar.DAY_OF_MONTH, 1)
          timeInMillis
        }
        val ratio = ((sync - start).toDouble() / (end - start).toDouble()).coerceIn(0.0, 1.0)
        (targetCalories * ratio).roundToInt()
      } catch (_: Exception) {
        targetCalories
      }
    }

    private fun findDatabaseFile(context: Context, requestedDatabasePath: String?): File? {
      val persistedDatabasePath = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getString(PREF_DATABASE_PATH, null)
      val candidates = listOfNotNull(
        requestedDatabasePath,
        persistedDatabasePath,
        File(context.filesDir, "SQLite/$DATABASE_NAME").path,
        context.getDatabasePath(DATABASE_NAME).path
      )

      return candidates
        .distinct()
        .map { File(it) }
        .firstOrNull { it.exists() }
    }

    private fun openDiaryIntent(
      context: Context,
      widgetAction: String? = null,
      requestCode: Int = 1001
    ): PendingIntent {
      val uri = Uri.parse("com.github.everlastingcrown.calorietracker:///")
        .buildUpon()
        .apply {
          if (widgetAction != null) appendQueryParameter("widgetAction", widgetAction)
        }
        .build()
      val intent = (context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?: Intent(Intent.ACTION_VIEW).setPackage(context.packageName)).apply {
        action = Intent.ACTION_VIEW
        data = uri
        flags =
          Intent.FLAG_ACTIVITY_NEW_TASK or
            Intent.FLAG_ACTIVITY_CLEAR_TOP or
            Intent.FLAG_ACTIVITY_SINGLE_TOP
      }

      return PendingIntent.getActivity(
        context,
        requestCode,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }
  }
}

private data class TargetStats(
  val calories: Int,
  val goalExcludedCalories: Int
)

private data class BurnStats(
  val calories: Int,
  val sourceType: String,
  val syncedAt: String?,
  val createdAt: String,
  val sourceName: String?
) {
  fun isSyncedActiveChildOf(entries: List<BurnStats>): Boolean {
    if (sourceType != "synced_active_calories" || sourceName.isNullOrBlank()) return false
    return entries.any { candidate ->
      candidate.sourceType == "synced_total_calories" &&
        !candidate.sourceName.isNullOrBlank() &&
        candidate.sourceName.trim().equals(sourceName.trim(), ignoreCase = true)
    }
  }
}

private data class WidgetStats(
  val intakeCalories: Int = 0,
  val burnCalories: Int = 0,
  val targetCalories: Int? = null,
  val hasSyncedTotalCalories: Boolean = false
) {
  val adjustedTarget: Int? =
    targetCalories?.takeIf { it > 0 }?.let {
      // A total-burn reading represents actual expenditure, including values below the
      // calculator's floor. Other exercise adjustments retain the existing guardrail.
      if (hasSyncedTotalCalories) (it + burnCalories).coerceAtLeast(0)
      else (it + burnCalories.coerceAtLeast(-1000)).coerceAtLeast(minOf(it, 1000))
    }
  val isOverTarget: Boolean = adjustedTarget?.let { intakeCalories > it } ?: false
  val barMaximum: Int = if (isOverTarget) intakeCalories.coerceAtLeast(1) else adjustedTarget?.coerceAtLeast(1) ?: 1
  val barProgress: Int = if (isOverTarget) adjustedTarget ?: 0 else intakeCalories.coerceAtLeast(0)
}
