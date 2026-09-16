package com.calorietracker.barcodeimagescanner

import android.net.Uri
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BarcodeImageScannerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BarcodeImageScanner")

    AsyncFunction("scan") { imageUri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_BARCODE_IMAGE_CONTEXT", "Android application context is unavailable.", null)
        return@AsyncFunction
      }

      val image = try {
        InputImage.fromFilePath(context, Uri.parse(imageUri))
      } catch (error: Exception) {
        promise.reject("ERR_BARCODE_IMAGE_INVALID", "The selected image could not be opened.", error)
        return@AsyncFunction
      }

      val options = BarcodeScannerOptions.Builder()
        .setBarcodeFormats(
          Barcode.FORMAT_EAN_13,
          Barcode.FORMAT_EAN_8,
          Barcode.FORMAT_UPC_A,
          Barcode.FORMAT_UPC_E,
          Barcode.FORMAT_CODE_128,
          Barcode.FORMAT_CODE_39,
          Barcode.FORMAT_CODE_93,
          Barcode.FORMAT_ITF,
          Barcode.FORMAT_CODABAR
        )
        .build()
      val scanner = BarcodeScanning.getClient(options)
      scanner.process(image)
        .addOnSuccessListener { barcodes ->
          promise.resolve(
            barcodes.mapNotNull { barcode ->
              barcode.rawValue?.takeIf(String::isNotBlank)?.let { mapOf("data" to it) }
            }
          )
        }
        .addOnFailureListener { error ->
          promise.reject("ERR_BARCODE_IMAGE_SCAN", "The selected image could not be scanned.", error)
        }
        .addOnCompleteListener { scanner.close() }
    }
  }
}
