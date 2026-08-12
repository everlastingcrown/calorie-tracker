package com.calorietracker.brandedfooddatabase

import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class FoodJsonStreamTest {
  @Test
  fun streamsWrappedFoodsInBoundedChunks() {
    withJsonFile("""{"schemaVersion":1,"foods":[{"id":"one","nested":[1,true,null]},{"id":"two"}],"source":"test"}""") { file ->
      FoodJsonStream(file).use { stream ->
        val first = stream.readChunk(1)
        val second = stream.readChunk(1)
        assertEquals(false, first.done)
        assertEquals("one", (first.foods.single() as Map<*, *>)["id"])
        assertEquals(listOf(1.0, true, null), (first.foods.single() as Map<*, *>)["nested"])
        assertEquals(true, second.done)
        assertEquals("two", (second.foods.single() as Map<*, *>)["id"])
      }
    }
  }

  @Test
  fun rejectsInvalidTopLevelPayload() {
    withJsonFile("""{"items":[]}""") { file ->
      assertThrows(IllegalArgumentException::class.java) { FoodJsonStream(file) }
    }
  }

  @Test
  fun doesNotRetainPreviouslyReturnedChunks() {
    val json = (0 until 10_001).joinToString(prefix = "[", postfix = "]") { "{\"id\":$it}" }
    withJsonFile(json) { file ->
      FoodJsonStream(file).use { stream ->
        val chunkSizes = mutableListOf<Int>()
        var done = false
        while (!done) {
          val chunk = stream.readChunk(2_000)
          chunkSizes.add(chunk.foods.size)
          done = chunk.done
        }
        assertEquals(listOf(2_000, 2_000, 2_000, 2_000, 2_000, 1), chunkSizes)
      }
    }
  }

  @Test
  fun rejectsDuplicateFoodsArrays() {
    withJsonFile("""{"foods":[],"foods":[]}""") { file ->
      FoodJsonStream(file).use { stream ->
        assertThrows(IllegalArgumentException::class.java) { stream.readChunk(2_000) }
      }
    }
  }

  private fun withJsonFile(json: String, block: (java.io.File) -> Unit) {
    val file = Files.createTempFile("branded-food-json-", ".json").toFile()
    try {
      file.writeText(json)
      block(file)
    } finally {
      file.delete()
    }
  }
}
