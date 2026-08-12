package com.calorietracker.brandedfooddatabase

import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import com.google.gson.JsonParser
import java.io.BufferedInputStream
import java.io.Closeable
import java.io.File
import java.io.FileInputStream
import java.io.InputStreamReader

internal data class FoodJsonChunk(
  val foodsJson: String,
  val done: Boolean
)

/** Bounded native parser for either a top-level food array or an object containing `foods`. */
internal class FoodJsonStream(file: File) : Closeable {
  private val reader = JsonReader(
    InputStreamReader(BufferedInputStream(FileInputStream(file), 64 * 1024), Charsets.UTF_8)
  )
  private var wrapped = false
  private var done = false

  init {
    try {
      when (reader.peek()) {
        JsonToken.BEGIN_ARRAY -> reader.beginArray()
        JsonToken.BEGIN_OBJECT -> {
          wrapped = true
          reader.beginObject()
          var foundFoods = false
          while (reader.hasNext()) {
            if (reader.nextName() == "foods") {
              if (foundFoods || reader.peek() != JsonToken.BEGIN_ARRAY) invalid()
              foundFoods = true
              reader.beginArray()
              break
            }
            reader.skipValue()
          }
          if (!foundFoods) invalid()
        }
        else -> invalid()
      }
    } catch (error: Exception) {
      reader.close()
      throw error
    }
  }

  fun readChunk(maxChunkSize: Int): FoodJsonChunk {
    require(maxChunkSize > 0) { "Branded food database chunk size is invalid." }
    check(!done) { "Branded food database stream is complete." }

    val foodsJson = StringBuilder("[")
    var foodCount = 0
    while (foodCount < maxChunkSize && reader.hasNext()) {
      if (foodCount > 0) foodsJson.append(',')
      foodsJson.append(JsonParser.parseReader(reader))
      foodCount += 1
    }

    if (!reader.hasNext()) {
      reader.endArray()
      if (wrapped) {
        while (reader.hasNext()) {
          if (reader.nextName() == "foods") invalid()
          reader.skipValue()
        }
        reader.endObject()
      }
      if (reader.peek() != JsonToken.END_DOCUMENT) invalid()
      done = true
    }
    foodsJson.append(']')
    return FoodJsonChunk(foodsJson.toString(), done)
  }

  override fun close() = reader.close()

  private fun invalid(): Nothing = throw IllegalArgumentException("Branded food database is invalid.")
}
