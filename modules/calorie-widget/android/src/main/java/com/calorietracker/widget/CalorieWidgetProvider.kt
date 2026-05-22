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
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

class CalorieWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_REFRESH) {
      refreshAll(context)
    }
  }

  companion object {
    const val ACTION_REFRESH = "com.calorietracker.widget.REFRESH"
    private const val DATABASE_NAME = "calorie_tracker.db"
    private val DATE_FORMATTER = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    fun requestRefresh(context: Context) {
      val intent = Intent(context, CalorieWidgetProvider::class.java).apply {
        action = ACTION_REFRESH
      }
      context.sendBroadcast(intent)
    }

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, CalorieWidgetProvider::class.java))
      ids.forEach { updateWidget(context, manager, it) }
    }

    private fun updateWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int
    ) {
      val stats = readTodayStats(context)
      val views = RemoteViews(context.packageName, R.layout.calorie_widget)

      views.setTextViewText(R.id.widget_calories, "${stats.calories} kcal")
      views.setTextViewText(R.id.widget_target, stats.targetText)
      views.setProgressBar(R.id.widget_progress, 100, stats.progressPercent, false)
      views.setOnClickPendingIntent(R.id.widget_root, openAddFoodIntent(context))
      views.setOnClickPendingIntent(R.id.widget_add_button, openAddFoodIntent(context))

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    private fun readTodayStats(context: Context): WidgetStats {
      val today = DATE_FORMATTER.format(Date())
      val databaseFile = context.getDatabasePath(DATABASE_NAME)

      if (!databaseFile.exists()) {
        return WidgetStats(0, null)
      }

      return try {
        SQLiteDatabase.openDatabase(databaseFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
          val calories = db.rawQuery(
            """
              SELECT COALESCE(SUM(f.calories_per_100g * d.quantity_g / 100.0), 0)
              FROM diary_entries d
              INNER JOIN foods f ON f.id = d.food_id
              WHERE d.date = ?
            """.trimIndent(),
            arrayOf(today)
          ).use { cursor ->
            if (cursor.moveToFirst()) cursor.getDouble(0).roundToInt() else 0
          }

          val target = db.rawQuery(
            """
              SELECT calories
              FROM targets
              WHERE effective_from <= ?
              ORDER BY effective_from DESC
              LIMIT 1
            """.trimIndent(),
            arrayOf(today)
          ).use { cursor ->
            if (cursor.moveToFirst()) cursor.getDouble(0).roundToInt() else null
          }

          WidgetStats(calories, target)
        }
      } catch (_: Exception) {
        WidgetStats(0, null)
      }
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

private data class WidgetStats(
  val calories: Int,
  val targetCalories: Int?
) {
  val progressPercent: Int =
    targetCalories?.takeIf { it > 0 }?.let { ((calories.toDouble() / it) * 100).roundToInt().coerceIn(0, 100) } ?: 0

  val targetText: String =
    targetCalories?.let { "$calories / $it kcal" } ?: "No target set"
}
