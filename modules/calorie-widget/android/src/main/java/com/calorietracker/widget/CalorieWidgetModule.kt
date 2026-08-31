package com.calorietracker.widget

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CalorieWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CalorieWidget")

    Function("getInitialWidgetUrl") {
      appContext.currentActivity?.intent?.dataString
    }

    AsyncFunction("refresh") { databasePath: String ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      CalorieWidgetProvider.requestRefresh(context, databasePath)
      null
    }
  }
}
