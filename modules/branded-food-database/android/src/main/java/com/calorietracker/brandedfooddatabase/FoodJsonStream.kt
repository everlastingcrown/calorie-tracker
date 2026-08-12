package com.calorietracker.brandedfooddatabase

import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import java.io.BufferedInputStream
import java.io.Closeable
import java.io.File
import java.io.FileInputStream
import java.io.InputStreamReader

internal data class FoodJsonChunk(
  val foods: List<Any?>,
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

    val foods = ArrayList<Any?>(maxChunkSize)
    while (foods.size < maxChunkSize && reader.hasNext()) {
      foods.add(readValue())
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
    return FoodJsonChunk(foods, done)
  }

  private fun readValue(): Any? = when (reader.peek()) {
    JsonToken.BEGIN_OBJECT -> {
      val value = LinkedHashMap<String, Any?>()
      reader.beginObject()
      while (reader.hasNext()) value[reader.nextName()] = readValue()
      reader.endObject()
      value
    }
    JsonToken.BEGIN_ARRAY -> {
      val value = ArrayList<Any?>()
      reader.beginArray()
      while (reader.hasNext()) value.add(readValue())
      reader.endArray()
      value
    }
    JsonToken.STRING -> reader.nextString()
    JsonToken.NUMBER -> reader.nextDouble()
    JsonToken.BOOLEAN -> reader.nextBoolean()
    JsonToken.NULL -> {
      reader.nextNull()
      null
    }
    else -> invalid()
  }

  override fun close() = reader.close()

  private fun invalid(): Nothing = throw IllegalArgumentException("Branded food database is invalid.")
}
