package com.calorietracker.brandedfooddatabase

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPInputStream

internal object GzipFileDecompressor {
  fun decompress(
    input: File,
    output: File,
    maxOutputBytes: Long,
    cancelled: AtomicBoolean
  ): Long {
    require(maxOutputBytes > 0) { "Maximum decompressed size must be positive." }
    val buffer = ByteArray(64 * 1024)
    var outputBytes = 0L

    GZIPInputStream(BufferedInputStream(FileInputStream(input))).use { gzip ->
      BufferedOutputStream(FileOutputStream(output)).use { destination ->
        while (true) {
          if (cancelled.get()) throw InterruptedException("Database install cancelled.")
          val count = gzip.read(buffer)
          if (count < 0) break
          if (outputBytes + count > maxOutputBytes) {
            throw IllegalStateException("Database is larger than the configured storage limit.")
          }
          destination.write(buffer, 0, count)
          outputBytes += count
        }
      }
    }

    return outputBytes
  }
}
