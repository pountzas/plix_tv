package tv.plix.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream

internal fun calculateInSampleSize(
    srcWidth: Int,
    srcHeight: Int,
    maxDimensionPx: Int,
): Int = calculateInSampleSize(srcWidth, srcHeight, maxDimensionPx, maxDimensionPx)

internal fun calculateInSampleSize(
    srcWidth: Int,
    srcHeight: Int,
    reqWidth: Int,
    reqHeight: Int,
): Int {
    if (srcWidth <= 0 || srcHeight <= 0) {
        return 1
    }
    var inSampleSize = 1
    if (srcHeight > reqHeight || srcWidth > reqWidth) {
        var halfHeight = srcHeight / 2
        var halfWidth = srcWidth / 2
        while (halfHeight / inSampleSize >= reqHeight && halfWidth / inSampleSize >= reqWidth) {
            inSampleSize *= 2
        }
    }
    return inSampleSize
}

/** EXIF orientation tag values (ExifInterface.ORIENTATION_*). */
internal fun exifOrientationToDegrees(orientation: Int): Int =
    when (orientation) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90
        ExifInterface.ORIENTATION_ROTATE_180 -> 180
        ExifInterface.ORIENTATION_ROTATE_270 -> 270
        else -> 0
    }

internal fun readExifOrientationDegrees(bytes: ByteArray): Int =
    runCatching {
        exifOrientationToDegrees(
            ExifInterface(ByteArrayInputStream(bytes))
                .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL),
        )
    }.getOrDefault(0)

internal fun decodeImageBytesForDisplay(
    bytes: ByteArray,
    maxDimensionPx: Int,
): Bitmap? {
    val bounds =
        BitmapFactory.Options().apply {
            inJustDecodeBounds = true
        }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    val sampleSize =
        calculateInSampleSize(
            bounds.outWidth,
            bounds.outHeight,
            maxDimensionPx,
        )
    val decodeOptions =
        BitmapFactory.Options().apply {
            inSampleSize = sampleSize
        }
    var bitmap =
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOptions)
            ?: return null
    val rotation = readExifOrientationDegrees(bytes)
    if (rotation == 0) {
        return bitmap
    }
    val matrix = Matrix().apply { postRotate(rotation.toFloat()) }
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        .also { rotated ->
            if (rotated !== bitmap) {
                bitmap.recycle()
            }
        }
}