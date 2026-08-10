package com.calorietracker.brandedfooddatabase

import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Test

class FileSha256Test {
  @Test
  fun hashesAFileInBoundedChunks() {
    val file = Files.createTempFile("branded-food-sha-", ".json.gz").toFile()
    try {
      file.writeBytes(ByteArray(1_000_000) { (it % 251).toByte() })
      assertEquals(
        "2c030d49ec131bfbbb446ad21e7a2f12cdb4f2f4f3fda3ac709dd2e68a4646c7",
        FileSha256.digest(file)
      )
    } finally {
      file.delete()
    }
  }
}
