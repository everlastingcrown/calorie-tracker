package com.calorietracker.brandedfooddatabase

import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPOutputStream
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class GzipFileDecompressorTest {
  @Test
  fun decompressesPayloadLargerThanTheHeapBudget() {
    val outputSize = 270L * 1024L * 1024L
    val input = gzipZeros(outputSize)
    val output = Files.createTempFile("branded-food-large-output-", ".json").toFile()

    try {
      val byteLength = GzipFileDecompressor.decompress(
        input,
        output,
        300L * 1024L * 1024L,
        AtomicBoolean(false)
      )

      assertEquals(outputSize, byteLength)
      assertEquals(outputSize, output.length())
    } finally {
      input.delete()
      output.delete()
    }
  }

  @Test
  fun decompressesWithoutRetainingTheFullOutputBuffer() {
    val expected = ByteArray(200_000) { (it % 251).toByte() }
    val input = gzip(expected)
    val output = Files.createTempFile("branded-food-output-", ".json").toFile()

    try {
      val byteLength = GzipFileDecompressor.decompress(
        input,
        output,
        300L * 1024L * 1024L,
        AtomicBoolean(false)
      )

      assertEquals(expected.size.toLong(), byteLength)
      assertArrayEquals(expected, output.readBytes())
    } finally {
      input.delete()
      output.delete()
    }
  }

  @Test
  fun rejectsOutputBeyondTheLimitBeforeReturningTheFile() {
    val input = gzip(ByteArray(100_000) { 1 })
    val output = Files.createTempFile("branded-food-output-", ".json").toFile()

    try {
      val error = assertThrows(IllegalStateException::class.java) {
        GzipFileDecompressor.decompress(input, output, 50_000, AtomicBoolean(false))
      }
      assertEquals("Database is larger than the configured storage limit.", error.message)
    } finally {
      input.delete()
      output.delete()
    }
  }

  @Test
  fun stopsWhenCancellationWasRequested() {
    val input = gzip(ByteArray(100_000) { 1 })
    val output = Files.createTempFile("branded-food-output-", ".json").toFile()

    try {
      assertThrows(InterruptedException::class.java) {
        GzipFileDecompressor.decompress(input, output, 300_000, AtomicBoolean(true))
      }
    } finally {
      input.delete()
      output.delete()
    }
  }

  private fun gzip(bytes: ByteArray): File {
    val input = Files.createTempFile("branded-food-input-", ".json.gz").toFile()
    GZIPOutputStream(FileOutputStream(input)).use { it.write(bytes) }
    return input
  }

  private fun gzipZeros(byteLength: Long): File {
    val input = Files.createTempFile("branded-food-large-input-", ".json.gz").toFile()
    val chunk = ByteArray(64 * 1024)
    GZIPOutputStream(FileOutputStream(input)).use { gzip ->
      var written = 0L
      while (written < byteLength) {
        val count = minOf(chunk.size.toLong(), byteLength - written).toInt()
        gzip.write(chunk, 0, count)
        written += count
      }
    }
    return input
  }
}
