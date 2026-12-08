package expo.modules.supplierbillocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SupplierBillOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SupplierBillOcr")

    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val context = requireNotNull(appContext.reactContext)
      val image = InputImage.fromFilePath(context, Uri.parse(uri))
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { result ->
          promise.resolve(result.textBlocks.flatMap { block ->
            block.lines.mapNotNull { line ->
              line.boundingBox?.let { box ->
                mapOf(
                  "text" to line.text,
                  "x" to box.left,
                  "y" to box.top,
                  "height" to box.height()
                )
              }
            }
          })
        }
        .addOnFailureListener { error -> promise.reject("OCR_FAILED", error.message, error) }
        .addOnCompleteListener { recognizer.close() }
    }
  }
}
