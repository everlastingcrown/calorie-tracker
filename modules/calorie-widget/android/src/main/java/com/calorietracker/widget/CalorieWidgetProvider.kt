package com.calorietracker.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.widget.RemoteViews
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.roundToInt

class CalorieWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    appWidgetIds.forEach { updateWidgetAsync(context, appWidgetManager, it) }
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
      val views = RemoteViews(context.packageName, R.layout.calorie_widget)

      views.setTextViewText(R.id.widget_calories, "${stats.intake.calories} kcal")
      views.setTextViewText(R.id.widget_target, stats.targetText)
      views.setTextViewText(R.id.widget_status, stats.statusText)
      views.setTextViewText(R.id.widget_macros, stats.macroText)
      views.setProgressBar(R.id.widget_progress, 100, stats.progressPercent, false)
      views.setOnClickPendingIntent(R.id.widget_root, openAddFoodIntent(context))
      views.setOnClickPendingIntent(R.id.widget_add_button, openAddFoodIntent(context))

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    private fun readTodayStats(context: Context, requestedDatabasePath: String?): WidgetStats {
      val today = DATE_FORMATTER.format(Date())
      val databaseFile = findDatabaseFile(context, requestedDatabasePath)

      if (databaseFile == null) return WidgetStats()

      return try {
        SQLiteDatabase.openDatabase(databaseFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
          val intake = db.rawQuery(
            """
              SELECT
                COALESCE(SUM(ROUND(f.calories_per_100g * d.quantity_g / 100.0)), 0),
                COALESCE(SUM(f.protein_per_100g * d.quantity_g / 100.0), 0),
                COALESCE(SUM(f.carbs_per_100g * d.quantity_g / 100.0), 0),
                COALESCE(SUM(f.fat_per_100g * d.quantity_g / 100.0), 0)
              FROM diary_entries d
              INNER JOIN foods f ON f.id = d.food_id
              WHERE d.date = ?
            """.trimIndent(),
            arrayOf(today)
          ).use { cursor ->
            if (cursor.moveToFirst()) {
              IntakeStats(
                calories = cursor.getDouble(0).roundToInt(),
                protein = cursor.getDouble(1),
                carbs = cursor.getDouble(2),
                fat = cursor.getDouble(3)
              )
            } else {
              IntakeStats()
            }
          }

          val target = db.rawQuery(
            """
              SELECT calories, maintenance_calories, protein_g, carbs_g, fat_g
              FROM targets
              WHERE effective_from <= ?
              ORDER BY effective_from DESC, rowid DESC
              LIMIT 1
            """.trimIndent(),
            arrayOf(today)
          ).use { cursor ->
            if (cursor.moveToFirst()) {
              TargetStats(
                calories = cursor.getDouble(0).roundToInt(),
                maintenanceCalories = if (cursor.isNull(1)) null else cursor.getDouble(1).roundToInt(),
                protein = if (cursor.isNull(2)) null else cursor.getDouble(2),
                carbs = if (cursor.isNull(3)) null else cursor.getDouble(3),
                fat = if (cursor.isNull(4)) null else cursor.getDouble(4)
              )
            } else {
              null
            }
          }

          WidgetStats(
            intake,
            readBurnCalories(db, today, target?.maintenanceCalories ?: target?.calories),
            target
          )
        }
      } catch (_: Exception) {
        WidgetStats()
      }
    }

    private fun readBurnCalories(db: SQLiteDatabase, today: String, targetCalories: Int?): Int {
      var total = 0.0
      db.rawQuery(
        """
          SELECT calories_burned, source_type, synced_at, created_at
          FROM burn_entries
          WHERE date = ?
        """.trimIndent(),
        arrayOf(today)
      ).use { cursor ->
        while (cursor.moveToNext()) {
          val rawCalories = cursor.getDouble(0).roundToInt()
          val sourceType = cursor.getString(1)
          if (sourceType == "synced_total_calories" && targetCalories != null && targetCalories > 0) {
            val syncedAt = if (cursor.isNull(2)) cursor.getString(3) else cursor.getString(2)
            total += (
              rawCalories - interpolatedTargetCalories(targetCalories, today, syncedAt)
            ).coerceAtLeast(0)
          } else {
            total += rawCalories
          }
        }
      }
      return total.roundToInt()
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

    private fun openAddFoodIntent(context: Context): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("calorie-tracker:///?quickAdd=1")).apply {
        setPackage(context.packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }

      return PendingIntent.getActivity(
        context,
        1001,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }
  }
}

private data class IntakeStats(
  val calories: Int = 0,
  val protein: Double = 0.0,
  val carbs: Double = 0.0,
  val fat: Double = 0.0
)

private data class TargetStats(
  val calories: Int,
  val maintenanceCalories: Int?,
  val protein: Double?,
  val carbs: Double?,
  val fat: Double?
)

private data class WidgetStats(
  val intake: IntakeStats = IntakeStats(),
  val burnCalories: Int = 0,
  val target: TargetStats? = null
) {
  private val exerciseAdjustment: Int = burnCalories.coerceAtLeast(0)
  private val adjustedBudget: Int? =
    target?.calories?.takeIf { it > 0 }?.let { it + exerciseAdjustment }

  val progressPercent: Int =
    adjustedBudget
      ?.let { ((intake.calories.coerceAtLeast(0).toDouble() / it) * 100).roundToInt().coerceIn(0, 100) }
      ?: 0

  val targetText: String =
    target?.let {
      val budgetText =
        if (exerciseAdjustment > 0) "$adjustedBudget kcal adjusted budget" else "${it.calories} kcal target"
      "${intake.calories.coerceAtLeast(0)} / $budgetText"
    } ?: "No target set"

  val statusText: String =
    target?.let {
      val budget = adjustedBudget ?: it.calories
      val remaining = budget - intake.calories.coerceAtLeast(0)
      val suffix = if (exerciseAdjustment > 0) " after exercise" else ""
      if (remaining >= 0) "$remaining kcal remaining$suffix" else "${kotlin.math.abs(remaining)} kcal over"
    } ?: "${intake.calories} kcal intake - $burnCalories burned"

  val macroText: String =
    listOf(
      macroText("P", intake.protein, target?.protein),
      macroText("C", intake.carbs, target?.carbs),
      macroText("F", intake.fat, target?.fat)
    ).joinToString("  ")

  private fun macroText(label: String, value: Double, targetValue: Double?): String {
    val roundedValue = value.roundToInt()
    return if (targetValue != null) {
      "$label $roundedValue/${targetValue.roundToInt()}g"
    } else {
      "$label ${roundedValue}g"
    }
  }
}
