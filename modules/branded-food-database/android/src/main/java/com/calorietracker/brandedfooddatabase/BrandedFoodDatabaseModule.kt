package com.calorietracker.brandedfooddatabase

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class BrandedFoodDatabaseModule : Module() {
  private val cancellations = ConcurrentHashMap<String, AtomicBoolean>()

  override fun definition() = ModuleDefinition {
    Name("BrandedFoodDatabase")

    AsyncFunction("decompressGzip") {
      inputUri: String,
      maxOutputBytes: Double,
      operationId: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("Android application context is unavailable.")
      val input = fileFromUri(inputUri)
      val output = File.createTempFile("branded-food-decompressed-", ".json", context.cacheDir)
      val cancelled = cancellations.computeIfAbsent(operationId) { AtomicBoolean(false) }

      try {
        val outputBytes = GzipFileDecompressor.decompress(
          input,
          output,
          maxOutputBytes.toLong(),
          cancelled
        )
        mapOf("uri" to output.toURI().toString(), "byteLength" to outputBytes.toDouble())
      } catch (error: Exception) {
        output.delete()
        throw error
      } finally {
        cancellations.remove(operationId)
      }
    }

    AsyncFunction("sha256File") { inputUri: String ->
      FileSha256.digest(fileFromUri(inputUri))
    }

    Function("cancelGzipDecompression") { operationId: String ->
      cancellations.computeIfAbsent(operationId) { AtomicBoolean(false) }.set(true)
    }
  }

  private fun fileFromUri(uriString: String): File {
    val uri = Uri.parse(uriString)
    if (uri.scheme != "file" || uri.path.isNullOrBlank()) {
      throw IllegalArgumentException("Compressed database must be a local file.")
    }
    return File(requireNotNull(uri.path))
  }
}
